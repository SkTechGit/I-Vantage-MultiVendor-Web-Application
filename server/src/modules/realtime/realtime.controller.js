import crypto from "crypto";
import { realtimeHub } from "./realtime.hub.js";
import { AUTH_COOKIE } from "../auth/auth.constants.js";
import { SCOPED_COOKIES } from "../../utils/cookie.js";
import { verifyAccessToken } from "../../utils/jwt.js";
import env from "../../config/env.config.js";

const ROLE_CHANNEL_ALLOWLIST = {
  super_admin: new Set([
    "listings",
    "public_blogs",
    "leads",
    "team",
    "users",
    "notifications",
    "dashboard",
    "analytics",
    "blogs",
    "consultants",
    "properties",
    "partners",
  ]),
  consultant: new Set([
    "listings",
    "public_blogs",
    "leads",
    "notifications",
    "properties",
    "partners",
    "consultants",
  ]),
  vendor: new Set(["listings", "public_blogs", "notifications"]),
  professional: new Set(["public_blogs", "notifications", "professionals"]),
  user: new Set(["listings", "public_blogs", "notifications"]),
};

const PUBLIC_SAFE_CHANNELS = new Set(["listings", "public_blogs"]);

const ALLOWED_INTERNAL_BROADCAST_TYPES = new Set([
  "CACHE_INVALIDATE",
  "LISTING_STATUS_CHANGED",
  "NEW_LEAD",
  "NEW_NOTIFICATION",
  "METRIC_UPDATE",
  "CONSULTANT_UPDATED",
]);

/**
 * Extracts verified user info strictly from portal-scoped JWT cookies or Authorization Bearer header.
 */
export const extractUserInfo = (req) => {
  const portal =
    req.headers?.["x-portal"] ||
    req.query?.portal ||
    (req.query?.channels?.includes("team") ? "admin" : null);

  let token;
  if (portal === "admin") {
    token = req.cookies?.[SCOPED_COOKIES.ADMIN_ACCESS];
  } else if (portal === "consultant") {
    token = req.cookies?.[SCOPED_COOKIES.CONSULTANT_ACCESS];
  } else if (portal === "vendor") {
    token = req.cookies?.[SCOPED_COOKIES.VENDOR_ACCESS];
  } else if (portal === "professional") {
    token = req.cookies?.[SCOPED_COOKIES.PRO_ACCESS];
  } else {
    token =
      req.cookies?.[AUTH_COOKIE.ACCESS_NAME] ||
      req.cookies?.[SCOPED_COOKIES.ADMIN_ACCESS] ||
      req.cookies?.[SCOPED_COOKIES.CONSULTANT_ACCESS] ||
      req.cookies?.[SCOPED_COOKIES.VENDOR_ACCESS] ||
      req.cookies?.[SCOPED_COOKIES.PRO_ACCESS] ||
      req.cookies?.[AUTH_COOKIE.NAME];
  }

  if (!token && req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (token) {
    try {
      const payload = verifyAccessToken(token);
      return {
        userId: payload.id || payload._id,
        userEmail: payload.email,
        role: payload.role === "superadmin" ? "super_admin" : payload.role,
      };
    } catch {
      return null;
    }
  }

  return null;
};

/**
 * Resolves allowed channels for caller or rejects with 401/403 (F-03).
 */
function resolveAuthorizedChannels(channelsParam, userInfo) {
  const requested = channelsParam
    ? String(channelsParam)
        .split(",")
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean)
    : [];

  if (!userInfo) {
    // Unauthenticated callers may only request explicit public-safe cache hints ("listings").
    if (requested.length === 0 || requested.includes("*")) {
      return { errorStatus: 401, message: "Authentication required for real-time stream." };
    }
    const disallowed = requested.filter((ch) => !PUBLIC_SAFE_CHANNELS.has(ch));
    if (disallowed.length > 0) {
      return {
        errorStatus: 401,
        message: "Authentication required to subscribe to private channels.",
      };
    }
    return { channels: requested };
  }

  const allowedSet = ROLE_CHANNEL_ALLOWLIST[userInfo.role] || ROLE_CHANNEL_ALLOWLIST.user;
  if (requested.length === 0 || requested.includes("*")) {
    return { channels: Array.from(allowedSet) };
  }

  const permitted = requested.filter((ch) => allowedSet.has(ch));
  return { channels: permitted };
}

/**
 * GET /api/v1/realtime/stream
 */
export const streamEvents = (req, res) => {
  const userInfo = extractUserInfo(req);
  const authResult = resolveAuthorizedChannels(req.query.channels, userInfo);

  if (authResult.errorStatus) {
    return res.status(authResult.errorStatus).json({
      success: false,
      message: authResult.message,
    });
  }

  const origin = req.headers.origin;
  const headers = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  res.writeHead(200, headers);
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const channelsSet = new Set(authResult.channels);
  const clientId = `client_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const clientInfo = {
    id: clientId,
    userId: userInfo?.userId || null,
    userEmail: userInfo?.userEmail || null,
    role: userInfo?.role || "guest",
    channels: channelsSet,
    res,
  };

  realtimeHub.addClient(clientInfo);

  const cleanup = () => {
    realtimeHub.removeClient(clientId);
  };

  req.on("close", cleanup);
  res.on("close", cleanup);
  req.on("error", cleanup);
};

/**
 * GET /api/v1/realtime/status
 */
export const getRealtimeStatus = (req, res) => {
  res.json({
    success: true,
    activeConnections: realtimeHub.getClientCount(),
    timestamp: Date.now(),
  });
};

/**
 * GET /api/v1/realtime/poll
 */
export const pollEvents = (req, res) => {
  const since = Number(req.query.since) || 0;
  const userInfo = extractUserInfo(req);
  const authResult = resolveAuthorizedChannels(req.query.channels, userInfo);

  if (authResult.errorStatus) {
    return res.status(authResult.errorStatus).json({
      success: false,
      message: authResult.message,
    });
  }

  const events = realtimeHub.getEventsSince(since, authResult.channels, userInfo);

  return res.status(200).json({
    success: true,
    events,
    timestamp: Date.now(),
    serverTime: new Date().toISOString(),
  });
};

/**
 * POST /api/v1/realtime/broadcast (F-01)
 * Protected by internal service key + strict event allow-list.
 */
export const broadcastEvent = (req, res) => {
  const configuredKey = env.internalServiceKey || process.env.INTERNAL_SERVICE_KEY;
  const providedKey = req.headers["x-internal-service-key"];

  if (!configuredKey || !providedKey || providedKey !== configuredKey) {
    return res.status(403).json({
      success: false,
      message: "Forbidden: valid internal service key required.",
    });
  }

  const { channel, type, payload } = req.body || {};
  if (!type || !ALLOWED_INTERNAL_BROADCAST_TYPES.has(type)) {
    return res.status(400).json({
      success: false,
      message: "Invalid or unsupported event type.",
    });
  }

  if (channel === "listings" || type === "CACHE_INVALIDATE") {
    realtimeHub.broadcast("listings", type, payload || {});
  } else {
    realtimeHub.broadcastToRoles(["super_admin"], channel || "dashboard", type, payload || {});
  }

  return res.status(200).json({
    success: true,
    message: "Event broadcasted successfully.",
    dispatchedTo: realtimeHub.getClientCount(),
  });
};
