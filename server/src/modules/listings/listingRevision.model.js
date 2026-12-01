import mongoose from "mongoose";

const { Schema } = mongoose;

const listingRevisionSchema = new Schema(
  {
    listingId: {
      type: Schema.Types.ObjectId,
      ref: "Listing",
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      default: null,
    },
    tier: {
      type: String,
      enum: ["A", "B", "C"],
      required: true,
      default: "B",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "superseded"],
      default: "pending",
      required: true,
      index: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    diff: {
      type: Schema.Types.Mixed,
      default: {},
    },
    seoReport: {
      type: Schema.Types.Mixed,
      default: null,
    },
    changeSummary: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    requestedByModel: {
      type: String,
      enum: ["MarketplaceUser", "Auth"],
      default: "MarketplaceUser",
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

listingRevisionSchema.index({ listingId: 1, status: 1, createdAt: -1 });
listingRevisionSchema.index({ status: 1, tier: 1, createdAt: 1 });

export const ListingRevision = mongoose.model("ListingRevision", listingRevisionSchema);
export default ListingRevision;
