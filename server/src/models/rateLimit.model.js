import mongoose from "mongoose";

const rateLimitSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
  },
  count: {
    type: Number,
    default: 1,
  },
  lockUntil: {
    type: Date,
    default: null,
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expires: 0 }, // MongoDB TTL deletes expired counter documents automatically
  },
});

const RateLimit =
  mongoose.models.RateLimit ||
  mongoose.model("RateLimit", rateLimitSchema, "rate_limits");

export default RateLimit;
