/**
 * leadConsultant.controller.js — Phase 4
 * Consultant-scoped lead CRUD (NO delete per spec).
 */

import MarketplaceLead from "./lead.model.js";
import { scopedToConsultant } from "../../utils/scopedQuery.js";
import realtimeHub from "../realtime/realtime.hub.js";
import asyncHandler from "../../utils/asyncHandler.js";
import ApiError from "../../utils/ApiError.js";
import mongoose from "mongoose";
import { recordAuditLog } from "../../utils/auditLogger.js";
import {
  consultantLeadUpdateSchema,
  followUpCreateSchema,
  followUpUpdateSchema,
  visitCreateSchema,
  visitUpdateSchema,
} from "./lead.validation.js";

const ALLOWED_STATUS_TRANSITIONS = {
  new: ["contacted", "on_hold", "lost"],
  contacted: ["requirement_understood", "details_shared", "site_visit_scheduled", "negotiation", "on_hold", "lost"],
  requirement_understood: ["details_shared", "site_visit_scheduled", "negotiation", "on_hold", "lost"],
  details_shared: ["site_visit_scheduled", "negotiation", "on_hold", "lost"],
  site_visit_scheduled: ["site_visit_completed", "on_hold", "lost"],
  site_visit_completed: ["details_shared", "negotiation", "booking_confirmed", "on_hold", "lost"],
  negotiation: ["details_shared", "booking_confirmed", "on_hold", "lost"],
  on_hold: ["contacted", "requirement_understood", "details_shared", "site_visit_scheduled", "negotiation", "lost"],
  booking_confirmed: [],
  lost: [],
};
const RESPONSE_STATUSES = [
  "contacted",
  "requirement_understood",
  "details_shared",
  "site_visit_scheduled",
  "site_visit_completed",
  "negotiation",
  "booking_confirmed",
];

function canTransition(from, to) {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

async function auditLeadStatusChange({ lead, fromStatus, req, session }) {
  if (fromStatus === lead.status) return;
  await recordAuditLog({
    action: "lead_status_changed",
    portal: "consultant_portal",
    performedBy: req.user._id,
    req,
    metadata: {
      leadId: lead._id.toString(),
      fromStatus,
      toStatus: lead.status,
      assignedConsultantId: req.user._id.toString(),
    },
    session,
  });
}

/**
 * GET /consultants/me/leads
 */
export const getMyLeads = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 30, search } = req.query;

  const filter = scopedToConsultant(req, "assignedConsultantId");
  if (status) filter.status = status;
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: re }, { phone: re }, { spaceTitle: re }];
  }

  const skip = (Math.max(1, Number(page)) - 1) * Math.min(100, Math.max(1, Number(limit)));
  const numLimit = Math.min(100, Math.max(1, Number(limit)));

  const [leads, total] = await Promise.all([
    MarketplaceLead.find(filter)
      .select("-notes -contactSnapshot")
      .sort({ slaStage: -1, createdAt: -1 })
      .skip(skip)
      .limit(numLimit)
      .lean(),
    MarketplaceLead.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: leads,
    pagination: { total, page: Number(page), pages: Math.ceil(total / numLimit), limit: numLimit },
  });
});

/**
 * GET /consultants/me/leads/:id
 */
export const getMyLeadById = asyncHandler(async (req, res) => {
  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const lead = await MarketplaceLead.findOne(filter)
    .populate("listingId", "title slug location")
    .populate("propertyId", "name address")
    .lean();

  if (!lead) throw new ApiError(404, "Lead not found or access denied.");
  res.status(200).json({ success: true, data: lead });
});

/**
 * PATCH /consultants/me/leads/:id
 * Update status + add note. Sets firstResponseAt on first action.
 */
export const updateMyLead = asyncHandler(async (req, res) => {
  const parsed = consultantLeadUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid lead update.");
  const { status, note, nextFollowUpAt } = parsed.data;

  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const session = await mongoose.startSession();
  let lead;
  let statusChanged = false;
  let previousStatus = null;
  try {
    await session.withTransaction(async () => {
      statusChanged = false;
      lead = await MarketplaceLead.findOne(filter).session(session);
      if (!lead) throw new ApiError(404, "Lead not found or access denied.");

      previousStatus = lead.status;
      if (status && status !== lead.status) {
        if (!canTransition(lead.status, status)) {
          throw new ApiError(400, `Cannot transition from "${lead.status}" to "${status}".`);
        }
        lead.status = status;
        statusChanged = true;
        if (!lead.firstResponseAt && RESPONSE_STATUSES.includes(status)) {
          lead.firstResponseAt = new Date();
          lead.slaStage = "ok";
        }
        if (RESPONSE_STATUSES.includes(status)) {
          lead.slaStage = "ok";
        }
      }

      if (note) {
        lead.notes.push({
          authorId: req.user._id,
          authorName: req.user.name || req.user.fullName || "Consultant",
          text: note.trim(),
          createdAt: new Date(),
        });
      }

      if (nextFollowUpAt) lead.nextFollowUpAt = new Date(nextFollowUpAt);

      await lead.save({ session });
      if (statusChanged) await auditLeadStatusChange({ lead, fromStatus: previousStatus, req, session });
    });
  } finally {
    await session.endSession();
  }

  // SSE
  try {
    realtimeHub.broadcastToRoles(["super_admin"], "leads", "LEAD_UPDATED", {
      leadId: lead._id.toString(),
      status: lead.status,
      updatedBy: req.user._id.toString(),
      timestamp: Date.now(),
    });
  } catch {}

  res.status(200).json({ success: true, message: "Lead updated.", data: lead });
});

