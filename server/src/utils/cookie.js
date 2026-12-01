import env from "../config/env.config.js";
import { AUTH_COOKIE } from "../modules/auth/auth.constants.js";

const getBaseCookieOptions = () => ({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: env.nodeEnv === "production" ? "strict" : "lax",
  domain: env.nodeEnv === "production" ? ".i-vantage.in" : undefined,
  path: "/",
});

export const SCOPED_COOKIES = {
  ADMIN_ACCESS: "iv_admin_token",
  ADMIN_REFRESH: "iv_admin_refresh",
  VENDOR_ACCESS: "iv_vendor_token",
  VENDOR_REFRESH: "iv_vendor_refresh",
  PRO_ACCESS: "iv_pro_token",
  PRO_REFRESH: "iv_pro_refresh",
  CONSULTANT_ACCESS: "iv_ivc_token",
  CONSULTANT_REFRESH: "iv_ivc_refresh",
  GLOBAL_ACCESS: "accessToken",
  GLOBAL_REFRESH: "refreshToken",
};

const setScopedSessionCookies = (res, token, kind, role = null, portal = null) => {
  const options = getBaseCookieOptions();
  const isSuperAdmin = portal === "admin" || role === "super_admin" || role === "superadmin";
  const isVendor = portal === "vendor" || role === "vendor";
  const isPro = portal === "professional" || role === "professional";
  const isConsultant = portal === "consultant" || role === "consultant";

  const targets = [
    [isConsultant, kind === "access" ? SCOPED_COOKIES.CONSULTANT_ACCESS : SCOPED_COOKIES.CONSULTANT_REFRESH],
    [isPro, kind === "access" ? SCOPED_COOKIES.PRO_ACCESS : SCOPED_COOKIES.PRO_REFRESH],
    [isVendor, kind === "access" ? SCOPED_COOKIES.VENDOR_ACCESS : SCOPED_COOKIES.VENDOR_REFRESH],
    [isSuperAdmin, kind === "access" ? SCOPED_COOKIES.ADMIN_ACCESS : SCOPED_COOKIES.ADMIN_REFRESH],
  ];

  // Omit maxAge/expires so browser treats portal cookies as strict session-only cookies
  let cookieSet = false;
  for (const [matches, cookieName] of targets) {
    if (matches) {
      res.cookie(cookieName, token, options);
      cookieSet = true;
    }
  }

  if (!cookieSet) {
    const fallbackName = kind === "access" ? AUTH_COOKIE.ACCESS_NAME : AUTH_COOKIE.REFRESH_NAME;
    res.cookie(fallbackName, token, options);
  }
};

export const setAuthCookie = (res, token, role = null, portal = null) => {
  setScopedSessionCookies(res, token, "access", role, portal);
};

export const setRefreshTokenCookie = (res, token, role = null, portal = null) => {
  setScopedSessionCookies(res, token, "refresh", role, portal);
};

export const setAuthCookies = (res, accessToken, refreshToken, role = null, portal = null) => {
  if (accessToken) setAuthCookie(res, accessToken, role, portal);
  if (refreshToken) setRefreshTokenCookie(res, refreshToken, role, portal);
};

const clearSingleCookie = (res, name) => {
  const options = getBaseCookieOptions();
  res.clearCookie(name, options);
  if (options.domain) {
    // Also clear host-only cookie variant to ensure cross-domain/local cleanup
    const { domain, ...hostOpts } = options;
    res.clearCookie(name, hostOpts);
  }
};

export const clearAuthCookies = (res, portal = "all") => {
  if (portal === "admin") {
    clearSingleCookie(res, SCOPED_COOKIES.ADMIN_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.ADMIN_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_REFRESH);
  } else if (portal === "vendor") {
    clearSingleCookie(res, SCOPED_COOKIES.VENDOR_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.VENDOR_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_REFRESH);
  } else if (portal === "professional") {
    clearSingleCookie(res, SCOPED_COOKIES.PRO_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.PRO_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_REFRESH);
  } else if (portal === "consultant") {
    clearSingleCookie(res, SCOPED_COOKIES.CONSULTANT_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.CONSULTANT_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_REFRESH);
  } else {
    // portal === "all" or general clear
    clearSingleCookie(res, SCOPED_COOKIES.ADMIN_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.ADMIN_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.VENDOR_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.VENDOR_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.PRO_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.PRO_REFRESH);
    clearSingleCookie(res, SCOPED_COOKIES.CONSULTANT_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.CONSULTANT_REFRESH);
    clearSingleCookie(res, AUTH_COOKIE.ACCESS_NAME);
    clearSingleCookie(res, AUTH_COOKIE.REFRESH_NAME);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_ACCESS);
    clearSingleCookie(res, SCOPED_COOKIES.GLOBAL_REFRESH);
  }
};

export const clearAuthCookie = clearAuthCookies;
