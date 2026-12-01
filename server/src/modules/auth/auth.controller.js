import * as authService from "./auth.service.js";
import * as consultantService from "../consultants/consultant.service.js";
import {
  loginSchema,
  signupSchema,
  registerSchema,
  createInviteSchema,
  acceptInvitationSchema,
  registerWithInvitationSchema,
  approveRequestSchema,
  updateRoleSchema,
  toggleStatusSchema,
} from "./auth.validation.js";
import { AUTH_MESSAGES, AUTH_COOKIE } from "./auth.constants.js";
import { setAuthCookies, clearAuthCookies, SCOPED_COOKIES } from "../../utils/cookie.js";
import { getInvitationRole } from "./invitation.policy.js";

import {
  checkAccountLockout,
  recordFailedLogin,
  resetFailedLogin,
} from "../../middlewares/rateLimit.middleware.js";

/**
 * POST /api/v1/auth/login
 */
export const login = async (req, res, next) => {
  const ipAddress = req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
  const userAgent = req.headers["user-agent"] || "Unknown";

  try {
    const validatedData = loginSchema.parse(req.body);

    // 1. Check account lockout / brute-force protection
    const lockout = checkAccountLockout(validatedData.email, ipAddress);
    if (lockout.locked) {
      return res.status(429).json({
        success: false,
        code: "ACCOUNT_LOCKED",
        message: lockout.message,
      });
    }

    const { user, token, accessToken, refreshToken } = await authService.login({
      ...validatedData,
      ipAddress,
      userAgent,
    });

    // 2. Successful authentication: Clear failed login attempts
    resetFailedLogin(validatedData.email, ipAddress);

    const portal =
      req.headers["x-portal"] ||
      (validatedData.requiredRole === "super_admin" || validatedData.requiredRole === "superadmin"
        ? "admin"
        : validatedData.requiredRole === "vendor"
        ? "vendor"
        : validatedData.requiredRole === "professional"
        ? "professional"
        : validatedData.requiredRole === "consultant"
        ? "consultant"
        : null) ||
      (user?.role === "super_admin" || user?.role === "superadmin" || user?.role === "admin"
        ? "admin"
        : user?.role === "vendor"
        ? "vendor"
        : user?.role === "professional"
        ? "professional"
        : user?.role === "consultant"
        ? "consultant"
        : "all");

    setAuthCookies(res, accessToken || token, refreshToken, user?.role, portal);

    res.status(200).json({
      success: true,
      message: AUTH_MESSAGES.LOGIN_SUCCESS,
      data: user,
    });
  } catch (error) {
    // Record failed attempt for rate limiting & account protection
    if (error?.statusCode === 401 || error?.code === "INVALID_PASSWORD" || error?.code === "INVALID_CREDENTIALS") {
      recordFailedLogin(req.body?.email, ipAddress);
    }
    next(error);
  }
};

/**
 * POST /api/v1/auth/signup
 */
