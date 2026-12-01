import crypto from "crypto";

/* -------------------------------------------------------------------------- */
/*             i-VANTAGE Consultants (i-VC): Domain Constants                 */
/* -------------------------------------------------------------------------- */

export const PROFILE_STATUS = {
  DRAFT: "DRAFT",
  PENDING_REVIEW: "PENDING_REVIEW",
  PUBLISHED: "PUBLISHED",
  REJECTED: "REJECTED",
  SUSPENDED: "SUSPENDED",
  ARCHIVED: "ARCHIVED",
};

export const ACCOUNT_STATUS = {
  PENDING: "pending",
  ACTIVE: "active",
  SUSPENDED: "suspended",
  OFFBOARDED: "offboarded",
};

export const APPLICATION_STATUS = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  NEEDS_INFO: "needs_info",
  APPROVED: "approved",
  REJECTED: "rejected",
  WITHDRAWN: "withdrawn",
};

export const WORK_PREFERENCES = ["full_time", "part_time", "flexible"];

export const RESERVED_SLUGS = new Set([
  "login",
  "register",
  "set-password",
  "dashboard",
  "terms",
  "privacy",
  "join",
  "admin",
  "api",
  "me",
  "applications",
]);

export const CONSENT_VERSION = "v2.0-2026";

export function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function normalizePhoneIN(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidPhoneIN(raw) {
  const norm = normalizePhoneIN(raw);
  return /^[6-9]\d{9}$/.test(norm);
}

export function sha256Hex(raw) {
  return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

export function generateRawToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}
