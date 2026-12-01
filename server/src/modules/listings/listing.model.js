import mongoose from "mongoose";
import "../marketplace-categories/category.model.js";
import "../amenities/amenity.model.js";
import "../marketplace-services/service.model.js";
import "../media/media.model.js";
import "../users/user.model.js";
import "../auth/auth.model.js";

const listingSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      required: false,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    legacySlugs: [
      {
        type: String,
        lowercase: true,
        trim: true,
        index: true,
      },
    ],
    description: {
      type: String,
      default: "",
      trim: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceCategory",
      required: true,
      index: true,
    },
    location: {
      city: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        index: true,
      },
      area: {
        type: String,
        required: true,
        trim: true,
      },
      address: {
        type: String,
        required: true,
        trim: true,
      },
      lat: {
        type: Number,
      },
      lng: {
        type: Number,
      },
    },
    pricing: {
      basePrice: {
        type: Number,
        required: true,
        min: 0,
      },
      currency: {
        type: String,
        default: "INR",
      },
      unit: {
        type: String,
        enum: ["per-day", "per-hour", "per-month", "per-seat", "per-year"],
        default: "per-month",
      },
    },
    capacity: {
      type: Number,
      default: 1,
    },
    serviceIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MarketplaceService",
      },
    ],
    amenityIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MarketplaceAmenity",
      },
    ],
    customAmenities: [
      {
        type: String,
        trim: true,
      },
    ],
    media: [
      {
        mediaId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "MarketplaceMediaAsset",
          required: true,
        },
        order: {
          type: Number,
          default: 0,
        },
      },
    ],
    status: {
      type: String,
      enum: ["draft", "pending_review", "approved", "rejected", "update_required", "deleted"],
      default: "pending_review",
      required: true,
    },
    isLive: {
      type: Boolean,
      default: false,
      required: true,
    },
    availability: {
      type: String,
      enum: ["available", "temporarily_unavailable", "sold_out"],
      default: "available",
      required: true,
    },
    seo: {
      title: { type: String, trim: true, default: "" },
      meta: { type: String, trim: true, default: "" },
      h1: { type: String, trim: true, default: "" },
      keywords: { type: [String], default: [] },
      altTexts: { type: [String], default: [] },
      internalLinks: { type: [String], default: [] },
    },
    publishedRevision: {
      type: Number,
      default: 0,
      min: 0,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
    },
    approvedAt: {
      type: Date,
    },
    publishedAt: {
      type: Date,
    },
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      default: null,
    },
    consultantOverrideId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
    },
    effectiveConsultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
    },
    createdByConsultantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes specified in system design
listingSchema.index({ isLive: 1, categoryId: 1, "location.city": 1 });
listingSchema.index({ vendorId: 1, status: 1 });
listingSchema.index({ isLive: 1, "pricing.basePrice": 1 });
listingSchema.index({ propertyId: 1 });
listingSchema.index({ effectiveConsultantId: 1, status: 1 });

const Listing =
  mongoose.models.MarketplaceListing ||
  mongoose.model("MarketplaceListing", listingSchema, "marketplace_listings");

export default Listing;
