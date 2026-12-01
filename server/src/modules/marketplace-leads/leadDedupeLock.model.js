import mongoose from "mongoose";

const leadDedupeLockSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "MarketplaceLead", required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

leadDedupeLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const LeadDedupeLock =
  mongoose.models.LeadDedupeLock ||
  mongoose.model("LeadDedupeLock", leadDedupeLockSchema, "marketplace_lead_dedupe_locks");

export default LeadDedupeLock;
