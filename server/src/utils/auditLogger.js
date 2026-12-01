import AuditLog from "../modules/auth/audit-log.model.js";
import env from "../config/env.config.js";

/**
 * Centralized audit logger helper (F-09).
 * Supports Mongoose sessions for transactional atomicity and fails loudly in test environments.
 */
export async function recordAuditLog({
  action,
  portal = "system",
  performedBy = null,
  targetEmail = null,
  targetUser = null,
  metadata = {},
  req = null,
  session = null,
}) {
  const doc = {
    action,
    portal,
    performedBy: performedBy || req?.user?._id || null,
    targetEmail: targetEmail || null,
    targetUser: targetUser || null,
    ipAddress: req?.ip || req?.headers?.["x-forwarded-for"] || null,
    userAgent: req?.headers?.["user-agent"] || null,
    metadata,
  };

  try {
    if (session) {
      const [created] = await AuditLog.create([doc], { session });
      return created;
    }
    return await AuditLog.create(doc);
  } catch (err) {
    console.error(`[AuditLog ERROR] Failed recording action "${action}":`, err.message);
    if (env.nodeEnv === "test" || process.env.NODE_ENV === "test") {
      throw err;
    }
    return null;
  }
}
