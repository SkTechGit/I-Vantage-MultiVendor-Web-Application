import mongoose from "mongoose";
import Property from "./property.model.js";
import Listing from "../listings/listing.model.js";
import MarketplaceLead from "../marketplace-leads/lead.model.js";
import MarketplaceUser from "../users/user.model.js";
import { createNotification } from "../notifications/notification.service.js";
import { realtimeHub } from "../realtime/realtime.hub.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import ApiError from "../../utils/ApiError.js";
import { escapeRegex } from "../listings/listing.validation.js";

const DEFAULT_CAPACITY_TARGET = 10;

function withConsultantDisplayName(consultant) {
  if (!consultant || typeof consultant !== "object") {
    return consultant || null;
  }

  return {
    ...consultant,
    fullName: consultant.fullName || consultant.name || "Consultant",
  };
}

/**
 * Get paginated properties for Admin Console
 */
export async function getAdminProperties({
  page = 1,
  limit = 20,
  search = "",
  city = "",
  status = "",
  consultantId = "",
  sortBy = "createdAt",
  sortOrder = "desc",
} = {}) {
  const filter = {};

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: searchRegex },
      { address: searchRegex },
      { area: searchRegex },
      { city: searchRegex },
    ];
  }

  if (city) {
    filter.city = city.trim().toLowerCase();
  }

  if (status) {
    filter.status = status;
  }

  if (consultantId) {
    if (consultantId === "unassigned") {
      filter.consultantId = null;
    } else if (mongoose.Types.ObjectId.isValid(consultantId)) {
      filter.consultantId = consultantId;
    }
  }

  const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
  const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

  const [properties, total] = await Promise.all([
    Property.find(filter)
      .populate("consultantId", "name fullName email officialPhone avatar role status")
      .populate("partner.vendorUserId", "fullName email")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Property.countDocuments(filter),
  ]);

  // Enrich properties with linked listings and open leads counts
  const propertyIds = properties.map((p) => p._id);
  const [listingCounts, leadCounts] = await Promise.all([
    Listing.aggregate([
      { $match: { propertyId: { $in: propertyIds }, status: { $ne: "deleted" } } },
      { $group: { _id: "$propertyId", count: { $sum: 1 } } },
    ]),
    MarketplaceLead.aggregate([
      {
        $match: {
          propertyId: { $in: propertyIds },
          status: { $nin: ["converted", "booking_confirmed", "lost"] },
        },
      },
      { $group: { _id: "$propertyId", count: { $sum: 1 } } },
    ]),
  ]);

  const listingCountMap = new Map(listingCounts.map((i) => [i._id.toString(), i.count]));
  const leadCountMap = new Map(leadCounts.map((i) => [i._id.toString(), i.count]));

  const enriched = properties.map((prop) => ({
    ...prop,
    consultantId: withConsultantDisplayName(prop.consultantId),
    linkedListingsCount: listingCountMap.get(prop._id.toString()) || 0,
    openLeadsCount: leadCountMap.get(prop._id.toString()) || 0,
  }));

  return {
    properties: enriched,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Get Property Details for Admin Console
 */
export async function getAdminPropertyById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const populatedProperty = await Property.findById(id)
    .populate("consultantId", "name fullName email officialPhone avatar role status")
    .populate("partner.vendorUserId", "fullName email")
    .populate("assignmentHistory.consultantId", "name fullName email officialPhone")
    .populate("assignmentHistory.assignedBy", "fullName email")
    .lean();

  if (!populatedProperty) {
    throw new ApiError(404, "Property not found");
  }

  const property = {
    ...populatedProperty,
    consultantId: withConsultantDisplayName(populatedProperty.consultantId),
    assignmentHistory: (populatedProperty.assignmentHistory || []).map((entry) => ({
      ...entry,
      consultantId: withConsultantDisplayName(entry.consultantId),
    })),
  };

  // Fetch associated listings
  const listings = await Listing.find({ propertyId: id, status: { $ne: "deleted" } })
    .select("title slug status isLive availability pricing location effectiveConsultantId consultantOverrideId updatedAt")
    .lean();

  // Fetch associated open leads
  const openLeads = await MarketplaceLead.find({
    propertyId: id,
    status: { $nin: ["converted", "booking_confirmed", "lost"] },
  })
    .select("name phone email source status assignedConsultantId createdAt")
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  return {
    ...property,
    listings,
    openLeads,
    linkedListingsCount: listings.length,
    openLeadsCount: openLeads.length,
  };
}

