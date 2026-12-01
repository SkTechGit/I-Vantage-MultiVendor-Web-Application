import mongoose from "mongoose";
import "../users/user.model.js";
import "../auth/auth.model.js";

/* -------------------------------------------------------------------------- */
/*  10-state SLA-enriched MarketplaceLead schema (Phase 4)                    */
/* -------------------------------------------------------------------------- */

const followUpSchema = new mongoose.Schema(
  {
    scheduledAt: { type: Date, required: true },
    outcome: {
      type: String,
      enum: ["pending", "completed", "no_answer", "rescheduled", "cancelled"],
      default: "pending",
    },
    notes: { type: String, trim: true, default: "" },
    conductedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: true, timestamps: false }
);

const visitSchema = new mongoose.Schema(
  {
    scheduledAt: { type: Date, required: true },
    location: { type: String, trim: true, default: "" },
    outcome: {
      type: String,
      enum: ["pending", "visited", "no_show", "cancelled", "converted"],
      default: "pending",
    },
    notes: { type: String, trim: true, default: "" },
    conductedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: true, timestamps: false }
);

const assignmentHistorySchema = new mongoose.Schema(
  {
    fromConsultantId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    toConsultantId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
    reason: { type: String, trim: true, default: "" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: true, timestamps: false }
);

const marketplaceLeadSchema = new mongoose.Schema(
  {
    listingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceListing",
      index: true,
      default: null,
    },
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      index: true,
      default: null,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      index: true,
      default: null,
    },
    /* ---- Routing metadata ---- */
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },
    pageUrl: { type: String, trim: true, default: "" },
    channel: {
      type: String,
      enum: ["web", "whatsapp", "chatbot", "manual", "meta_ads", "google_ads", "partner_referral", "direct", "other"],
      default: "web",
    },
    attribution: {
      sourceForm: { type: String, trim: true, default: "" },
      utmSource: { type: String, trim: true, default: "" },
      utmMedium: { type: String, trim: true, default: "" },
      utmCampaign: { type: String, trim: true, default: "" },
      utmTerm: { type: String, trim: true, default: "" },
      utmContent: { type: String, trim: true, default: "" },
    },
    /* ---- Contact snapshot at time of enquiry ---- */
    contactSnapshot: {
      name: { type: String, trim: true, default: "" },
      phone: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, default: "" },
    },
    /* Normalised E.164-lite phone for dedupe */
    phoneNorm: { type: String, trim: true, default: "", index: true },

    spaceTitle: { type: String, trim: true, default: "" },
    spaceLocation: { type: String, trim: true, default: "" },

    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    message: { type: String, trim: true, default: "" },

    source: {
      type: String,
      enum: [
        "listing_enquiry",
        "contact_form",
        "callback_request",
        "general_enquiry",
        "marketplace_enquiry",
        "profile_cta",
      ],
      default: "listing_enquiry",
    },

    assignedConsultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    originalConsultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignmentHistory: { type: [assignmentHistorySchema], default: [] },

    /* 10-state workflow */
    status: {
      type: String,
      enum: [
        "new",
        "contacted",
        "requirement_understood",
        "details_shared",
        "site_visit_scheduled",
        "site_visit_completed",
        "negotiation",
        "booking_confirmed",
        "lost",
        "on_hold",
      ],
      default: "new",
      index: true,
    },

    /* SLA fields */
    firstResponseAt: { type: Date, default: null },
    nextFollowUpAt: { type: Date, default: null },
    slaDueAt: { type: Date, default: null },
    slaStage: {
      type: String,
      enum: ["ok", "warning", "breached", "critical"],
      default: "ok",
      index: true,
    },

    /* Embedded activity */
    followUps: [followUpSchema],
    visits: [visitSchema],

    /* Booking stub (used when status=converted) */
    booking: {
      confirmedAt: { type: Date, default: null },
      value: { type: Number, default: null },
      notes: { type: String, trim: true, default: "" },
    },

    notes: [
      {
        authorId: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
        authorName: { type: String, default: "" },
        text: { type: String, required: true, trim: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

/* ---- Indexes ---- */
marketplaceLeadSchema.index({ vendorId: 1, status: 1 });
marketplaceLeadSchema.index({ assignedConsultantId: 1, status: 1 });
marketplaceLeadSchema.index({ createdAt: -1 });
/* Partial index for SLA monitor — only open leads that may be breached */
marketplaceLeadSchema.index(
  { slaDueAt: 1 },
  {
    name: "sla_due_partial",
    partialFilterExpression: {
      status: { $nin: ["booking_confirmed", "lost"] },
      slaDueAt: { $ne: null },
    },
  }
);
/* 24-hour dedupe: same phone + listing within window (sparse) */
marketplaceLeadSchema.index(
  { phoneNorm: 1, listingId: 1, createdAt: -1 },
  { name: "dedupe_phone_listing" }
);

const MarketplaceLead =
  mongoose.models.MarketplaceLead ||
  mongoose.model("MarketplaceLead", marketplaceLeadSchema, "marketplace_leads");

export default MarketplaceLead;
