import mongoose from "mongoose";
import { APPLICATION_STATUS } from "./consultant.constants.js";

const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

const Counter =
  mongoose.models.IvcCounter ||
  mongoose.model("IvcCounter", counterSchema, "ivc_counters");

const consultantApplicationSchema = new mongoose.Schema(
  {
    refNo: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    emailNorm: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phoneNorm: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    verifyTokenHash: {
      type: String,
      default: null,
      index: true,
    },
    verifyExpiresAt: {
      type: Date,
      default: null,
    },
    resumeTokenHash: {
      type: String,
      default: null,
      index: true,
    },
    resumeExpiresAt: {
      type: Date,
      default: null,
    },
    currentStep: {
      type: Number,
      default: 1,
      min: 1,
      max: 3,
    },
    steps: {
      step1: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
      step2: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
      step3: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
    },
    consent: {
      accepted: { type: Boolean, default: false },
      version: { type: String, trim: true, default: "" },
      ts: { type: Date, default: null },
      ip: { type: String, trim: true, default: "" },
    },
    utm: {
      source: { type: String, trim: true, default: "" },
      medium: { type: String, trim: true, default: "" },
      campaign: { type: String, trim: true, default: "" },
      content: { type: String, trim: true, default: "" },
      term: { type: String, trim: true, default: "" },
      landing_page: { type: String, trim: true, default: "" },
    },
    applicationSource: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: Object.values(APPLICATION_STATUS),
      default: APPLICATION_STATUS.DRAFT,
    },
    reviewerNotes: {
      type: String,
      trim: true,
      default: "",
    },
    reviewReason: {
      type: String,
      trim: true,
      default: "",
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    approvedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
    },
    approvedProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ConsultantProfile",
      default: null,
    },
    setPasswordTokenHash: {
      type: String,
      default: null,
      index: true,
    },
    setPasswordExpiresAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

consultantApplicationSchema.index({ status: 1, createdAt: -1 });

export async function generateNextApplicationRefNo(session = null) {
  const year = new Date().getFullYear();
  const key = `consultant_application_${year}`;
  const doc = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", ...(session ? { session } : {}) }
  );
  return `IVC-${year}-${String(doc.seq).padStart(6, "0")}`;
}

const ConsultantApplication =
  mongoose.models.ConsultantApplication ||
  mongoose.model(
    "ConsultantApplication",
    consultantApplicationSchema,
    "consultant_applications"
  );

export default ConsultantApplication;
