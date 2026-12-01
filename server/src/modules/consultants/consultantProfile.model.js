import mongoose from "mongoose";
import env from "../../config/env.config.js";
import { PROFILE_STATUS, WORK_PREFERENCES } from "./consultant.constants.js";

const experienceSubSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    organization: { type: String, trim: true, default: "" },
    startYear: { type: Number, required: true },
    endYear: { type: Number, default: null },
    description: { type: String, trim: true, default: "" },
  },
  { _id: true }
);

const contactHistorySubSchema = new mongoose.Schema(
  {
    phone: { type: String, trim: true, default: null },
    email: { type: String, trim: true, lowercase: true, default: null },
    from: { type: Date, required: true, default: Date.now },
    to: { type: Date, default: null },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },
    reason: { type: String, trim: true, default: "" },
  },
  { _id: true }
);

const consultantProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      required: true,
      unique: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    headline: {
      type: String,
      trim: true,
      default: "Independent Commercial Real Estate Consultant",
    },
    bio: {
      type: String,
      trim: true,
      default: "",
    },
    photoUrl: {
      type: String,
      trim: true,
      default: "",
    },
    city: {
      type: String,
      trim: true,
      default: "Gurugram",
    },
    state: {
      type: String,
      trim: true,
      default: "Haryana",
    },
    operatingAreas: {
      type: [String],
      default: [],
    },
    secondaryCities: {
      type: [String],
      default: [],
    },
    skills: {
      type: [String],
      default: [],
    },
    primarySkill: {
      type: String,
      trim: true,
      default: "Workspace Advisory",
    },
    languages: {
      type: [String],
      default: ["English", "Hindi"],
    },
    yearsExperience: {
      type: Number,
      default: 0,
      min: 0,
    },
    experience: {
      type: [experienceSubSchema],
      default: [],
    },
    linkedinUrl: {
      type: String,
      trim: true,
      default: "",
    },
    websiteUrl: {
      type: String,
      trim: true,
      default: "",
    },
    workPreference: {
      type: String,
      enum: WORK_PREFERENCES,
      default: "full_time",
    },
    officialPhone: {
      type: String,
      trim: true,
      default: null,
    },
    officialEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    contactPublicApproved: {
      type: Boolean,
      default: false,
    },
    contactHistory: {
      type: [contactHistorySubSchema],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(PROFILE_STATUS),
      default: PROFILE_STATUS.DRAFT,
    },
    publicVisible: {
      type: Boolean,
      default: false,
    },
    capacityTarget: {
      type: Number,
      default: () => env.ivc.consultantCapacityTarget || 10,
      min: 1,
      max: 100,
    },
    revision: {
      pending: { type: Boolean, default: false },
      changes: { type: mongoose.Schema.Types.Mixed, default: null },
      requestedAt: { type: Date, default: null },
      reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Auth",
        default: null,
      },
      reviewedAt: { type: Date, default: null },
      rejectionReason: { type: String, trim: true, default: "" },
    },
    version: {
      type: Number,
      default: 1,
    },
    suspensionReason: {
      type: String,
      trim: true,
      default: "",
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

consultantProfileSchema.index({ publicVisible: 1, status: 1 });
consultantProfileSchema.index(
  { officialPhone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: PROFILE_STATUS.PUBLISHED,
      officialPhone: { $type: "string" },
    },
  }
);
consultantProfileSchema.index(
  { officialEmail: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: PROFILE_STATUS.PUBLISHED,
      officialEmail: { $type: "string" },
    },
  }
);

const ConsultantProfile =
  mongoose.models.ConsultantProfile ||
  mongoose.model(
    "ConsultantProfile",
    consultantProfileSchema,
    "consultant_profiles"
  );

export default ConsultantProfile;
