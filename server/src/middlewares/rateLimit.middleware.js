import mongoose from "mongoose";
import RateLimit from "../models/rateLimit.model.js";

/**
 * In-memory fallback used only when MongoDB is not connected (e.g. cold startup).
 */
class MemoryStore {
  constructor(windowMs = 15 * 60 * 1000) {
    this.windowMs = windowMs;
    this.hits = new Map();

    setInterval(() => {
      const now = Date.now();
      for (const [key, record] of this.hits.entries()) {
        if (now - record.startTime > this.windowMs) {
          this.hits.delete(key);
        }
      }
    }, 5 * 60 * 1000).unref();
  }

  increment(key) {
    const now = Date.now();
    let record = this.hits.get(key);

    if (!record || now - record.startTime > this.windowMs) {
      record = { count: 1, startTime: now, lockUntil: 0 };
      this.hits.set(key, record);
      return record;
    }

    record.count += 1;
    return record;
  }

  get(key) {
    const now = Date.now();
    const record = this.hits.get(key);
    if (!record) return null;
    if (now - record.startTime > this.windowMs && (!record.lockUntil || now > record.lockUntil)) {
      this.hits.delete(key);
      return null;
    }
    return record;
  }

  lock(key, durationMs) {
    const now = Date.now();
    const record = this.hits.get(key) || { count: 0, startTime: now };
    record.lockUntil = now + durationMs;
    this.hits.set(key, record);
  }

  reset(key) {
    this.hits.delete(key);
  }
}

const fallbackStore = new MemoryStore(15 * 60 * 1000);
const failedLoginStore = new MemoryStore(15 * 60 * 1000);
let warnedAboutRateLimitFallback = false;

/**
 * Extract client IP using Express trust proxy configuration (F-06).
 * Never manually trusts arbitrary raw X-Forwarded-For left-most spoofing.
 */
export const getClientIp = (req) => {
  return req.ip || req.socket?.remoteAddress || "127.0.0.1";
};

/**
 * Atomic increment backed by MongoDB TTL collection (or fallback in-memory store).
 */
export const incrementRateCounter = async (key, windowMs) => {
  const now = new Date();
  if (mongoose.connection.readyState === 1) {
    try {
      const expiresAt = new Date(now.getTime() + windowMs);
      const isExpired = {
        $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, now],
      };
      // Reset expired windows and increment live windows in one atomic database operation.
      const doc = await RateLimit.findOneAndUpdate(
        { key },
        [{
          $set: {
            count: {
              $cond: [isExpired, 1, { $add: [{ $ifNull: ["$count", 0] }, 1] }],
            },
            expiresAt: { $cond: [isExpired, expiresAt, "$expiresAt"] },
            lockUntil: { $cond: [isExpired, null, { $ifNull: ["$lockUntil", null] }] },
          },
        }],
        { upsert: true, returnDocument: "after", updatePipeline: true }
      ).lean();
      return { count: doc.count, lockUntil: doc.lockUntil ? doc.lockUntil.getTime() : 0 };
    } catch (error) {
      if (!warnedAboutRateLimitFallback) {
        warnedAboutRateLimitFallback = true;
        console.error("[RateLimit] Mongo counter update failed; using process-local fallback.", error.message);
      }
      // Fall back gracefully on transient DB contention
    }
  }

  const mem = fallbackStore.increment(key);
  return { count: mem.count, lockUntil: mem.lockUntil || 0 };
};

/**
 * General API Rate Limiter (default 300 req / minute per IP)
 */
export const apiRateLimiter = (maxRequests = 300, windowMs = 60 * 1000) => {
  return async (req, res, next) => {
    if (req.method === "OPTIONS" || req.path === "/health" || req.path === "/") {
      return next();
    }

    const ip = getClientIp(req);
    const record = await incrementRateCounter(`api:${ip}`, windowMs);

    res.setHeader("X-RateLimit-Limit", maxRequests);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, maxRequests - record.count));

    if (record.count > maxRequests) {
      res.setHeader("Retry-After", Math.ceil(windowMs / 1000));
      return res.status(429).json({
        success: false,
        code: "RATE_LIMIT_EXCEEDED",
        message: "High request volume detected from this network. Please slow down and try again shortly.",
      });
    }

    return next();
  };
};

