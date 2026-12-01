import MarketplaceLead from "./lead.model.js";
import realtimeHub from "../realtime/realtime.hub.js";
import { createNotification, publishNotification } from "../notifications/notification.service.js";
import mongoose from "mongoose";
import User from "../users/user.model.js";
import ApiError from "../../utils/ApiError.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import { sendEmail, sendIdempotentEmail } from "../../utils/email.js";
import { createEnquiry } from "./leadRouting.service.js";
import {
  adminLeadUpdateSchema,
  leadAssignmentSchema,
  publicLeadSchema,
} from "./lead.validation.js";

/**
 * Public: POST /api/v1/marketplace-leads
 * Submit lead enquiry for a coworking space
 */
export const createLead = async (req, res, next) => {
  try {
    const parsed = publicLeadSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid enquiry.");
    const result = await createEnquiry(parsed.data, {
      ip: req.ip,
      ua: req.get("user-agent"),
      pageUrl: parsed.data.pageUrl || "",
    });

    res.status(201).json({
      success: true,
      message: "Thank you! Your enquiry has been received. Our team will contact you shortly.",
      ...(result.lead ? { data: result.lead, dedupeMerged: result.dedupeMerged } : {}),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: GET /api/v1/marketplace-leads/vendor
 * Access strictly restricted: Leads are exclusively managed by SuperAdmin
 */
export const getVendorLeads = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: "Access restricted. Customer leads are managed exclusively by i-VANTAGE Super Administrators.",
    data: [],
  });
};

/**
 * Vendor: PATCH /api/v1/marketplace-leads/vendor/:id
 * Access strictly restricted: Leads are exclusively managed by SuperAdmin
 */
export const updateVendorLead = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: "Access restricted. Customer leads are managed exclusively by i-VANTAGE Super Administrators.",
  });
};

/**
 * Admin: GET all marketplace leads
 */
