import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        "admin_invited",
        "admin_invitation_resent",
        "admin_invitation_revoked",
        "admin_signup_request",
        "admin_invitation_accepted",
        "admin_approved",
        "admin_rejected",
        "admin_suspended",
        "admin_login",
        "vendor_login",
        "user_login",
        "vendor_signup",
        "vendor_registered",
        "user_signup",
        "member_role_changed",
        "member_status_toggled",
        "admin_status_toggled",
        "token_refreshed",
        "member_deleted",
        "listing_created",
        "listing_updated",
        "listing_submitted_for_review",
        "listing_approved",
        "listing_rejected",
        "listing_live_toggled",
        "listing_deleted",
        "listing_revision_submitted",
        "listing_revision_approved",
        "listing_revision_rejected",
        "listing_availability_toggled",
        "consultant_application_started",
        "consultant_email_verified",
        "consultant_application_submitted",
        "consultant_password_set",
        "consultant_approved",
        "consultant_rejected",
        "consultant_info_requested",
        "consultant_profile_updated",
        "consultant_revision_approved",
        "consultant_revision_rejected",
        "consultant_login",
        "consultant_suspended",
        "consultant_activated",
        "contact_changed",
        "property_created",
        "property_updated",
        "property_assigned",
        "property_reassigned",
        "property_unassigned",
        "property_archived",
        "consultant_property_notes_updated",
        "lead_created",
        "lead_assigned",
        "lead_reassigned",
        "lead_unassigned",
        "lead_status_changed",
        "partner_suggested",
        "partner_status_changed",
        "partner_document_uploaded",
        "staff_permissions_updated",
        "reconciliation_run",
        "consultant_resource_created",
        "consultant_resource_deactivated",
        "document_generation_submitted",
        "document_generation_failed",
        "team_member_created",
        "team_member_updated",
        "team_member_published",
        "team_member_unpublished",
        "team_member_archived",
        "team_member_restored",
        "team_member_deleted",
        "team_member_reordered",
        "team_member_image_uploaded",
      ],
      index: true,
    },

    portal: {
      type: String,
      enum: ["admin_portal", "vendor_portal", "consultant_portal", "professional_portal", "customer_portal", "system"],
      default: "system",
      index: true,
    },

    ipAddress: {
      type: String,
      default: null,
    },

    userAgent: {
      type: String,
      default: null,
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },

    targetEmail: {
      type: String,
      default: null,
    },

    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      default: null,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
