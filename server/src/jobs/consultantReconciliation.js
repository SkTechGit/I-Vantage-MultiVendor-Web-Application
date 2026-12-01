import mongoose from "mongoose";
import User from "../modules/users/user.model.js";
import Property from "../modules/properties/property.model.js";
import Listing from "../modules/listings/listing.model.js";
import MarketplaceLead from "../modules/marketplace-leads/lead.model.js";
import { recordAuditLog } from "../utils/auditLogger.js";
import realtimeHub from "../modules/realtime/realtime.hub.js";

const CLOSED_LEAD_STATUSES = ["converted", "booking_confirmed", "lost"];

export async function runConsultantReconciliation(now = new Date()) {
  const session = await mongoose.startSession();
  const counts = { propertiesUnassigned: 0, listingsReconciled: 0, leadsReassigned: 0 };
  try {
    await session.withTransaction(async () => {
      const inactiveConsultants = await User.find({
        role: "consultant",
        status: { $ne: "active" },
      }).select("_id").session(session);
      const inactiveIds = inactiveConsultants.map((user) => user._id);
      const inactiveIdSet = new Set(inactiveIds.map((id) => id.toString()));

      if (inactiveIds.length) {
        const properties = await Property.find({ consultantId: { $in: inactiveIds } }).session(session);
        for (const property of properties) {
          for (const assignment of property.assignmentHistory || []) {
            if (!assignment.to && inactiveIdSet.has(assignment.consultantId?.toString())) {
              assignment.to = now;
              assignment.reason = "Nightly reconciliation returned inactive consultant assignment to the pool.";
            }
          }
          property.consultantId = null;
          if (property.status !== "archived") property.status = "unassigned";
          await property.save({ session });
          counts.propertiesUnassigned += 1;
          await recordAuditLog({
            action: "property_unassigned",
            portal: "system",
            performedBy: null,
            targetUser: null,
            metadata: { propertyId: property._id.toString(), reason: "inactive_consultant_reconciliation" },
            session,
          });
        }

        const propertyIds = properties.map((property) => property._id);
        const listingFilter = {
          $or: [
            { consultantOverrideId: { $in: inactiveIds } },
            { effectiveConsultantId: { $in: inactiveIds } },
            ...(propertyIds.length ? [{ propertyId: { $in: propertyIds } }] : []),
          ],
        };
        const listings = await Listing.find(listingFilter).session(session);
        const relatedPropertyIds = listings.map((listing) => listing.propertyId).filter(Boolean);
        const relatedProperties = await Property.find({ _id: { $in: relatedPropertyIds } })
          .select("consultantId")
          .session(session);
        const propertyOwners = new Map(
          relatedProperties.map((property) => [property._id.toString(), property.consultantId?.toString() || null])
        );
        const candidateIds = listings.flatMap((listing) => [
          listing.consultantOverrideId?.toString(),
          listing.propertyId ? propertyOwners.get(listing.propertyId.toString()) : null,
        ]).filter((id) => id && !inactiveIdSet.has(id));
        const activeUsers = await User.find({ _id: { $in: candidateIds }, role: "consultant", status: "active" })
          .select("_id")
          .session(session);
        const activeIds = new Set(activeUsers.map((user) => user._id.toString()));
        const listingAssignees = new Map();

        for (const listing of listings) {
          const previous = listing.effectiveConsultantId?.toString() || null;
          const override = listing.consultantOverrideId?.toString() || null;
          if (override && inactiveIdSet.has(override)) listing.consultantOverrideId = null;
          const base = listing.propertyId ? propertyOwners.get(listing.propertyId.toString()) || null : null;
          const assigned = [listing.consultantOverrideId?.toString() || null, base]
            .find((id) => id && activeIds.has(id)) || null;
          listing.effectiveConsultantId = assigned;
          listingAssignees.set(listing._id.toString(), assigned);
          if (previous !== assigned || override !== (listing.consultantOverrideId?.toString() || null)) {
            await listing.save({ session });
            counts.listingsReconciled += 1;
            await recordAuditLog({
              action: "listing_updated",
              portal: "system",
              performedBy: null,
              metadata: {
                listingId: listing._id.toString(),
                previousConsultantId: previous,
                nextConsultantId: assigned,
                reason: "inactive_consultant_reconciliation",
              },
              session,
            });
          }
        }

        const listingIds = listings.map((listing) => listing._id);
        const leads = await MarketplaceLead.find({
          status: { $nin: CLOSED_LEAD_STATUSES },
          $or: [
            { assignedConsultantId: { $in: inactiveIds } },
            ...(listingIds.length ? [{ listingId: { $in: listingIds } }] : []),
            ...(propertyIds.length ? [{ propertyId: { $in: propertyIds }, listingId: null }] : []),
          ],
        }).session(session);
        for (const lead of leads) {
          const previous = lead.assignedConsultantId?.toString() || null;
          let next = null;
          if (lead.listingId && listingAssignees.has(lead.listingId.toString())) {
            next = listingAssignees.get(lead.listingId.toString());
          }
          if (previous !== next) {
            lead.assignmentHistory.push({
              fromConsultantId: lead.assignedConsultantId || null,
              toConsultantId: next,
              changedBy: null,
              reason: "Nightly reconciliation after consultant deactivation.",
              changedAt: now,
            });
            lead.assignedConsultantId = next;
            await lead.save({ session });
            counts.leadsReassigned += 1;
            await recordAuditLog({
              action: next ? "lead_reassigned" : "lead_unassigned",
              portal: "system",
              performedBy: null,
              targetUser: null,
              metadata: {
                leadId: lead._id.toString(),
                fromConsultantId: previous,
                toConsultantId: next,
                originalConsultantId: lead.originalConsultantId?.toString() || null,
              },
              session,
            });
          }
        }
      }

      await recordAuditLog({
        action: "reconciliation_run",
        portal: "system",
        performedBy: null,
        metadata: { ...counts, inactiveConsultantCount: inactiveIds.length },
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  if (counts.propertiesUnassigned || counts.listingsReconciled || counts.leadsReassigned) {
    realtimeHub.broadcastToRoles(["super_admin"], "consultants", "CONSULTANT_ASSIGNMENTS_RECONCILED", counts);
  }
  return counts;
}
