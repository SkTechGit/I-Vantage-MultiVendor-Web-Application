import mongoose from "mongoose";

const focalPositionSchema = new mongoose.Schema(
  {
    x: { type: Number, min: 0, max: 100, default: 50 },
    y: { type: Number, min: 0, max: 100, default: 50 },
  },
  { _id: false }
);

const profileImageSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: "" },
    publicId: { type: String, trim: true, default: "" },
    altText: { type: String, trim: true, maxlength: 180, default: "" },
    width: { type: Number, min: 1, default: null },
    height: { type: Number, min: 1, default: null },
    format: { type: String, trim: true, default: "" },
    focalPosition: { type: focalPositionSchema, default: () => ({}) },
  },
  { _id: false }
);

const socialLinksSchema = new mongoose.Schema(
  {
    linkedin: { type: String, trim: true, default: "" },
    instagram: { type: String, trim: true, default: "" },
    github: { type: String, trim: true, default: "" },
    portfolio: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const teamMemberSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 120, default: "" },
    slug: { type: String, lowercase: true, trim: true, default: "" },
    designation: { type: String, trim: true, maxlength: 120, default: "" },
    department: { type: String, trim: true, maxlength: 100, default: "" },
    shortBio: { type: String, trim: true, maxlength: 420, default: "" },
    about: { type: String, trim: true, maxlength: 8000, default: "" },
    professionalIntroduction: { type: String, trim: true, maxlength: 1200, default: "" },
    experienceSummary: { type: String, trim: true, maxlength: 500, default: "" },
    achievements: { type: String, trim: true, maxlength: 1200, default: "" },
    skills: { type: [String], default: [] },
    responsibilities: { type: [String], default: [] },
    memberNumber: { type: String, trim: true, maxlength: 30, default: "" },
    recognitionLabel: { type: String, trim: true, maxlength: 90, default: "" },
    professionalEmail: { type: String, trim: true, lowercase: true, default: "" },
    profileImage: { type: profileImageSchema, default: () => ({}) },
    socialLinks: { type: socialLinksSchema, default: () => ({}) },
    isFeatured: { type: Boolean, default: false, index: true },
    displayOrder: { type: Number, min: 0, max: 10000, default: 0 },
    cardStyle: {
      type: String,
      enum: ["hanging-3d", "circular", "arch", "minimal"],
      default: "hanging-3d",
    },
    cardAccentTheme: {
      type: String,
      enum: ["blue", "navy", "gold", "sky"],
      default: "blue",
    },
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },
    publishedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Auth", default: null },
    seedKey: { type: String, default: null, select: false },
  },
  { timestamps: true, collection: "team_members" }
);

teamMemberSchema.index({ status: 1, displayOrder: 1, createdAt: 1 });
teamMemberSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { status: "published" } }
);
teamMemberSchema.index(
  { seedKey: 1 },
  { unique: true, partialFilterExpression: { seedKey: { $type: "string" } } }
);

const TeamMember =
  mongoose.models.TeamMember || mongoose.model("TeamMember", teamMemberSchema);

export default TeamMember;