/**
 * Create a new Property (Admin)
 */
export async function createProperty(data, actor, req = null) {
  const propertyData = {
    ...data,
    city: data.city.trim().toLowerCase(),
    consultantId: null,
    status: "unassigned",
    assignmentHistory: [],
  };

  const property = await Property.create(propertyData);

  await recordAuditLog({
    action: "property_created",
    portal: "admin_portal",
    performedBy: actor._id,
    targetUser: property.consultantId || null,
    metadata: {
      propertyId: property._id.toString(),
      name: property.name,
      city: property.city,
      consultantId: property.consultantId || null,
    },
    req,
  });

  return property;
}

/**
 * Update an existing Property (Admin)
 */
export async function updatePropertyAdmin(id, data, actor, req = null) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const property = await Property.findById(id);
  if (!property) {
    throw new ApiError(404, "Property not found");
  }

  const updateFields = { ...data };
  if (updateFields.city) {
    updateFields.city = updateFields.city.trim().toLowerCase();
  }

  // Prevent direct consultant mutation via standard update endpoint
  delete updateFields.consultantId;
  delete updateFields.assignmentHistory;
  delete updateFields.referredBy;
  delete updateFields.status;

  Object.assign(property, updateFields);
  await property.save();

  await recordAuditLog({
    action: "property_updated",
    portal: "admin_portal",
    performedBy: actor._id,
    metadata: {
      propertyId: property._id.toString(),
      updatedFields: Object.keys(updateFields),
    },
    req,
  });

  return property;
}

/**
 * Delete / Archive Property (Admin)
 */
export async function deletePropertyAdmin(id, actor, req = null) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const property = await Property.findById(id);
  if (!property) {
    throw new ApiError(404, "Property not found");
  }

  // Soft-archive property
  property.status = "archived";
  await property.save();

  await recordAuditLog({
    action: "property_archived",
    portal: "admin_portal",
    performedBy: actor._id,
    metadata: { propertyId: id, name: property.name },
    req,
  });

  return { message: "Property successfully archived" };
}

/**
 * Transactional Assign / Change Consultant Engine
 *
 * Implements:
 * 1. Optimistic locking / atomic concurrency conflict detection (409)
 * 2. Capacity target checking (env CONSULTANT_CAPACITY_TARGET || 10) requiring justification reason
 * 3. Atomic Multi-Document Transaction:
 *    - Updates property.consultantId & status
 *    - Closes open assignmentHistory row (to = now) and adds new row
 *    - Updates linked listings where consultantOverrideId is null
 *    - Reassigns open leads to new consultant while keeping originalConsultantId immutable
 *    - Records audit log inside transaction
 * 4. Non-blocking realtime SSE + Bell notifications to prev consultant, new consultant, and super_admin
 */
