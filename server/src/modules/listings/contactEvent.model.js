import mongoose from "mongoose";

const { Schema } = mongoose;

const FOUR_HUNDRED_DAYS_SECONDS = 400 * 24 * 60 * 60;

const contactEventSchema = new Schema(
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
    consultantId: {
      type: Schema.Types.ObjectId,
      ref: "MarketplaceUser",
      default: null,
      index: true,
    },
    eventType: {
      type: String,
      enum: ["call_click", "email_click"],
      required: true,
    },
    resolvedType: {
      type: String,
      enum: ["consultant", "company_default"],
      default: "company_default",
    },
    pageUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 512,
    },
    ipHash: {
      type: String,
      default: "",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

contactEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: FOUR_HUNDRED_DAYS_SECONDS });
contactEventSchema.index({ consultantId: 1, eventType: 1, createdAt: -1 });

export const ContactEvent = mongoose.model("ContactEvent", contactEventSchema);
export default ContactEvent;
