import mongoose from "mongoose";

export const PARTNER_SUGGESTION_STATUSES = [
  "submitted",
  "under_review",
  "contacted",
  "meeting_scheduled",
  "documents_pending",
  "onboarding_in_progress",
  "onboarded",
  "rejected",
  "on_hold",
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: PARTNER_SUGGESTION_STATUSES, required: true },
    reason: { type: String, trim: true, default: "", maxlength: 500 },
    actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actorType: { type: String, enum: ["consultant", "admin", "system"], required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const partnerDocumentSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    resourceType: { type: String, enum: ["raw", "image"], required: true },
    format: { type: String, required: true },
    fileName: { type: String, trim: true, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", required: true },
    uploadedAt: { type: Date, default: Date.now },
  }
);

const partnerSuggestionSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 150 },
    contactName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    area: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, trim: true, default: "", maxlength: 80 },
    partnerType: {
      type: String,
      enum: ["coworking_operator", "managed_office_operator", "commercial_landlord", "other"],
      required: true,
    },
    services: { type: [String], default: [] },
    website: { type: String, trim: true, lowercase: true, default: "" },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
    partnerLeadId: { type: String, trim: true, default: "", maxlength: 100 },
    dedupeKeys: { type: [String], default: undefined, select: false },
    onboardingOwner: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
    documents: { type: [partnerDocumentSchema], default: [] },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
    onboardedAt: { type: Date, default: null },
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: PARTNER_SUGGESTION_STATUSES,
      default: "submitted",
      required: true,
    },
    statusReason: { type: String, trim: true, default: "", maxlength: 500 },
    statusChangedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
    statusChangedAt: { type: Date, default: null },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.dedupeKeys;
        ret.documents = (ret.documents || []).map(({ _id, fileName, uploadedAt }) => ({
          _id,
          fileName,
          uploadedAt,
        }));
        return ret;
      },
    },
  }
);

partnerSuggestionSchema.index({ referredBy: 1, createdAt: -1 });
partnerSuggestionSchema.index({ status: 1, createdAt: -1 });
partnerSuggestionSchema.index({ dedupeKeys: 1 }, { unique: true, sparse: true, name: "partner_dedupe_keys_unique" });

const PartnerSuggestion =
  mongoose.models.PartnerSuggestion ||
  mongoose.model("PartnerSuggestion", partnerSuggestionSchema, "partner_suggestions");

export default PartnerSuggestion;