/**
 * POST /consultants/me/leads/:id/followups
 */
export const addFollowUp = asyncHandler(async (req, res) => {
  const parsed = followUpCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid follow-up.");
  const { scheduledAt, notes } = parsed.data;

  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const lead = await MarketplaceLead.findOne(filter);
  if (!lead) throw new ApiError(404, "Lead not found or access denied.");

  lead.followUps.push({
    scheduledAt: new Date(scheduledAt),
    notes: (notes || "").trim(),
    conductedBy: req.user._id,
    outcome: "pending",
  });

  // Update nextFollowUpAt to earliest pending
  const pending = lead.followUps
    .filter((f) => f.outcome === "pending")
    .sort((a, b) => a.scheduledAt - b.scheduledAt);
  if (pending.length) lead.nextFollowUpAt = pending[0].scheduledAt;
  await lead.save();
  res.status(201).json({ success: true, data: lead.followUps });
});

/**
 * PATCH /consultants/me/leads/:id/followups/:fid
 */
export const updateFollowUp = asyncHandler(async (req, res) => {
  const parsed = followUpUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid follow-up update.");
  const { outcome, notes, completedAt, scheduledAt } = parsed.data;

  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const lead = await MarketplaceLead.findOne(filter);
  if (!lead) throw new ApiError(404, "Lead not found or access denied.");

  const fu = lead.followUps.id(req.params.fid);
  if (!fu) throw new ApiError(404, "Follow-up not found.");

  if (outcome) fu.outcome = outcome;
  if (notes !== undefined) fu.notes = notes.trim();
  if (scheduledAt) fu.scheduledAt = new Date(scheduledAt);
  if (completedAt) fu.completedAt = new Date(completedAt);
  else if (outcome && outcome !== "pending") fu.completedAt = new Date();

  const pendingFollowUps = lead.followUps
    .filter((item) => item.outcome === "pending")
    .sort((a, b) => a.scheduledAt - b.scheduledAt);
  lead.nextFollowUpAt = pendingFollowUps[0]?.scheduledAt || null;

  await lead.save();
  res.status(200).json({ success: true, data: lead.followUps });
});

/**
 * POST /consultants/me/leads/:id/visits
 */
export const addVisit = asyncHandler(async (req, res) => {
  const parsed = visitCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid visit.");
  const { scheduledAt, location, notes } = parsed.data;

  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const session = await mongoose.startSession();
  let lead;
  let previousStatus;
  try {
    await session.withTransaction(async () => {
      lead = await MarketplaceLead.findOne(filter).session(session);
      if (!lead) throw new ApiError(404, "Lead not found or access denied.");
      previousStatus = lead.status;

      lead.visits.push({
        scheduledAt: new Date(scheduledAt),
        location: (location || "").trim(),
        notes: (notes || "").trim(),
        conductedBy: req.user._id,
        outcome: "pending",
      });

      if (["contacted", "requirement_understood", "details_shared"].includes(lead.status)) {
        lead.status = "site_visit_scheduled";
      }
      if (!lead.firstResponseAt) {
        lead.firstResponseAt = new Date();
        lead.slaStage = "ok";
      }

      await lead.save({ session });
      await auditLeadStatusChange({ lead, fromStatus: previousStatus, req, session });
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json({ success: true, data: lead.visits });
});

/**
 * PATCH /consultants/me/leads/:id/visits/:vid
 */
export const updateVisit = asyncHandler(async (req, res) => {
  const parsed = visitUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid visit update.");
  const { outcome, notes, completedAt } = parsed.data;

  const filter = scopedToConsultant(req, "assignedConsultantId", { _id: req.params.id });
  const session = await mongoose.startSession();
  let lead;
  let previousStatus;
  try {
    await session.withTransaction(async () => {
      lead = await MarketplaceLead.findOne(filter).session(session);
      if (!lead) throw new ApiError(404, "Lead not found or access denied.");
      previousStatus = lead.status;

      const visit = lead.visits.id(req.params.vid);
      if (!visit) throw new ApiError(404, "Visit not found.");

      if (outcome) visit.outcome = outcome;
      if (notes !== undefined) visit.notes = notes.trim();
      if (completedAt) visit.completedAt = new Date(completedAt);
      else if (outcome && outcome !== "pending") visit.completedAt = new Date();

      if (outcome === "visited" && lead.status === "site_visit_scheduled") {
        lead.status = "site_visit_completed";
      }

      await lead.save({ session });
      await auditLeadStatusChange({ lead, fromStatus: previousStatus, req, session });
    });
  } finally {
    await session.endSession();
  }
  res.status(200).json({ success: true, data: lead.visits });
});
