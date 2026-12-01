import mongoose from "mongoose";

const emailDispatchLogSchema = new mongoose.Schema(
  {
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventKey: {
      type: String,
      required: true,
      trim: true,
    },
    recipient: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["sending", "sent", "failed"],
      default: "sending",
    },
    attempts: {
      type: Number,
      default: 1,
    },
    lastError: {
      type: String,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const EmailDispatchLog =
  mongoose.models.EmailDispatchLog ||
  mongoose.model("EmailDispatchLog", emailDispatchLogSchema, "email_dispatch_logs");

export default EmailDispatchLog;