export async function assignProperty(propertyId, consultantId, actor, reason = "", _options = {}, req = null) {
  if (!mongoose.Types.ObjectId.isValid(propertyId)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const property = await Property.findById(propertyId);
  if (!property) {
    throw new ApiError(404, "Property not found");
  }

  const targetConsultantId = consultantId ? consultantId.toString() : null;
  const currentConsultantId = property.consultantId ? property.consultantId.toString() : null;

  if (targetConsultantId && !mongoose.Types.ObjectId.isValid(targetConsultantId)) {
    throw new ApiError(400, "Invalid consultant ID format");
  }

  if (currentConsultantId === targetConsultantId) {
    return property;
  }

  // Validate target consultant if provided
  if (targetConsultantId) {
    const newConsultant = await MarketplaceUser.findById(targetConsultantId);
    if (!newConsultant || newConsultant.role !== "consultant" || newConsultant.status !== "active") {
      throw new ApiError(400, "Target consultant must be an active registered consultant.");
    }

    const capacityTarget = parseInt(
      process.env.CONSULTANT_CAPACITY_TARGET || `${DEFAULT_CAPACITY_TARGET}`,
      10
    );

    const currentLoad = await Property.countDocuments({
      consultantId: targetConsultantId,
      status: { $ne: "archived" },
      _id: { $ne: propertyId },
    });

    if (currentLoad >= capacityTarget && (!reason || reason.trim().length === 0)) {
      throw new ApiError(
        400,
        `Capacity warning: Consultant currently manages ${currentLoad} properties (target: ${capacityTarget}). A justification reason is required to assign this property.`
      );
    }
  }

  // Capture original timestamp for optimistic concurrency protection
  const originalUpdatedAt = property.updatedAt;

  const session = await mongoose.startSession();
  let updatedProperty = null;

  try {
    await session.withTransaction(async () => {
      // Optimistic concurrency guard: atomically claim the update
      const locked = await Property.findOneAndUpdate(
        {
          _id: propertyId,
          updatedAt: originalUpdatedAt,
          consultantId: property.consultantId || null,
        },
        {
          $set: { updatedAt: new Date() },
        },
        { session, returnDocument: "before" }
      );

      if (!locked) {
        throw new ApiError(409, "Conflict: Concurrent modification detected. Property was modified by another request.");
      }

      // Fetch fresh property state within session
      const current = await Property.findById(propertyId).session(session);
      const now = new Date();

      // Close any open assignmentHistory entry
      if (current.assignmentHistory && current.assignmentHistory.length > 0) {
        for (const entry of current.assignmentHistory) {
          if (!entry.to) {
            entry.to = now;
          }
        }
      }

      // If assigning to a consultant
      if (targetConsultantId) {
        current.assignmentHistory.push({
          consultantId: targetConsultantId,
          from: now,
          to: null,
          reason: reason ? reason.trim() : "",
          assignedBy: actor._id,
        });
        current.consultantId = targetConsultantId;
        current.status = "assigned";
      } else {
        // Unassigning back to pool
        current.consultantId = null;
        current.status = "unassigned";
      }

      await current.save({ session });
      updatedProperty = current;

      // Update associated listings where consultantOverrideId is null
      await Listing.updateMany(
        { propertyId, consultantOverrideId: null },
        { $set: { effectiveConsultantId: targetConsultantId } },
        { session }
      );

      // Reallocate open leads to new consultant while keeping originalConsultantId intact
      const inheritedListingIds = await Listing.find({
        propertyId,
        consultantOverrideId: null,
      })
        .distinct("_id")
        .session(session);
      await MarketplaceLead.updateMany(
        {
          $or: [
            { propertyId, listingId: null },
            { listingId: { $in: inheritedListingIds } },
          ],
          status: { $nin: ["converted", "booking_confirmed", "lost"] },
        },
        { $set: { assignedConsultantId: targetConsultantId } },
        { session }
      );

      // Audit Log inside transaction
      await recordAuditLog({
        action: currentConsultantId
          ? targetConsultantId
            ? "property_reassigned"
            : "property_unassigned"
          : "property_assigned",
        portal: "admin_portal",
        performedBy: actor._id,
        targetUser: targetConsultantId || null,
        metadata: {
          propertyId: property._id.toString(),
          propertyName: property.name,
          prevConsultantId: currentConsultantId,
          newConsultantId: targetConsultantId,
          reason: reason ? reason.trim() : "",
        },
        session,
        req,
      });
    });
  } catch (err) {
    if (err.name === "WriteConflict" || err.code === 112) {
      throw new ApiError(409, "Conflict: Concurrent assignment write conflict. Please retry.");
    }
    throw err;
  } finally {
    await session.endSession();
  }

  // Post-commit non-blocking notifications
  try {
    if (currentConsultantId && currentConsultantId !== targetConsultantId) {
      await createNotification({
        title: "Property Reassigned",
        message: `Property "${property.name}" has been reassigned to another handler.`,
        category: "property",
        priority: "normal",
        actionUrl: "/consultants/dashboard/properties",
        recipientId: currentConsultantId,
        audience: "consultant",
        metadata: { propertyId: property._id.toString() },
      });

      realtimeHub.broadcastToUser(currentConsultantId, "properties", "PROPERTY_UNASSIGNED", {
        propertyId: property._id.toString(),
        propertyName: property.name,
      });
    }

    if (targetConsultantId) {
      await createNotification({
        title: "New Property Assigned",
        message: `You have been assigned to handle "${property.name}".`,
        category: "property",
        priority: "high",
        actionUrl: `/consultants/dashboard/properties/${property._id.toString()}`,
        recipientId: targetConsultantId,
        audience: "consultant",
        metadata: { propertyId: property._id.toString() },
      });

      realtimeHub.broadcastToUser(targetConsultantId, "properties", "PROPERTY_ASSIGNED", {
        propertyId: property._id.toString(),
        propertyName: property.name,
      });
    }

    realtimeHub.broadcastToRoles(["super_admin"], "properties", "PROPERTY_ASSIGNMENT_CHANGED", {
      propertyId: property._id.toString(),
      propertyName: property.name,
      prevConsultantId: currentConsultantId,
      newConsultantId: targetConsultantId,
    });
  } catch (notifErr) {
    console.error("[assignProperty] Notification non-blocking error:", notifErr.message);
  }

  return updatedProperty;
}

/**
 * Get Consultant's Assigned Properties (Scoped)
 */
export async function getConsultantProperties(consultantId, { page = 1, limit = 20, search = "" } = {}) {
  const filter = {
    consultantId,
    status: { $ne: "archived" },
  };

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: searchRegex },
      { address: searchRegex },
      { area: searchRegex },
      { city: searchRegex },
    ];
  }

  const skip = (Math.max(1, page) - 1) * Math.max(1, limit);

  const [properties, total] = await Promise.all([
    Property.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Property.countDocuments(filter),
  ]);

  const propertyIds = properties.map((p) => p._id);
  const [listingCounts, leadCounts] = await Promise.all([
    Listing.aggregate([
      { $match: { propertyId: { $in: propertyIds }, status: { $ne: "deleted" } } },
      { $group: { _id: "$propertyId", count: { $sum: 1 } } },
    ]),
    MarketplaceLead.aggregate([
      {
        $match: {
          propertyId: { $in: propertyIds },
          assignedConsultantId: consultantId,
          status: { $nin: ["converted", "booking_confirmed", "lost"] },
        },
      },
      { $group: { _id: "$propertyId", count: { $sum: 1 } } },
    ]),
  ]);

  const listingCountMap = new Map(listingCounts.map((i) => [i._id.toString(), i.count]));
  const leadCountMap = new Map(leadCounts.map((i) => [i._id.toString(), i.count]));

  const enriched = properties.map((prop) => ({
    ...prop,
    linkedListingsCount: listingCountMap.get(prop._id.toString()) || 0,
    openLeadsCount: leadCountMap.get(prop._id.toString()) || 0,
  }));

  return {
    properties: enriched,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Get Consultant Property Details (Scoped)
 */
export async function getConsultantPropertyById(consultantId, propertyId) {
  if (!mongoose.Types.ObjectId.isValid(propertyId)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const property = await Property.findOne({
    _id: propertyId,
    consultantId,
    status: { $ne: "archived" },
  }).lean();

  if (!property) {
    throw new ApiError(404, "Property not found or you are not authorized to view it.");
  }

  const listings = await Listing.find({ propertyId, status: { $ne: "deleted" } })
    .select("title slug status isLive availability pricing location effectiveConsultantId consultantOverrideId updatedAt")
    .lean();

  const openLeadsCount = await MarketplaceLead.countDocuments({
    propertyId,
    assignedConsultantId: consultantId,
    status: { $nin: ["converted", "booking_confirmed", "lost"] },
  });

  return {
    ...property,
    listings,
    linkedListingsCount: listings.length,
    openLeadsCount,
  };
}

/**
 * Update Consultant Property (Scoped - whitelisted non-critical fields only)
 */
export async function updateConsultantProperty(consultantId, propertyId, data, actor, req = null) {
  if (!mongoose.Types.ObjectId.isValid(propertyId)) {
    throw new ApiError(400, "Invalid property ID format");
  }

  const property = await Property.findOne({
    _id: propertyId,
    consultantId,
    status: { $ne: "archived" },
  });

  if (!property) {
    throw new ApiError(404, "Property not found or you are not authorized to edit it.");
  }

  // Strictly whitelisted fields:
  if (typeof data.notes === "string") {
    property.notes = data.notes.trim();
  }
  if (typeof data.manualReviewRequired === "boolean") {
    property.manualReviewRequired = data.manualReviewRequired;
  }

  await property.save();

  await recordAuditLog({
    action: "consultant_property_notes_updated",
    portal: "consultant_portal",
    performedBy: actor._id,
    metadata: { propertyId, notesLength: property.notes.length },
    req,
  });

  return property;
}

/**
 * Allocation Matrix across Consultants (Admin)
 * Demonstrates allocation (e.g. 15 properties across 4 i-VCs: 2, 4, 3, 4)
 */
export async function getConsultantAllocationMatrix() {
  const capacityTarget = parseInt(
    process.env.CONSULTANT_CAPACITY_TARGET || `${DEFAULT_CAPACITY_TARGET}`,
    10
  );

  const [totalProperties, unassignedCount, activeConsultants] = await Promise.all([
    Property.countDocuments({ status: { $ne: "archived" } }),
    Property.countDocuments({ consultantId: null, status: { $ne: "archived" } }),
    MarketplaceUser.find({ role: "consultant", status: "active" })
      .select("name email")
      .lean(),
  ]);

  const consultantIds = activeConsultants.map((c) => c._id);

  const [propertyDistribution, leadDistribution] = await Promise.all([
    Property.aggregate([
      {
        $match: {
          consultantId: { $in: consultantIds },
          status: { $ne: "archived" },
        },
      },
      {
        $group: {
          _id: "$consultantId",
          count: { $sum: 1 },
          cities: { $addToSet: "$city" },
        },
      },
    ]),
    MarketplaceLead.aggregate([
      {
        $match: {
          assignedConsultantId: { $in: consultantIds },
          status: { $nin: ["converted", "booking_confirmed", "lost"] },
        },
      },
      {
        $group: {
          _id: "$assignedConsultantId",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const propDistMap = new Map(propertyDistribution.map((p) => [p._id.toString(), p]));
  const leadDistMap = new Map(leadDistribution.map((l) => [l._id.toString(), l.count]));

  const consultants = activeConsultants.map((c) => {
    const pData = propDistMap.get(c._id.toString());
    const assignedPropertyCount = pData ? pData.count : 0;
    const cities = pData ? pData.cities : [];
    const openLeadCount = leadDistMap.get(c._id.toString()) || 0;
    const capacityPercentage = Math.round((assignedPropertyCount / capacityTarget) * 100);

    return {
      consultantId: c._id,
      fullName: c.name || "Consultant",
      email: c.email,
      officialPhone: c.officialPhone || "",
      avatar: c.avatar || "",
      assignedPropertyCount,
      capacityTarget,
      capacityPercentage,
      isAtCapacity: assignedPropertyCount >= capacityTarget,
      openLeadCount,
      cities,
    };
  });

  return {
    summary: {
      totalProperties,
      assignedCount: totalProperties - unassignedCount,
      unassignedCount,
      activeConsultantsCount: activeConsultants.length,
      capacityTargetDefault: capacityTarget,
    },
    consultants,
  };
}