export const signup = async (req, res, next) => {
  try {
    const validatedData = signupSchema.parse(req.body);
    const ipAddress = req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
    const userAgent = req.headers["user-agent"] || "Unknown";
    const result = await authService.signup({
      ...validatedData,
      ipAddress,
      userAgent,
    });

    const portal = req.headers["x-portal"] || (result.user?.role === "vendor" ? "vendor" : "admin");
    if (result.accessToken || result.token) {
      setAuthCookies(res, result.accessToken || result.token, result.refreshToken, result.user?.role, portal);
    }

    res.status(201).json({
      success: true,
      type: result.type,
      message: result.message,
      data: result.user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/register
 */
export const register = async (req, res, next) => {
  try {
    const validatedData = registerSchema.parse(req.body);
    const ipAddress = req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
    const userAgent = req.headers["user-agent"] || "Unknown";
    const { user, token, accessToken, refreshToken } = await authService.register({
      ...validatedData,
      ipAddress,
      userAgent,
    });

    const portal =
      req.headers["x-portal"] ||
      (user?.role === "professional"
        ? "professional"
        : user?.role === "vendor"
        ? "vendor"
        : "all");
    setAuthCookies(res, accessToken || token, refreshToken, user?.role, portal);

    res.status(201).json({
      success: true,
      message: "Account registered successfully.",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/auth/invitation/validate?token=...
 */
export const validateInvitation = async (req, res, next) => {
  try {
    const { token } = req.query;
    const data = await authService.validateInvitation(token, req.sessionUsers || []);

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.set("Referrer-Policy", "no-referrer");
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    const { inviteToken } = acceptInvitationSchema.parse(req.body);
    const result = await authService.acceptTeamInvitation({
      rawToken: inviteToken,
      acceptingUser: req.user,
      sessionUsers: req.sessionUsers || [],
    });
    clearAuthCookies(res, "all");
    setAuthCookies(res, result.accessToken, result.refreshToken, result.user.role, result.portal);
    res.status(200).json({
      success: true,
      message: "Invitation accepted successfully.",
      data: result.user,
      destination: getInvitationRole(result.user.role)?.destination || "/",
    });
  } catch (error) {
    next(error);
  }
};

export const registerWithInvitation = async (req, res, next) => {
  try {
    const validatedData = registerWithInvitationSchema.parse(req.body);
    const result = await authService.registerWithInvitation({
      rawToken: validatedData.inviteToken,
      registration: validatedData,
      sessionUsers: req.sessionUsers || [],
    });
    clearAuthCookies(res, "all");
    setAuthCookies(res, result.accessToken, result.refreshToken, result.user.role, result.portal);
    res.status(201).json({
      success: true,
      message: "Invitation accepted and account created.",
      data: result.user,
      destination: getInvitationRole(result.user.role)?.destination || "/",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/auth/me
 */
export const me = async (req, res) => {
  res.status(200).json({
    success: true,
    data: req.user,
  });
};

/**
 * POST /api/v1/auth/refresh-token or /api/v1/auth/refresh
 */
export const refreshTokenHandler = async (req, res, next) => {
  const portal =
    req.headers["x-portal"] ||
    req.query?.portal ||
    req.body?.portal ||
    (req.baseUrl?.includes("vendor") || req.originalUrl?.includes("/vendor")
      ? "vendor"
      : req.baseUrl?.includes("consultants") || req.originalUrl?.includes("/consultants")
      ? "consultant"
      : req.baseUrl?.includes("professionals") || req.originalUrl?.includes("/professionals")
      ? "professional"
      : req.baseUrl?.includes("admin") || req.originalUrl?.includes("/admin")
      ? "admin"
      : "all");

  try {
    let rawToken = null;
    let effectivePortal = portal;

    if (portal === "admin") {
      rawToken = req.cookies[SCOPED_COOKIES.ADMIN_REFRESH] || req.body?.refreshToken || req.headers["x-refresh-token"];
      // Fallback: Check if professional or vendor session is present on shared routes
      if (!rawToken && req.cookies[SCOPED_COOKIES.PRO_REFRESH]) {
        rawToken = req.cookies[SCOPED_COOKIES.PRO_REFRESH];
        effectivePortal = "professional";
      } else if (!rawToken && req.cookies[SCOPED_COOKIES.VENDOR_REFRESH]) {
        rawToken = req.cookies[SCOPED_COOKIES.VENDOR_REFRESH];
        effectivePortal = "vendor";
      }
    } else if (portal === "vendor") {
      rawToken = req.cookies[SCOPED_COOKIES.VENDOR_REFRESH] || req.body?.refreshToken || req.headers["x-refresh-token"];
      if (!rawToken && req.cookies[SCOPED_COOKIES.ADMIN_REFRESH]) {
        rawToken = req.cookies[SCOPED_COOKIES.ADMIN_REFRESH];
        effectivePortal = "admin";
      }
    } else if (portal === "professional") {
      rawToken = req.cookies[SCOPED_COOKIES.PRO_REFRESH] || req.body?.refreshToken || req.headers["x-refresh-token"];
      if (!rawToken && req.cookies[SCOPED_COOKIES.ADMIN_REFRESH]) {
        rawToken = req.cookies[SCOPED_COOKIES.ADMIN_REFRESH];
        effectivePortal = "admin";
      }
    } else if (portal === "consultant") {
      rawToken =
        req.cookies[SCOPED_COOKIES.CONSULTANT_REFRESH] ||
        req.body?.refreshToken ||
        req.headers["x-refresh-token"];
    } else {
      rawToken =
        req.cookies[AUTH_COOKIE.REFRESH_NAME] ||
        req.cookies[SCOPED_COOKIES.ADMIN_REFRESH] ||
        req.cookies[SCOPED_COOKIES.VENDOR_REFRESH] ||
        req.cookies[SCOPED_COOKIES.PRO_REFRESH] ||
        req.cookies[SCOPED_COOKIES.CONSULTANT_REFRESH] ||
        req.body?.refreshToken ||
        req.headers["x-refresh-token"];
    }

    if (!rawToken) {
      clearAuthCookies(res, effectivePortal);
      return res.status(401).json({
        success: false,
        message: "No active session refresh token found for this portal.",
      });
    }

    const { user, accessToken, refreshToken } = await authService.refreshToken(rawToken);

    setAuthCookies(res, accessToken, refreshToken, user?.role, effectivePortal);

    res.status(200).json({
      success: true,
      message: "Token refreshed successfully.",
      data: {
        user,
        accessToken,
      },
    });
  } catch (error) {
    clearAuthCookies(res, portal);
    next(error);
  }
};

/**
 * POST /api/v1/auth/logout
 */
export const logout = async (req, res) => {
  const portal =
    req.query?.portal ||
    req.headers["x-portal"] ||
    req.body?.portal ||
    (req.baseUrl?.includes("vendor") || req.originalUrl?.includes("/vendor")
      ? "vendor"
      : req.baseUrl?.includes("admin") || req.originalUrl?.includes("/admin")
      ? "admin"
      : req.baseUrl?.includes("consultants") || req.originalUrl?.includes("/consultants")
      ? "consultant"
      : req.baseUrl?.includes("professionals") || req.originalUrl?.includes("/professionals")
      ? "professional"
      : "all");
  clearAuthCookies(res, portal);

  res.status(200).json({
    success: true,
    message: AUTH_MESSAGES.LOGOUT_SUCCESS,
  });
};

/**
 * POST /api/v1/auth/consultant/login
 */
export const consultantLogin = async (req, res, next) => {
  req.body = { ...(req.body || {}), requiredRole: "consultant" };
  req.headers["x-portal"] = "consultant";
  return login(req, res, next);
};

/**
 * POST /api/v1/auth/consultant/set-password
 */
export const consultantSetPassword = async (req, res, next) => {
  try {
    const data = await consultantService.setConsultantPassword(req.body, req);
    res.status(200).json({
      success: true,
      message: "Password configured successfully. You can now sign in.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/consultant/logout
 */
export const consultantLogout = async (_req, res) => {
  clearAuthCookies(res, "consultant");
  res.status(200).json({
    success: true,
    message: AUTH_MESSAGES.LOGOUT_SUCCESS,
  });
};

/* -------------------------------------------------------------------------- */
/*                            Team Management APIs                            */
/* -------------------------------------------------------------------------- */

/**
 * POST /api/v1/auth/team/invite
 */
export const createInvitation = async (req, res, next) => {
  try {
    const validatedData = createInviteSchema.parse(req.body);
    const result = await authService.createInvitation({
      ...validatedData,
      adminId: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: `Invitation generated for ${result.invitation.email}`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvitationOptions = async (_req, res, next) => {
  try {
    const data = authService.getInvitationOptions();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/auth/team/invitations
 */
export const getInvitations = async (req, res, next) => {
  try {
    const data = await authService.getInvitations();

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/team/invitations/:id/revoke
 */
export const revokeInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await authService.revokeInvitation(id, req.user._id);

    res.status(200).json({
      success: true,
      message: "Invitation revoked successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const resendInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await authService.resendInvitation(id, req.user._id);
    res.status(200).json({
      success: true,
      message: `Invitation email queued for ${result.invitation.email}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/auth/team/requests
 */
export const getAccessRequests = async (req, res, next) => {
  try {
    const data = await authService.getAccessRequests();

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/team/requests/:id/approve
 */
export const approveAccessRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = approveRequestSchema.parse(req.body);
    const user = await authService.approveAccessRequest(id, role, req.user._id);

    res.status(200).json({
      success: true,
      message: `Access approved for ${user.fullName} (${user.email}) as ${role}.`,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/team/requests/:id/reject
 */
export const rejectAccessRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await authService.rejectAccessRequest(id, req.user._id);

    res.status(200).json({
      success: true,
      message: `Access request for ${user.fullName} (${user.email}) was rejected.`,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/auth/team/members
 */
export const getTeamMembers = async (req, res, next) => {
  try {
    const data = await authService.getTeamMembers();

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/auth/team/members/:id/role
 */
export const updateMemberRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = updateRoleSchema.parse(req.body);
    const user = await authService.updateMemberRole(id, role, req.user);

    res.status(200).json({
      success: true,
      message: `Role updated to ${role} successfully.`,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/auth/team/members/:id/status
 */
export const toggleMemberStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isActive } = toggleStatusSchema.parse(req.body);
    const user = await authService.toggleMemberStatus(id, isActive, req.user);

    res.status(200).json({
      success: true,
      message: `Member status updated to ${isActive ? "active" : "suspended"} successfully.`,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/auth/team/members/:id
 */
export const deleteTeamMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await authService.deleteTeamMember(id, req.user);

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.deletedUser,
    });
  } catch (error) {
    next(error);
  }
};
