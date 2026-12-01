import env from "../config/env.config.js";

export function requireIvcEnabled(_req, res, next) {
  if (env.ivc.enabled) return next();
  return res.status(503).json({
    success: false,
    code: "IVC_DISABLED",
    message: "The i-VANTAGE Consultant Network is temporarily unavailable.",
  });
}
