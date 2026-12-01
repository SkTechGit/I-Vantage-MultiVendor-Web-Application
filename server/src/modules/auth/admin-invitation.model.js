import mongoose from "mongoose";

const adminInvitationSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    role: {
      type: String,
      enum: ["super_admin", "vendor", "user", "professional"],
      default: "vendor",
      required: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },

    acceptedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["pending", "accepted", "revoked", "expired"],
      default: "pending",
    },

    deliveryStatus: {
      type: String,
      enum: ["pending_send", "sent", "failed", "cancelled"],
      default: "pending_send",
      index: true,
    },

    deliveryGeneration: {
      type: Number,
      default: 1,
      min: 1,
    },

    deliveryAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastDeliveryAttemptAt: {
      type: Date,
      default: null,
    },

    lastSentAt: {
      type: Date,
      default: null,
    },

    lastDeliveryError: {
      type: String,
      default: null,
      maxlength: 300,
    },
  },
  {
    timestamps: true,
  }
);

adminInvitationSchema.index({ createdAt: -1 });
adminInvitationSchema.index({ email: 1, status: 1 });
adminInvitationSchema.index({ status: 1, deliveryStatus: 1, createdAt: -1 });

// Method to check if invitation is still valid
adminInvitationSchema.methods.isValid = function () {
  return (
    this.status === "pending" &&
    !this.acceptedAt &&
    new Date() < new Date(this.expiresAt)
  );
};

const AdminInvitation = mongoose.model(
  "AdminInvitation",
  adminInvitationSchema
);

export default AdminInvitation;