/**
 * Authentication & Public Form Rate Limiter (Mongo TTL backed, IP + optional phone/email key)
 */
export const authRateLimiter = (maxAttempts = 25, windowMs = 15 * 60 * 1000, scope = "auth") => {
  return async (req, res, next) => {
    if (req.method === "OPTIONS") return next();

    const ip = getClientIp(req);
    const ipRecord = await incrementRateCounter(`${scope}:ip:${ip}`, windowMs);

    if (ipRecord.count > maxAttempts) {
      const waitMinutes = Math.max(1, Math.ceil(windowMs / 60000));
      res.setHeader("Retry-After", Math.ceil(windowMs / 1000));
      return res.status(429).json({
        success: false,
        code: "AUTH_RATE_LIMIT",
        message: `Too many requests from your network. Please wait ${waitMinutes} minute(s) before trying again.`,
      });
    }

    const rawPhone = req.body?.phone || req.body?.mobile;
    if (rawPhone) {
      const phoneNorm = String(rawPhone).replace(/\D/g, "").slice(-10);
      if (phoneNorm.length >= 10) {
        const phoneRecord = await incrementRateCounter(`${scope}:phone:${phoneNorm}`, windowMs);
        if (phoneRecord.count > Math.min(maxAttempts, 10)) {
          res.setHeader("Retry-After", Math.ceil(windowMs / 1000));
          return res.status(429).json({
            success: false,
            code: "PHONE_RATE_LIMIT",
            message: "Too many submissions for this phone number. Please try again later.",
          });
        }
      }
    }

    return next();
  };
};

export const checkAccountLockout = (email, ip) => {
  const now = Date.now();
  const normalizedEmail = (email || "").toLowerCase().trim();

  if (normalizedEmail) {
    const emailRecord = failedLoginStore.get(`email:${normalizedEmail}`);
    if (emailRecord && emailRecord.lockUntil && now < emailRecord.lockUntil) {
      const remainingMinutes = Math.max(1, Math.ceil((emailRecord.lockUntil - now) / 60000));
      return {
        locked: true,
        remainingMinutes,
        message: `This account is temporarily locked for security due to multiple failed sign-in attempts. Please try again in ${remainingMinutes} minute(s) or reset your credentials.`,
      };
    }
  }

  if (ip) {
    const ipRecord = failedLoginStore.get(`ip:${ip}`);
    if (ipRecord && ipRecord.lockUntil && now < ipRecord.lockUntil) {
      const remainingMinutes = Math.max(1, Math.ceil((ipRecord.lockUntil - now) / 60000));
      return {
        locked: true,
        remainingMinutes,
        message: `Too many failed attempts from your location. Sign-in is temporarily suspended for ${remainingMinutes} minute(s).`,
      };
    }
  }

  return { locked: false };
};

export const recordFailedLogin = (email, ip) => {
  const LOCKOUT_THRESHOLD = 5;
  const LOCKOUT_DURATION = 15 * 60 * 1000;
  const normalizedEmail = (email || "").toLowerCase().trim();

  if (normalizedEmail) {
    const key = `email:${normalizedEmail}`;
    const record = failedLoginStore.increment(key);
    if (record.count >= LOCKOUT_THRESHOLD) {
      failedLoginStore.lock(key, LOCKOUT_DURATION);
    }
  }

  if (ip) {
    const key = `ip:${ip}`;
    const record = failedLoginStore.increment(key);
    if (record.count >= LOCKOUT_THRESHOLD * 2) {
      failedLoginStore.lock(key, LOCKOUT_DURATION);
    }
  }
};

export const resetFailedLogin = (email, ip) => {
  const normalizedEmail = (email || "").toLowerCase().trim();
  if (normalizedEmail) {
    failedLoginStore.reset(`email:${normalizedEmail}`);
  }
  if (ip) {
    failedLoginStore.reset(`ip:${ip}`);
  }
};
