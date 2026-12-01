import ApiError from "./ApiError.js";

/**
 * Extracts the authenticated consultant ObjectId strictly from req.user (never req.body/query/params).
 * Throws 403 if the caller is not an active consultant (or super_admin when explicitly allowed).
 *
 * @param {import("express").Request} req
 * @param {string} [fieldName="consultantId"] Target Mongoose field name (e.g. "consultantId", "effectiveConsultantId", "assignedConsultantId", "referredBy")
 * @param {Object} [extraFilter={}] Additional filter conditions
 * @returns {Object} Scoped MongoDB filter
 */
export function scopedToConsultant(req, fieldName = "consultantId", extraFilter = {}) {
  if (!req?.user?._id) {
    throw new ApiError(401, "Authentication required for consultant-scoped query.");
  }

  const normalizedRole = req.user.role === "superadmin" ? "super_admin" : req.user.role;
  if (normalizedRole !== "consultant" && normalizedRole !== "super_admin") {
    throw new ApiError(403, "Forbidden: Consultant scope required.");
  }

  // Strictly inject caller identity from verified req.user only
  return {
    ...extraFilter,
    [fieldName]: req.user._id,
  };
}
