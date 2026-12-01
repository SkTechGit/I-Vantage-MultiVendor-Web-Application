import mongoose from "mongoose";

const assignmentHistoryEntrySchema = new mongoose.Schema(
  {
    consultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      required: true,
    },
    from: {
      type: Date,
      required: true,
      default: Date.now,
    },
    to: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: "",
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      required: true,
    },
  },
  { _id: true }
);

const propertySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    geo: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    partner: {
      name: { type: String, trim: true, default: "" },
      phone: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, lowercase: true, default: "" },
      vendorUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MarketplaceUser",
        default: null,
      },
    },
    consultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
    },
    status: {
      type: String,
      enum: ["unassigned", "assigned", "on_hold", "archived"],
      default: "unassigned",
      required: true,
    },
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
      immutable: true,
    },
    assignmentHistory: {
      type: [assignmentHistoryEntrySchema],
      default: [],
    },
    manualReviewRequired: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

propertySchema.index({ consultantId: 1, status: 1 });
propertySchema.index({ city: 1, area: 1 });
propertySchema.index({ name: "text", address: "text" });

const Property =
  mongoose.models.Property ||
  mongoose.model("Property", propertySchema, "properties");

export default Property;