export const getAdminLeads = async (req, res, next) => {
  try {
    const { status, vendorId, page = 1, limit = 30 } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (vendorId) filter.vendorId = vendorId;

    const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));
    const numericLimit = Math.min(100, Math.max(1, Number(limit)));

    const [leads, total] = await Promise.all([
      MarketplaceLead.find(filter)
        .populate("listingId", "title slug location")
        .populate("vendorId", "name fullName email businessName")
        .sort("-createdAt")
        .skip(skip)
        .limit(numericLimit),
      MarketplaceLead.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: leads,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / numericLimit),
        limit: numericLimit,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: PATCH lead status and note
 */
export const updateAdminLead = async (req, res, next) => {
  const parsed = adminLeadUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return next(new ApiError(400, parsed.error.issues[0]?.message || "Invalid lead update."));
  }

  const session = await mongoose.startSession();
  let lead;
  let previousStatus = null;
  let statusChanged = false;
  try {
    const { id } = req.params;
    await session.withTransaction(async () => {
      statusChanged = false;
      lead = await MarketplaceLead.findById(id).session(session);
      if (!lead) throw new ApiError(404, "Lead not found.");

      const { status, note } = parsed.data;
      previousStatus = lead.status;
      if (status && status !== lead.status) {
        lead.status = status;
        statusChanged = true;
      }
      if (note) {
        lead.notes.push({
          authorId: req.user._id,
          authorName: req.user.name || req.user.fullName || "SuperAdmin",
          text: note,
          createdAt: new Date(),
        });
      }

      await lead.save({ session });
      if (statusChanged) {
        await recordAuditLog({
          action: "lead_status_changed",
          portal: "admin_portal",
          performedBy: req.user._id,
          targetUser: lead.assignedConsultantId || null,
          req,
          metadata: {
            leadId: lead._id.toString(),
            fromStatus: previousStatus,
            toStatus: lead.status,
            assignedConsultantId: lead.assignedConsultantId?.toString() || null,
          },
          session,
        });
      }
    });

    await lead.populate([
      { path: "listingId", select: "title slug location" },
      { path: "vendorId", select: "name fullName email businessName" },
    ]);

    // Broadcast realtime event strictly to SuperAdmin
    try {
      realtimeHub.broadcastToRoles(["super_admin"], "leads", "LEAD_UPDATED", {
        leadId: lead._id.toString(),
        status: lead.status,
        notesCount: lead.notes?.length || 0,
        timestamp: Date.now(),
      });
      realtimeHub.broadcastToRoles(["super_admin"], "dashboard", "METRIC_UPDATE", {
        type: "lead",
        action: "updated",
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn("[MarketplaceLead] Admin lead update broadcast failed:", error.message);
    }

    res.status(200).json({
      success: true,
      message: "Lead updated successfully.",
      data: lead,
    });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

/**
 * Admin: DELETE a marketplace lead (Cleanup spam/test leads)
 */
export const deleteAdminLead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const lead = await MarketplaceLead.findByIdAndDelete(id);
    if (!lead) {
      return res.status(404).json({ success: false, message: "Lead not found." });
    }

    // Broadcast realtime event strictly to SuperAdmin
    try {
      realtimeHub.broadcastToRoles(["super_admin"], "leads", "LEAD_DELETED", {
        leadId: id.toString(),
        timestamp: Date.now(),
      });
      realtimeHub.broadcastToRoles(["super_admin"], "dashboard", "METRIC_UPDATE", {
        type: "lead",
        action: "deleted",
        timestamp: Date.now(),
      });
    } catch {}

    res.status(200).json({
      success: true,
      message: "Lead deleted successfully.",
      data: { id },
    });
  } catch (error) {
    next(error);
  }
};


/**
 * Admin: PATCH /admin/leads/:id/assign
 * Assign, reassign, or unassign (null) a lead to a consultant.
 * originalConsultantId is immutable — set on first assignment, never overwritten.
 */
export const adminAssignLead = async (req, res, next) => {
  const parsed = leadAssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return next(new ApiError(400, parsed.error.issues[0]?.message || "Invalid assignment."));
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new ApiError(400, "Invalid lead ID."));
  }

  const session = await mongoose.startSession();
  const notifications = [];
  let lead;
  let changed = false;
  let previousConsultantId = null;
  try {
    await session.withTransaction(async () => {
      lead = await MarketplaceLead.findById(req.params.id).session(session);
      if (!lead) throw new ApiError(404, "Lead not found.");
      const newConsultantId = parsed.data.consultantId
        ? new mongoose.Types.ObjectId(parsed.data.consultantId)
        : null;
      if (newConsultantId) {
        const consultant = await User.findOne({
          _id: newConsultantId,
          role: "consultant",
          status: "active",
        }).select("_id").session(session).lean();
        if (!consultant) throw new ApiError(400, "Consultant must be active.");
      }

      previousConsultantId = lead.assignedConsultantId;
      changed = String(previousConsultantId || "") !== String(newConsultantId || "");
      if (!changed) return;

      lead.assignedConsultantId = newConsultantId;
      lead.assignedBy = req.user._id;
      if (!lead.originalConsultantId && newConsultantId) {
        lead.originalConsultantId = newConsultantId;
      }
      lead.assignmentHistory.push({
        fromConsultantId: previousConsultantId || null,
        toConsultantId: newConsultantId,
        changedBy: req.user._id,
        reason: parsed.data.reason || "",
      });
      await lead.save({ session });
      await recordAuditLog({
        action: previousConsultantId
          ? newConsultantId
            ? "lead_reassigned"
            : "lead_unassigned"
          : "lead_assigned",
        portal: "admin_portal",
        performedBy: req.user._id,
        targetUser: newConsultantId || previousConsultantId || null,
        req,
        metadata: {
          leadId: lead._id.toString(),
          fromConsultantId: previousConsultantId?.toString() || null,
          toConsultantId: newConsultantId?.toString() || null,
          originalConsultantId: lead.originalConsultantId?.toString() || null,
          reason: parsed.data.reason || "",
        },
        session,
      });

      if (newConsultantId) {
        notifications.push(await createNotification({
          title: "Lead Assigned to You",
          message: "A lead has been assigned to your queue.",
          category: "lead",
          priority: "high",
          actionUrl: `/consultants/dashboard/leads/${lead._id}`,
          recipientId: newConsultantId,
          audience: "consultant",
          metadata: { leadId: lead._id.toString() },
          session,
          broadcast: false,
        }));
      }
      if (previousConsultantId && !previousConsultantId.equals(newConsultantId)) {
        notifications.push(await createNotification({
          title: newConsultantId ? "Lead Reassigned" : "Lead Returned to Pool",
          message: newConsultantId ? "A lead has been moved out of your queue." : "A lead has been returned to the unassigned pool.",
          category: "lead",
          priority: "normal",
          actionUrl: "/consultants/dashboard/leads",
          recipientId: previousConsultantId,
          audience: "consultant",
          metadata: { leadId: lead._id.toString() },
          session,
          broadcast: false,
        }));
      }
      if (!newConsultantId) {
        notifications.push(await createNotification({
          title: "Lead Returned to Pool",
          message: "An enquiry is available for assignment.",
          category: "lead",
          priority: "normal",
          actionUrl: "/admin/crm",
          audience: "admin",
          metadata: { leadId: lead._id.toString() },
          session,
          broadcast: false,
        }));
      }
    });

    res.status(200).json({
      success: true,
      message: parsed.data.consultantId ? "Lead assigned to consultant." : "Lead returned to the unassigned pool.",
      data: lead,
    });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
  for (const notification of notifications) {
    publishNotification(notification).catch((error) => {
      console.warn("[MarketplaceLead] Notification publish failed:", error.message);
    });
  }
  if (changed && lead) {
    const newConsultantId = parsed.data.consultantId;
    const assignmentEntry = lead.assignmentHistory[lead.assignmentHistory.length - 1];
    const assignmentEventId = assignmentEntry?._id?.toString() || lead.updatedAt.toISOString();
    const emailTargets = [
      newConsultantId
        ? { consultantId: newConsultantId, kind: "assigned" }
        : null,
      previousConsultantId && String(previousConsultantId) !== String(newConsultantId || "")
        ? { consultantId: previousConsultantId, kind: "reassigned" }
        : null,
    ].filter(Boolean);

    await Promise.all(emailTargets.map(async ({ consultantId, kind }) => {
      try {
        const consultant = await User.findById(consultantId).select("email").lean();
        if (!consultant?.email) return;
        const emailResult = await sendIdempotentEmail({
          eventKey: `marketplace-lead-assignment:${lead._id}:${assignmentEventId}:${kind}`,
          recipient: consultant.email,
          subject: kind === "assigned" ? "A marketplace lead was assigned to you" : "Marketplace lead assignment updated",
          text: kind === "assigned"
            ? `Lead ${lead._id} has been assigned to your queue. Sign in to the i-VANTAGE Consultant Portal to review it.`
            : `Lead ${lead._id} is no longer assigned to your queue. Sign in to the i-VANTAGE Consultant Portal to review your updated leads.`,
          html: `<p>Lead <strong>${lead._id}</strong> ${kind === "assigned" ? "has been assigned to your queue." : "is no longer assigned to your queue."}</p><p>Sign in to the i-VANTAGE Consultant Portal to review your updated leads.</p>`,
          sendFn: sendEmail,
        });
        if (!emailResult.sent) {
          console.warn(`[MarketplaceLead] Assignment email ${kind} was not sent to ${consultant.email}:`, emailResult.error || emailResult.reason || "unknown error");
        }
      } catch (error) {
        console.warn(`[MarketplaceLead] Assignment email ${kind} failed:`, error.message);
      }
    }));

    try {
      if (newConsultantId) {
        realtimeHub.broadcastToUser(newConsultantId, "leads", "LEAD_ASSIGNED", {
          leadId: lead._id.toString(),
          timestamp: Date.now(),
        });
      }
      if (previousConsultantId && String(previousConsultantId) !== String(newConsultantId || "")) {
        realtimeHub.broadcastToUser(previousConsultantId, "leads", "LEAD_REASSIGNED", {
          leadId: lead._id.toString(),
          timestamp: Date.now(),
        });
      }
      realtimeHub.broadcastToRoles(["super_admin"], "leads", "LEAD_ASSIGNED", {
        leadId: lead._id.toString(),
        consultantId: newConsultantId || null,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn("[MarketplaceLead] Assignment realtime broadcast failed:", error.message);
    }
  }
};

/**
 * Admin: GET /admin/leads — with consultant filter support
 */
export const getAdminLeadsV2 = async (req, res, next) => {
  try {
    const { status, vendorId, consultantId, page = 1, limit = 30 } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (vendorId) filter.vendorId = vendorId;
    if (consultantId === "null" || consultantId === "unassigned") {
      filter.assignedConsultantId = null;
    } else if (consultantId) {
      filter.assignedConsultantId = consultantId;
    }

    const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));
    const numericLimit = Math.min(100, Math.max(1, Number(limit)));

    const [leads, total] = await Promise.all([
      MarketplaceLead.find(filter)
        .populate("listingId", "title slug location")
        .populate("vendorId", "name fullName email businessName")
        .populate("assignedConsultantId", "name email")
        .sort("-createdAt")
        .skip(skip)
        .limit(numericLimit),
      MarketplaceLead.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: leads,
      pagination: { total, page: Number(page), pages: Math.ceil(total / numericLimit), limit: numericLimit },
    });
  } catch (error) {
    next(error);
  }
};
