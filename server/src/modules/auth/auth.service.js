import crypto from "crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import Auth from "./auth.model.js";
import User from "../users/user.model.js";
import AdminInvitation from "./admin-invitation.model.js";
import AuditLog from "./audit-log.model.js";
import { AUTH_MESSAGES } from "./auth.constants.js";
import { realtimeHub } from "../realtime/realtime.hub.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt.js";
import ApiError from "../../utils/ApiError.js";
import {
  sendRoleChangeNotification,
  sendProfessionalRegistrationNotifications,
  sendInternalFormNotification,
  sendTeamInvitationEmail,
} from "../../utils/email.js";
import { INVITATION_ROLE_OPTIONS, getInvitationRole } from "./invitation.policy.js";
import { createNotification } from "../notifications/notification.service.js";
import ProfessionalProfile from "../professionals/professionals.model.js";
import ProfessionalCategory from "../professionals/professionals.category.model.js";
import { generateUniqueSlug } from "../professionals/professionals.service.js";
import {
  PROFILE_STATUS,
  VERIFICATION_STATUS,
  DEFAULT_PROCESS_STEPS,
} from "../professionals/professionals.constants.js";
import { dispatchLeadToCRMSafely } from "../../services/crmLeadService.js";

/* -------------------------------------------------------------------------- */
/*                                    Login                                   */
/* -------------------------------------------------------------------------- */

export const login = async ({
  email,
  password,
  requiredRole,
  ipAddress = "127.0.0.1",
  userAgent = "Unknown",
}) => {
  if (typeof email !== "string" || typeof password !== "string") {
    throw new ApiError(400, "Invalid credentials payload format.", "INVALID_PAYLOAD");
  }

  const normalizedEmail = email.toLowerCase().trim();

  // 1. Try finding in Auth collection (SuperAdmin / Team members)
  let authUser = await Auth.findOne({ email: normalizedEmail }).select("+password");

  // 2. Try finding in User collection (Marketplace Vendors / Users)
  let mUser = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

  if (!authUser && !mUser) {
    // Perform dummy bcrypt comparison to neutralize timing attack email enumeration
    await bcrypt.compare(
      password,
      "$2a$10$e8Z4wT5Z5M4O3bK0mE9tOe8gB0rWv/0s6O3lX.F5B4M6kL7P8R0yC"
    ).catch(() => {});
    throw new ApiError(401, "Invalid email address or password.", "INVALID_CREDENTIALS");
  }

  // 3. Determine authoritative role state across Auth and Marketplace collections
  const isSuperAdmin = Boolean(
    (authUser && (authUser.role === "super_admin" || authUser.role === "superadmin")) ||
    (mUser && (mUser.role === "superadmin" || mUser.role === "super_admin"))
  );

  const isVendor =
    !isSuperAdmin &&
    Boolean(
      (authUser && authUser.role === "vendor") ||
      (mUser && mUser.role === "vendor")
    );

  const isProfessional =
    Boolean(
      (authUser && authUser.role === "professional") ||
      (mUser && mUser.role === "professional")
    );

  const isConsultant =
    Boolean(
      (authUser && authUser.role === "consultant") ||
      (mUser && mUser.role === "consultant")
    );

  const isUser = !isSuperAdmin && !isVendor && !isProfessional && !isConsultant;

  // 4. Strict Persona Isolation & Portal Validation (Product-Based RBAC Standard)
  // Each portal has an explicit security contract:
  // - Vendor Portal (requiredRole === "vendor") strictly permits 'vendor' role only.
  // - SuperAdmin Console (requiredRole === "superadmin") strictly permits 'super_admin' only.
  // - Consultant Console (requiredRole === "consultant") strictly permits 'consultant' or 'super_admin'.

  if (requiredRole === "vendor" && !isVendor) {
    if (isSuperAdmin) {
      throw new ApiError(
        403,
        "Access Denied: This portal is exclusively for Coworking Vendor Partners. Your account has Super Administrator privileges. Please sign in via the Enterprise Admin Portal.",
        "ROLE_MISMATCH",
        {
          currentRole: "super_admin",
          requiredRole: "vendor",
          correctPortalUrl: "/admin/login",
          signupUrl: "/vendor/signup",
          error: "Access Denied: This portal is exclusively for Coworking Vendor Partners. Your account has Super Administrator privileges. Please sign in via the Enterprise Admin Portal.",
        }
      );
    }

    throw new ApiError(
      403,
      "This portal is restricted to authorized Vendor Partners. Please register as a vendor partner.",
      "ROLE_MISMATCH",
      {
        currentRole: isConsultant ? "consultant" : "user",
        requiredRole: "vendor",
        correctPortalUrl: isConsultant ? "/consultants/login" : "/login",
        signupUrl: "/vendor/signup",
        error: "This portal is restricted to authorized Vendor Partners. Please register as a vendor partner.",
      }
    );
  }

  if ((requiredRole === "super_admin" || requiredRole === "superadmin") && !isSuperAdmin) {
    if (isVendor) {
      throw new ApiError(
        403,
        "Access restricted to Super Administrators. Your account is registered as a Vendor Partner. Please log in through the Vendor Partner Portal.",
        "ROLE_MISMATCH",
        {
          currentRole: "vendor",
          requiredRole: "super_admin",
          correctPortalUrl: "/vendor/login",
          signupUrl: "/vendor/signup",
          error: "Access restricted to Super Administrators. Your account is registered as a Vendor Partner. Please log in through the Vendor Partner Portal.",
        }
      );
    }

    throw new ApiError(
      403,
      "Super Administrator privileges required. Access denied.",
      "ROLE_MISMATCH",
      {
        currentRole: isConsultant ? "consultant" : "user",
        requiredRole: "super_admin",
        correctPortalUrl: isConsultant ? "/consultants/login" : "/login",
        error: "Super Administrator privileges required. Access denied.",
      }
    );
  }

  if (requiredRole === "professional" && !isProfessional && !isSuperAdmin) {
    throw new ApiError(
      403,
      "Access Denied: This portal is exclusively for Verified Professional Partners. Please register as a verified professional.",
      "ROLE_MISMATCH",
      {
        currentRole: isVendor ? "vendor" : isConsultant ? "consultant" : "user",
        requiredRole: "professional",
        correctPortalUrl: isVendor
          ? "/vendor/login"
          : isConsultant
          ? "/consultants/login"
          : "/admin/login",
        signupUrl: "/professional/signup",
        error: "Access Denied: This portal is exclusively for Verified Professional Partners.",
      }
    );
  }

  if (requiredRole === "consultant" && !isConsultant && !isSuperAdmin) {
    throw new ApiError(
      403,
      "Access Denied: This console is exclusively for i-VANTAGE Consultants (i-VC).",
      "ROLE_MISMATCH",
      {
        currentRole: isVendor ? "vendor" : isProfessional ? "professional" : "user",
        requiredRole: "consultant",
        correctPortalUrl: isVendor
          ? "/vendor/login"
          : isProfessional
          ? "/professional/login"
          : "/login",
        signupUrl: "/consultants/register",
        error: "Access Denied: This console is exclusively for i-VANTAGE Consultants (i-VC).",
      }
    );
  }

  // Process Auth record if present (or preferred for admin logins)
  if (authUser && (requiredRole !== "vendor" || !mUser)) {
    if (authUser.status === "pending") {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_PENDING);
    }
    if (authUser.status === "rejected") {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_REJECTED);
    }
    if (authUser.status === "suspended" || !authUser.isActive) {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_DISABLED);
    }

    let isMatch = await authUser.comparePassword(password);
    if (!isMatch && mUser?.passwordHash) {
      // Self-healing fallback: If promoted from vendor/marketplace user
      const matchesMarketplaceHash = await bcrypt.compare(password, mUser.passwordHash);
      if (matchesMarketplaceHash) {
        isMatch = true;
        authUser.password = password; // Will be safely hashed by pre-save
        await authUser.save();
      }
    }
    if (!isMatch) {
      throw new ApiError(401, "Invalid password. Please check your credentials.", "INVALID_PASSWORD");
    }

    const now = new Date();
    authUser.lastLogin = now;
    await authUser.save();

    // Dual-collection synchronization with User collection
    let userCounterpart = await User.findOne({ email: authUser.email.toLowerCase().trim() });
    if (userCounterpart) {
      userCounterpart.lastLogin = now;
      userCounterpart.lastLoginIp = ipAddress;
      userCounterpart.loginCount = (userCounterpart.loginCount || 0) + 1;
      await userCounterpart.save().catch(() => {});
    }

    await AuditLog.create({
      action: "admin_login",
      portal: "admin_portal",
      targetEmail: authUser.email,
      targetUser: authUser._id,
      ipAddress,
      userAgent,
      metadata: { role: authUser.role },
    }).catch((err) => console.error("Audit log error:", err));

    const adminLoginPayload = {
      userId: authUser._id.toString(),
      email: authUser.email,
      name: authUser.fullName,
      role: authUser.role,
      portal: "admin_portal",
      lastLogin: now,
      lastLoginIp: ipAddress,
      loginCount: userCounterpart?.loginCount || 1,
      timestamp: Date.now(),
    };

    realtimeHub.broadcast("users", "USER_LOGIN", adminLoginPayload);
    realtimeHub.broadcast("team", "USER_LOGIN", adminLoginPayload);
    realtimeHub.broadcast("users", "USER_DIRECTORY_UPDATED", adminLoginPayload);
    realtimeHub.broadcast("team", "USER_DIRECTORY_UPDATED", adminLoginPayload);

    const accessToken = generateAccessToken({
      id: authUser._id,
      email: authUser.email,
      role: authUser.role,
      tokenVersion: authUser.tokenVersion || 0,
    });

    const refreshToken = generateRefreshToken({
      id: authUser._id,
      tokenVersion: authUser.tokenVersion || 0,
    });

    authUser.password = undefined;

    return {
      user: {
        _id: authUser._id,
        id: authUser._id.toString(),
        name: authUser.fullName,
        fullName: authUser.fullName,
        email: authUser.email,
        role: authUser.role,
        status: authUser.status,
      },
      token: accessToken,
      accessToken,
      refreshToken,
    };
  }

  // Otherwise process MarketplaceUser record
  if (mUser) {
    if (mUser.status === "pending") {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_PENDING);
    }
    if (mUser.status === "rejected") {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_REJECTED);
    }
    if (mUser.status === "suspended" || mUser.isActive === false) {
      throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_DISABLED);
    }

    let isMatch = await bcrypt.compare(password, mUser.passwordHash || "");
    if (!isMatch && authUser) {
      const authMatch = await authUser.comparePassword(password);
      if (authMatch) {
        isMatch = true;
        mUser.passwordHash = await bcrypt.hash(password, 10);
        await mUser.save();
      }
    }
    if (!isMatch) {
      throw new ApiError(401, "Invalid password. Please check your credentials.", "INVALID_PASSWORD");
    }

    const now = new Date();
    mUser.lastLogin = now;
    mUser.loginCount = (mUser.loginCount || 0) + 1;
    mUser.lastLoginIp = ipAddress;
    await mUser.save();

    // Dual-collection synchronization with Auth collection
    const authCounterpart = await Auth.findOne({ email: mUser.email.toLowerCase().trim() });
    if (authCounterpart) {
      authCounterpart.lastLogin = now;
      await authCounterpart.save().catch(() => {});
    }

    const effectiveRole = mUser.role === "superadmin" ? "super_admin" : mUser.role;
    const isConsultantUser = effectiveRole === "consultant";
    const portalName = isConsultantUser ? "consultant_portal" : "vendor_portal";

    await AuditLog.create({
      action: isConsultantUser ? "consultant_login" : "vendor_login",
      portal: portalName,
      targetEmail: mUser.email,
      targetUser: mUser._id,
      ipAddress,
      userAgent,
      metadata: {
        role: effectiveRole,
        businessName: mUser.businessName,
        phone: mUser.phone,
      },
    }).catch((err) => console.error("Audit log error:", err));

    const userLoginPayload = {
      userId: mUser._id.toString(),
      email: mUser.email,
      name: mUser.name,
      role: effectiveRole,
      portal: portalName,
      lastLogin: now,
      lastLoginIp: ipAddress,
      loginCount: mUser.loginCount,
      timestamp: Date.now(),
    };

    realtimeHub.broadcastToRoles(["super_admin"], "users", "USER_LOGIN", userLoginPayload);
    realtimeHub.broadcastToRoles(["super_admin"], "team", "USER_LOGIN", userLoginPayload);
    realtimeHub.broadcastToRoles(["super_admin"], "users", "USER_DIRECTORY_UPDATED", userLoginPayload);
    realtimeHub.broadcastToRoles(["super_admin"], "team", "USER_DIRECTORY_UPDATED", userLoginPayload);

    // Live SuperAdmin Notification for Vendors
    if (!isConsultantUser) {
      createNotification({
        title: `Vendor Signed In: ${mUser.businessName || mUser.name}`,
        message: `${mUser.businessName || mUser.name} (${mUser.email}) signed into the Partner Portal from ${ipAddress || "127.0.0.1"}.`,
        category: "vendor",
        priority: "normal",
        actionUrl: "/admin/team",
        metadata: {
          vendorId: mUser._id.toString(),
          email: mUser.email,
          ipAddress,
        },
      }).catch(() => {});
    }

    const accessToken = generateAccessToken({
      id: mUser._id,
      email: mUser.email,
      role: effectiveRole,
      tokenVersion: mUser.tokenVersion || 0,
    });

    const refreshToken = generateRefreshToken({
      id: mUser._id,
      tokenVersion: mUser.tokenVersion || 0,
    });

    return {
      user: {
        _id: mUser._id,
        id: mUser._id.toString(),
        name: mUser.name,
        fullName: mUser.name,
        email: mUser.email,
        phone: mUser.phone,
        businessName: mUser.businessName,
        role: mUser.role,
        status: mUser.status,
      },
      token: accessToken,
      accessToken,
      refreshToken,
    };
  }

  throw new ApiError(401, AUTH_MESSAGES.INVALID_CREDENTIALS);
};

/* -------------------------------------------------------------------------- */
/*                            Marketplace Register                            */
/* -------------------------------------------------------------------------- */

export const register = async ({
  name,
  email,
  password,
  phone,
  businessName,
  headline,
  categoryId,
  city = "Gurugram",
  qualification,
  role = "vendor",
  channel,
  sourceForm,
  metadata,
  ipAddress = "127.0.0.1",
  userAgent = "Unknown",
}) => {
  if (!name || !email || !password) {
    throw new ApiError(400, "Name, email, and password are required.");
  }

  const normalizedEmail = email.toLowerCase().trim();
  const cleanPhone = phone ? String(phone).replace(/[\s\-\(\)]/g, "") : "";
  const normalizedPhone = cleanPhone.startsWith("+91")
    ? cleanPhone.slice(3)
    : cleanPhone.startsWith("91") && cleanPhone.length === 12
    ? cleanPhone.slice(2)
    : cleanPhone.startsWith("0") && cleanPhone.length === 11
    ? cleanPhone.slice(1)
    : cleanPhone;

  // Check collision in Auth and User
  const [existingAuth, existingUser] = await Promise.all([
    Auth.findOne({ email: normalizedEmail }),
    User.findOne({ email: normalizedEmail }),
  ]);

  if (existingAuth) {
    throw new ApiError(
      400,
      "This email is already registered as an Administrator or Professional Partner. Please log in."
    );
  }

  if (existingUser) {
    throw new ApiError(
      400,
      "An account with this email already exists. Please sign in."
    );
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  const effectiveRole =
    role === "super_admin" || role === "superadmin"
      ? "vendor"
      : role === "professional"
      ? "professional"
      : role;

  const newUser = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: normalizedPhone || phone?.trim(),
    businessName: businessName?.trim(),
    role: effectiveRole,
    status: "active",
    lastLogin: new Date(),
    lastLoginIp: ipAddress,
    loginCount: 1,
    registeredVia: effectiveRole === "professional" ? "professional_portal" : "vendor_portal",
  });

  let authUser = null;
  let createdProfile = null;

  if (effectiveRole === "professional") {
    // Create counterpart in Auth collection for professional portal authentication
    authUser = await Auth.create({
      fullName: name.trim(),
      email: normalizedEmail,
      phone: normalizedPhone || phone?.trim() || null,
      password: passwordHash,
      role: "professional",
      status: "active",
      isActive: true,
      approvedAt: new Date(),
    });

    // Resolve category
    let category = null;
    if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
      category = await ProfessionalCategory.findById(categoryId);
    }
    if (!category && categoryId) {
      category = await ProfessionalCategory.findOne({
        $or: [{ slug: categoryId }, { name: new RegExp(`^${categoryId}$`, "i") }],
      });
    }
    if (!category) {
      category = await ProfessionalCategory.findOne({ isActive: true }).sort({ sortOrder: 1 });
    }

    const categoryLabel = category?.label || category?.name || "Verified Professional";
    const proSlug = await generateUniqueSlug(name.trim(), categoryLabel);

    createdProfile = await ProfessionalProfile.create({
      userId: authUser._id,
      categoryId: category?._id,
      slug: proSlug,
      fullName: name.trim(),
      headline: headline?.trim() || `${categoryLabel} & Business Advisor`,
      summary: `Advising startups, businesses, and leadership teams across ${city || "Gurugram"}.`,
      city: city?.trim() || "Gurugram",
      qualification: qualification?.trim() || "",
      contactEmail: normalizedEmail,
      contactPhone: normalizedPhone || phone?.trim() || null,
      status: PROFILE_STATUS.PUBLISHED,
      verificationStatus: VERIFICATION_STATUS.VERIFIED,
      verifiedAt: new Date(),
      processSteps: DEFAULT_PROCESS_STEPS,
      completeness: 80,
    });
  }

  const primaryId = authUser ? authUser._id : newUser._id;
  const accessToken = generateAccessToken({
    id: primaryId,
    email: normalizedEmail,
    role: effectiveRole,
    tokenVersion: 0,
  });

  const refreshToken = generateRefreshToken({
    id: primaryId,
    tokenVersion: 0,
  });

  await AuditLog.create({
    action: effectiveRole === "professional" ? "professional_registered" : "vendor_registered",
    portal: effectiveRole === "professional" ? "professional_portal" : "vendor_portal",
    performedBy: primaryId,
    targetEmail: normalizedEmail,
    targetUser: primaryId,
    ipAddress,
    userAgent,
    metadata: {
      role: effectiveRole,
      businessName: newUser.businessName,
      profileId: createdProfile?._id?.toString(),
    },
  }).catch((err) => console.error("Audit log error:", err));

  realtimeHub.broadcast("users", "USER_REGISTERED", {
    userId: primaryId,
    email: normalizedEmail,
    name: name.trim(),
    role: effectiveRole,
    businessName: newUser.businessName,
    portal: effectiveRole === "professional" ? "professional_portal" : "vendor_portal",
    createdAt: new Date(),
  });

  // Live SuperAdmin Notification
  createNotification({
    title:
      effectiveRole === "professional"
        ? `New Professional Registered: ${name.trim()}`
        : `New Partner Registered: ${newUser.businessName || newUser.name}`,
    message:
      effectiveRole === "professional"
        ? `${name.trim()} registered as a Verified Professional Partner (${normalizedEmail}).`
        : `${newUser.name} registered workspace account (${newUser.email}).`,
    category: effectiveRole === "professional" ? "professional" : "vendor",
    priority: "high",
    actionUrl: effectiveRole === "professional" ? "/admin/professionals" : "/admin/team",
    metadata: {
      userId: primaryId.toString(),
      email: normalizedEmail,
      phone: normalizedPhone,
      profileId: createdProfile?._id?.toString(),
    },
  }).catch(() => {});

  // Dispatch professional registration email alerts (SuperAdmins + Welcome to Professional)
  if (effectiveRole === "professional") {
    sendProfessionalRegistrationNotifications({
      proName: name.trim(),
      proEmail: normalizedEmail,
      proPhone: normalizedPhone || phone?.trim(),
      businessName: newUser.businessName,
      userId: primaryId.toString(),
    }).catch((mailErr) => console.error("Professional registration email error:", mailErr.message));
  } else if (effectiveRole === "vendor") {
    sendInternalFormNotification({
      eventKey: `vendor-registration:${primaryId}`,
      subject: "New workspace partner registration",
      fields: [
        { label: "Name", value: name.trim() },
        { label: "Business", value: newUser.businessName },
        { label: "Email", value: normalizedEmail },
        { label: "Phone", value: normalizedPhone || phone?.trim() },
        { label: "City", value: city?.trim() },
      ],
    }).then((result) => {
      if (!result.sent) {
        console.error("[Vendor Registration] Internal email notification failed:", result.error || result.reason || "unknown error");
      }
    }).catch((error) => {
      console.error("[Vendor Registration] Internal email notification failed:", error.message);
    });
  }

  // Sync Partner / Professional / Website User registration lead to Central CRM
  const resolvedSignupSourceForm =
    sourceForm ||
    (effectiveRole === "professional"
      ? "professional_partner_signup"
      : effectiveRole === "vendor"
      ? "vendor_partner_signup"
      : "website_user_signup");

  const resolvedSignupInterest =
    effectiveRole === "professional"
      ? "Verified Professional Partner Onboarding"
      : effectiveRole === "vendor"
      ? "Workspace Operator / Vendor Partner Onboarding"
      : "i-VANTAGE User Account Registration";

  await dispatchLeadToCRMSafely(
    {
      channel: channel || undefined,
      sourceForm: resolvedSignupSourceForm,
      name: name.trim(),
      phone: normalizedPhone || phone?.trim() || null,
      email: normalizedEmail,
      companyName: newUser.businessName || null,
      city: city?.trim() || null,
      location: city?.trim() || null,
      interestedIn: resolvedSignupInterest,
      interestedServices: [resolvedSignupInterest],
      message:
        effectiveRole === "professional"
          ? `New professional registered${qualification ? ` (${qualification})` : ""}${headline ? `: ${headline}` : ""}.`
          : effectiveRole === "vendor"
          ? `New workspace vendor/partner registered${newUser.businessName ? ` for ${newUser.businessName}` : ""}.`
          : `New client user account registered on i-VANTAGE.`,
      metadata: metadata || null,
      externalId: primaryId.toString(),
    },
    "AuthRegister"
  );

  return {
    user: {
      _id: primaryId,
      id: primaryId.toString(),
      name: name.trim(),
      fullName: name.trim(),
      email: normalizedEmail,
      phone: normalizedPhone || phone?.trim(),
      businessName: newUser.businessName,
      role: effectiveRole,
      status: "active",
      profile: createdProfile
        ? {
            _id: createdProfile._id,
            slug: createdProfile.slug,
            fullName: createdProfile.fullName,
          }
        : undefined,
    },
    token: accessToken,
    accessToken,
    refreshToken,
  };
};

/* -------------------------------------------------------------------------- */
/*                            Validate Invitation Token                       */
/* -------------------------------------------------------------------------- */

const normalizeInviteEmail = (email) => String(email || "").trim().toLowerCase();

const invitationTokenHash = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken || "").trim()).digest("hex");

const createRawInvitationToken = () => crypto.randomBytes(32).toString("hex");

const createInvitationUrl = (rawToken) => {
  const configuredUrl = String(process.env.CLIENT_URL || "https://i-vantage.in")
    .split(",")[0]
    .trim();
  let origin = "https://i-vantage.in";
  try {
    origin = new URL(configuredUrl).origin;
  } catch {
    if (process.env.NODE_ENV !== "production") origin = "http://localhost:3000";
  }
  const url = new URL("/invitation/accept", origin);
  url.searchParams.set("token", rawToken);
  return url.toString();
};

const getInvitationRecordForToken = async (rawToken, session = null) => {
  if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 32) {
    throw new ApiError(400, "Invitation token is required.");
  }
  let query = AdminInvitation.findOne({ tokenHash: invitationTokenHash(rawToken) });
  if (session) query = query.session(session);
  return query;
};

const assertInvitationCanBeAccepted = async (invitation, session = null) => {
  if (!invitation) throw new ApiError(404, AUTH_MESSAGES.INVITATION_NOT_FOUND);
  if (invitation.status === "accepted" || invitation.acceptedAt) {
    throw new ApiError(409, "This invitation has already been accepted.");
  }
  if (invitation.status === "revoked") {
    throw new ApiError(409, AUTH_MESSAGES.INVITATION_REVOKED);
  }
  if (invitation.status !== "pending" || new Date(invitation.expiresAt) <= new Date()) {
    if (!session && invitation.status !== "revoked") {
      invitation.status = "expired";
      await invitation.save();
    }
    throw new ApiError(410, AUTH_MESSAGES.INVITATION_EXPIRED);
  }
  if (!getInvitationRole(invitation.role)) {
    throw new ApiError(400, "This invitation role is no longer supported.");
  }
};

export const validateInvitation = async (rawToken, sessionUsers = []) => {
  const invitation = await getInvitationRecordForToken(rawToken);
  if (invitation) await invitation.populate("invitedBy", "fullName email");
  await assertInvitationCanBeAccepted(invitation);

  const normalizedEmail = normalizeInviteEmail(invitation.email);
  const [authUser, marketplaceUser] = await Promise.all([
    Auth.findOne({ email: normalizedEmail }).select("email role status isActive"),
    User.findOne({ email: normalizedEmail }).select("email role status"),
  ]);
  const accountExists = Boolean(authUser || marketplaceUser);
  const sessionEmails = Array.from(
    new Set(
      (Array.isArray(sessionUsers) ? sessionUsers : [])
        .map((user) => normalizeInviteEmail(user?.email))
        .filter(Boolean)
    )
  );
  const hasBlockedAccount = [authUser, marketplaceUser].some(
    (user) =>
      user &&
      (user.status === "suspended" ||
        user.status === "rejected" ||
        user.status === "offboarded" ||
        user.isActive === false)
  );
  const hasConsultantAccount = [authUser, marketplaceUser].some(
    (user) => user?.role === "consultant"
  );

  let actionRequired = "SIGNUP";
  if (sessionEmails.length > 1 || (sessionEmails.length === 1 && sessionEmails[0] !== normalizedEmail)) {
    actionRequired = "SWITCH_ACCOUNT";
  } else if (hasBlockedAccount || hasConsultantAccount) {
    actionRequired = "CONTACT_ADMIN";
  } else if (sessionEmails[0] === normalizedEmail) {
    actionRequired = "ACCEPT";
  } else if (accountExists) {
    actionRequired = "LOGIN";
  }

  const role = getInvitationRole(invitation.role);
  return {
    valid: true,
    email: normalizedEmail,
    role: invitation.role,
    roleLabel: role.label,
    roleDescription: role.description,
    requiredFields: role.requiredFields,
    destination: role.destination,
    expiresAt: invitation.expiresAt,
    invitedBy: invitation.invitedBy?.fullName || "i-VANTAGE Administration",
    accountExists,
    accountIssue: hasConsultantAccount
      ? "CONSULTANT_ACCOUNT"
      : hasBlockedAccount
      ? "INACTIVE_ACCOUNT"
      : null,
    actionRequired,
  };
};

const normalizeInvitationPhone = (phone) => {
  const cleaned = String(phone || "").replace(/[\s\-\(\)]/g, "");
  if (cleaned.startsWith("+91")) return cleaned.slice(3);
  if (cleaned.startsWith("91") && cleaned.length === 12) return cleaned.slice(2);
  if (cleaned.startsWith("0") && cleaned.length === 11) return cleaned.slice(1);
  return cleaned;
};

const ensureInvitationAccountAllowed = (authUser, marketplaceUser) => {
  const records = [authUser, marketplaceUser].filter(Boolean);
  if (records.some((record) => record.role === "consultant")) {
    throw new ApiError(
      409,
      "Consultant accounts use a separate access system and cannot accept a general team invitation."
    );
  }
  if (
    records.some(
      (record) =>
        record.status === "suspended" ||
        record.status === "rejected" ||
        record.status === "offboarded" ||
        record.isActive === false
    )
  ) {
    throw new ApiError(403, "This account is inactive. Contact an administrator to restore access.");
  }
};

const createInvitationSession = (authUser) => {
  const accessToken = generateAccessToken({
    id: authUser._id,
    email: authUser.email,
    role: authUser.role,
    tokenVersion: authUser.tokenVersion || 0,
  });
  const refreshToken = generateRefreshToken({
    id: authUser._id,
    tokenVersion: authUser.tokenVersion || 0,
  });
  const publicUser = {
    _id: authUser._id,
    id: authUser._id.toString(),
    name: authUser.fullName,
    fullName: authUser.fullName,
    email: authUser.email,
    role: authUser.role,
    status: authUser.status,
    emailVerified: Boolean(authUser.emailVerifiedAt),
  };
  return {
    user: publicUser,
    accessToken,
    refreshToken,
    portal: getInvitationRole(authUser.role)?.portal || "all",
  };
};

const completeInvitationAcceptance = async ({
  rawToken,
  acceptingUser = null,
  registration = null,
  sessionUsers = [],
}) => {
  const session = await mongoose.startSession();
  let acceptedAuthUser = null;
  let invitationId = null;
  const now = new Date();

  try {
    await session.withTransaction(async () => {
      const invitation = await getInvitationRecordForToken(rawToken, session);
      await assertInvitationCanBeAccepted(invitation, session);
      const invitedEmail = normalizeInviteEmail(invitation.email);
      const role = getInvitationRole(invitation.role);
      invitationId = invitation._id;

      if (registration) {
        const activeSessionEmails = Array.from(
          new Set(
            (Array.isArray(sessionUsers) ? sessionUsers : [])
              .map((user) => normalizeInviteEmail(user?.email))
              .filter(Boolean)
          )
        );
        if (activeSessionEmails.some((email) => email !== invitedEmail)) {
          throw new ApiError(403, AUTH_MESSAGES.INVITATION_EMAIL_MISMATCH);
        }

        const existingAuth = await Auth.findOne({ email: invitedEmail })
          .select("_id")
          .session(session);
        const existingMarketplace = await User.findOne({ email: invitedEmail })
          .select("_id")
          .session(session);
        if (existingAuth || existingMarketplace) {
          throw new ApiError(409, "An account already exists for this invitation. Sign in to accept it.");
        }

        const fullName = String(registration.fullName || "").trim();
        const phone = normalizeInvitationPhone(registration.phone);
        const businessName = String(registration.businessName || "").trim();
        if (role.requiredFields.includes("phone") && !phone) {
          throw new ApiError(400, "A phone number is required for this invited role.");
        }
        if (role.requiredFields.includes("businessName") && !businessName) {
          throw new ApiError(400, "A business name is required for this invited role.");
        }

        const authDoc = new Auth({
          fullName,
          email: invitedEmail,
          emailVerifiedAt: now,
          phone: phone || null,
          password: registration.password,
          role: invitation.role,
          status: "active",
          isActive: true,
          invitedBy: invitation.invitedBy,
          approvedAt: now,
        });
        await authDoc.save({ session });

        const marketplaceDoc = new User({
          name: fullName,
          email: invitedEmail,
          emailVerifiedAt: now,
          phone: phone || "",
          passwordHash: authDoc.password,
          role: invitation.role,
          status: "active",
          businessName: businessName || undefined,
          registeredVia: "team_invitation",
        });
        await marketplaceDoc.save({ session });
        acceptedAuthUser = authDoc;
      } else {
        const normalizedSessionEmail = normalizeInviteEmail(acceptingUser?.email);
        if (!acceptingUser || normalizedSessionEmail !== invitedEmail) {
          throw new ApiError(403, AUTH_MESSAGES.INVITATION_EMAIL_MISMATCH);
        }
        const activeSessionEmails = Array.from(
          new Set(
            (Array.isArray(sessionUsers) ? sessionUsers : [])
              .map((user) => normalizeInviteEmail(user?.email))
              .filter(Boolean)
          )
        );
        if (activeSessionEmails.some((email) => email !== invitedEmail)) {
          throw new ApiError(403, AUTH_MESSAGES.INVITATION_EMAIL_MISMATCH);
        }

        const authDocFound = await Auth.findOne({ email: invitedEmail })
          .select("+password")
          .session(session);
        const marketplaceDocFound = await User.findOne({ email: invitedEmail })
          .select("+passwordHash")
          .session(session);
        if (
          ![authDocFound?._id?.toString(), marketplaceDocFound?._id?.toString()]
            .filter(Boolean)
            .includes(acceptingUser._id?.toString())
        ) {
          throw new ApiError(401, AUTH_MESSAGES.UNAUTHORIZED);
        }
        ensureInvitationAccountAllowed(authDocFound, marketplaceDocFound);

        const existingPasswordHash =
          acceptingUser._id?.toString() === marketplaceDocFound?._id?.toString()
            ? marketplaceDocFound?.passwordHash
            : authDocFound?.password || marketplaceDocFound?.passwordHash;
        if (!existingPasswordHash) {
          throw new ApiError(409, "This account needs a password reset before it can accept an invitation.");
        }

        let authDoc = authDocFound;
        if (!authDoc) {
          authDoc = new Auth({
            fullName: marketplaceDocFound.name || acceptingUser.fullName || acceptingUser.name,
            email: invitedEmail,
            emailVerifiedAt: now,
            phone: marketplaceDocFound.phone || null,
            password: existingPasswordHash,
            role: invitation.role,
            status: "active",
            isActive: true,
            invitedBy: invitation.invitedBy,
            approvedAt: now,
            tokenVersion: (marketplaceDocFound.tokenVersion || 0) + 1,
          });
        } else {
          authDoc.role = invitation.role;
          authDoc.status = "active";
          authDoc.isActive = true;
          authDoc.emailVerifiedAt = authDoc.emailVerifiedAt || now;
          authDoc.invitedBy = invitation.invitedBy;
          authDoc.approvedAt = authDoc.approvedAt || now;
          authDoc.tokenVersion = (authDoc.tokenVersion || 0) + 1;
        }
        await authDoc.save({ session });

        let marketplaceDoc = marketplaceDocFound;
        if (!marketplaceDoc) {
          marketplaceDoc = new User({
            name: authDoc.fullName,
            email: invitedEmail,
            emailVerifiedAt: now,
            phone: authDoc.phone || "",
            passwordHash: existingPasswordHash,
            role: invitation.role,
            status: "active",
            registeredVia: "team_invitation",
            tokenVersion: (authDoc.tokenVersion || 0) + 1,
          });
        } else {
          marketplaceDoc.role = invitation.role;
          marketplaceDoc.status = "active";
          marketplaceDoc.emailVerifiedAt = marketplaceDoc.emailVerifiedAt || now;
          marketplaceDoc.passwordHash = existingPasswordHash;
          marketplaceDoc.tokenVersion = (marketplaceDoc.tokenVersion || 0) + 1;
        }
        await marketplaceDoc.save({ session });
        acceptedAuthUser = authDoc;
      }

      const claimedInvitation = await AdminInvitation.findOneAndUpdate(
        {
          _id: invitation._id,
          tokenHash: invitation.tokenHash,
          status: "pending",
          acceptedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: { status: "accepted", acceptedAt: now },
        },
        { returnDocument: "after", session }
      );
      if (!claimedInvitation) {
        throw new ApiError(409, "This invitation has already been used or changed.");
      }

      await AuditLog.create(
        [
          {
            action: "admin_invitation_accepted",
            performedBy: acceptedAuthUser._id,
            targetEmail: invitedEmail,
            targetUser: acceptedAuthUser._id,
            metadata: {
              role: invitation.role,
              invitationId: invitation._id,
              invitedBy: invitation.invitedBy,
            },
          },
        ],
        { session }
      );
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "An account with this email already exists. Sign in to accept the invitation.");
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!acceptedAuthUser) throw new ApiError(500, "Invitation could not be accepted.");
  try {
    realtimeHub.broadcast("team", "TEAM_INVITATION_UPDATED", {
      invitationId: invitationId.toString(),
      status: "accepted",
      role: acceptedAuthUser.role,
      timestamp: Date.now(),
    });
    realtimeHub.broadcast("team", "TEAM_REQUEST_UPDATED", {
      userId: acceptedAuthUser._id.toString(),
      status: "active",
      role: acceptedAuthUser.role,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error("Invitation acceptance realtime update failed:", error.message);
  }
  return createInvitationSession(acceptedAuthUser);
};

export const acceptTeamInvitation = async ({ rawToken, acceptingUser, sessionUsers = [] }) =>
  completeInvitationAcceptance({ rawToken, acceptingUser, sessionUsers });

export const registerWithInvitation = async ({ rawToken, registration, sessionUsers = [] }) =>
  completeInvitationAcceptance({ rawToken, registration, sessionUsers });

/* -------------------------------------------------------------------------- */
/*                                   Signup                                   */
/* -------------------------------------------------------------------------- */

export const signup = async ({ fullName, email, password, phone, inviteToken }) => {
  if (inviteToken && inviteToken.trim()) {
    throw new ApiError(
      400,
      "Invitation links must be completed through the secure invitation acceptance flow."
    );
  }

  const normalizedEmail = email.toLowerCase().trim();
  const cleanPhone = phone ? String(phone).replace(/[\s\-\(\)]/g, "") : "";
  const normalizedPhone = cleanPhone.startsWith("+91")
    ? cleanPhone.slice(3)
    : cleanPhone.startsWith("91") && cleanPhone.length === 12
    ? cleanPhone.slice(2)
    : cleanPhone.startsWith("0") && cleanPhone.length === 11
    ? cleanPhone.slice(1)
    : cleanPhone;

  // Check if user already exists
  const existingUser = await Auth.findOne({ email: normalizedEmail });

  if (existingUser) {
    throw new ApiError(409, AUTH_MESSAGES.EMAIL_ALREADY_EXISTS);
  }

  // --- CASE A: With Invitation Token ---
  if (inviteToken && inviteToken.trim()) {
    const tokenHash = crypto
      .createHash("sha256")
      .update(inviteToken.trim())
      .digest("hex");

    const invitation = await AdminInvitation.findOne({ tokenHash });

    if (!invitation) {
      throw new ApiError(404, AUTH_MESSAGES.INVITATION_NOT_FOUND);
    }

    if (invitation.status === "accepted" || invitation.acceptedAt) {
      throw new ApiError(400, "This invitation has already been used.");
    }

    if (invitation.status === "revoked") {
      throw new ApiError(400, AUTH_MESSAGES.INVITATION_REVOKED);
    }

    if (new Date() > new Date(invitation.expiresAt)) {
      invitation.status = "expired";
      await invitation.save();
      throw new ApiError(400, AUTH_MESSAGES.INVITATION_EXPIRED);
    }

    if (invitation.email.toLowerCase() !== normalizedEmail) {
      throw new ApiError(400, AUTH_MESSAGES.INVITATION_EMAIL_MISMATCH);
    }

    // Create active admin account with the authorized role from invitation
    const user = new Auth({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone || null,
      password,
      role: invitation.role,
      status: "active",
      isActive: true,
      invitedBy: invitation.invitedBy,
      approvedAt: new Date(),
    });

    await user.save();

    // Mark invitation as accepted
    invitation.status = "accepted";
    invitation.acceptedAt = new Date();
    await invitation.save();

    // Dual-collection synchronization for marketplace & professional portals
    try {
      let mUser = await User.findOne({ email: normalizedEmail });
      if (!mUser) {
        mUser = await User.create({
          name: fullName.trim(),
          email: normalizedEmail,
          phone: normalizedPhone || "",
          passwordHash: user.password,
          role: invitation.role,
          status: "active",
          businessName: fullName.trim() + (invitation.role === "professional" ? " Practice" : " Workspaces"),
          tokenVersion: 1,
        });
      } else {
        mUser.role = invitation.role;
        mUser.status = "active";
        await mUser.save();
      }

      if (invitation.role === "professional") {
        let prof = await ProfessionalProfile.findOne({
          $or: [{ userId: user._id }, { contactEmail: normalizedEmail }],
        });
        if (!prof) {
          let category = await ProfessionalCategory.findOne({ isActive: true }).sort({ sortOrder: 1 });
          if (!category) {
            category = await ProfessionalCategory.findOne({});
          }
          if (!category) {
            category = await ProfessionalCategory.create({
              slug: "consulting-advisory",
              name: "Consulting & Advisory",
              label: "Consulting & Advisory",
              description: "General consulting and business advisory services",
              isActive: true,
            });
          }
          const slug = await generateUniqueSlug(fullName.trim());
          const categoryLabel = category?.name || category?.label || "Professional Advisor";
          await ProfessionalProfile.create({
            userId: user._id,
            categoryId: category._id,
            slug,
            fullName: fullName.trim(),
            headline: `${categoryLabel} & Business Advisor`,
            summary: `${fullName.trim()} is an empaneled advisor on the i-VANTAGE platform.`,
            city: "Gurugram",
            contactEmail: normalizedEmail,
            contactPhone: normalizedPhone || null,
            status: "PUBLISHED",
            verificationStatus: "VERIFIED",
            verifiedAt: new Date(),
            completeness: 80,
          });
        }
      }
    } catch (syncErr) {
      console.error("Invite signup sync error:", syncErr);
    }

    // Audit log
    await AuditLog.create({
      action: "admin_invitation_accepted",
      targetEmail: normalizedEmail,
      targetUser: user._id,
      metadata: { role: user.role, invitationId: invitation._id, phone: normalizedPhone },
    }).catch((err) => console.error("Audit log error:", err));

    // Automatically generate session tokens for immediate login
    const accessToken = generateAccessToken({
      id: user._id,
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion || 0,
    });

    const refreshToken = generateRefreshToken({
      id: user._id,
      tokenVersion: user.tokenVersion || 0,
    });

    user.password = undefined;

    return {
      type: "invitation_accepted",
      message: AUTH_MESSAGES.SIGNUP_INVITE_SUCCESS,
      user,
      token: accessToken,
      accessToken,
      refreshToken,
    };
  }

  // --- CASE B: Dynamic Admin Account Creation ---
  // If no active super_admin exists, make super_admin, otherwise assign user role
  const superAdminExists = await Auth.exists({ role: "super_admin", status: "active" });
  const assignedRole = superAdminExists ? "user" : "super_admin";

  const user = new Auth({
    fullName: fullName.trim(),
    email: normalizedEmail,
    phone: normalizedPhone || null,
    password,
    role: assignedRole,
    status: "active",
    isActive: true,
    approvedAt: new Date(),
  });

  await user.save();

  // Audit log
  await AuditLog.create({
    action: "admin_created",
    targetEmail: normalizedEmail,
    targetUser: user._id,
    metadata: { role: assignedRole },
  }).catch((err) => console.error("Audit log error:", err));

  // Automatically generate session tokens for immediate login
  const accessToken = generateAccessToken({
    id: user._id,
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion || 0,
  });

  const refreshToken = generateRefreshToken({
    id: user._id,
    tokenVersion: user.tokenVersion || 0,
  });

  user.password = undefined;

  return {
    type: "admin_created",
    message: "Admin account created successfully. Welcome to i-VANTAGE!",
    user,
    token: accessToken,
    accessToken,
    refreshToken,
  };
};

/* -------------------------------------------------------------------------- */
/*                                Refresh Token                               */
/* -------------------------------------------------------------------------- */

export const refreshToken = async (rawRefreshToken) => {
  if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
    throw new ApiError(401, AUTH_MESSAGES.TOKEN_REQUIRED);
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new ApiError(401, "Session expired or invalid. Please log in again.");
  }

  // 1. Resolve user from Auth or User (vendor) collections
  let user = null;
  if (payload.id && mongoose.Types.ObjectId.isValid(payload.id)) {
    user = await Auth.findById(payload.id);
  }
  if (!user && payload.id && mongoose.Types.ObjectId.isValid(payload.id)) {
    user = await User.findById(payload.id);
  }

  if (!user && payload.email) {
    const normalizedEmail = payload.email.toLowerCase().trim();
    if (payload.role === "vendor") {
      user = await User.findOne({ email: normalizedEmail });
    }
    if (!user) {
      user = await Auth.findOne({ email: normalizedEmail });
    }
    if (!user) {
      user = await User.findOne({ email: normalizedEmail });
    }
  }

  if (!user) {
    throw new ApiError(401, AUTH_MESSAGES.UNAUTHORIZED);
  }

  if (user.status === "pending") {
    throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_PENDING);
  }

  if (user.status === "rejected") {
    throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_REJECTED);
  }

  if (user.status === "suspended" || user.isActive === false) {
    throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_DISABLED);
  }

  // Verify tokenVersion to prevent refreshing invalidated sessions
  if (typeof payload.tokenVersion === "number" && payload.tokenVersion !== (user.tokenVersion || 0)) {
    throw new ApiError(401, "Session invalidated. Your role or credentials have changed. Please log in again.", "TOKEN_VERSION_MISMATCH");
  }

  const effectiveRole = user.role === "superadmin" ? "super_admin" : user.role;

  const newAccessToken = generateAccessToken({
    id: user._id,
    email: user.email,
    role: effectiveRole,
    tokenVersion: user.tokenVersion || 0,
  });

  const newRefreshToken = generateRefreshToken({
    id: user._id,
    tokenVersion: user.tokenVersion || 0,
  });

  const normalizedUser = {
    _id: user._id,
    id: user._id.toString(),
    name: user.name || user.fullName || "User",
    fullName: user.fullName || user.name || "User",
    email: user.email,
    role: effectiveRole,
    status: user.status || "active",
  };

  return {
    user: normalizedUser,
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

/* -------------------------------------------------------------------------- */
/*                            Team Management APIs                            */
/* -------------------------------------------------------------------------- */

const STALE_INVITATION_SEND_MS = 2 * 60 * 1000;

const invitationDto = (invitation) => {
  const value = invitation?.toObject ? invitation.toObject() : { ...invitation };
  if (!value) return null;
  delete value.tokenHash;
  return value;
};

const publishInvitationUpdate = (invitation, extra = {}) => {
  try {
    realtimeHub.broadcast("team", "TEAM_INVITATION_UPDATED", {
      invitationId: invitation._id.toString(),
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      deliveryStatus: invitation.deliveryStatus,
      deliveryAttempts: invitation.deliveryAttempts,
      lastDeliveryAttemptAt: invitation.lastDeliveryAttemptAt,
      lastSentAt: invitation.lastSentAt,
      lastDeliveryError: invitation.lastDeliveryError,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      timestamp: Date.now(),
      ...extra,
    });
  } catch (error) {
    console.error("Invitation realtime update failed:", error.message);
  }
};

const sanitizeDeliveryError = (error) =>
  String(error || "Email delivery failed.")
    .replace(/(password|pass|secret|token)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, 300);

const dispatchInvitationEmail = async ({ invitationId, rawToken, generation }) => {
  const invitation = await AdminInvitation.findOne({
    _id: invitationId,
    status: "pending",
    deliveryGeneration: generation,
  }).populate("invitedBy", "fullName email");
  if (!invitation) return;

  const attemptedAt = new Date();
  await AdminInvitation.updateOne(
    { _id: invitationId, status: "pending", deliveryGeneration: generation },
    { $set: { lastDeliveryAttemptAt: attemptedAt, lastDeliveryError: null } }
  );

  let result;
  try {
    result = await sendTeamInvitationEmail({
      email: invitation.email,
      inviteUrl: createInvitationUrl(rawToken),
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      invitedByName: invitation.invitedBy?.fullName,
      invitationId: invitation._id.toString(),
      deliveryGeneration: generation,
    });
  } catch (error) {
    result = { sent: false, error: error?.message || "Email delivery failed." };
  }

  const deliveryStatus = result?.sent ? "sent" : "failed";
  const update = {
    $set: {
      deliveryStatus,
      lastDeliveryAttemptAt: attemptedAt,
      lastDeliveryError: result?.sent ? null : sanitizeDeliveryError(result?.error || result?.reason),
      ...(result?.sent ? { lastSentAt: new Date() } : {}),
    },
    $inc: { deliveryAttempts: Math.max(1, Number(result?.attempts) || 1) },
  };
  const updated = await AdminInvitation.findOneAndUpdate(
    { _id: invitationId, status: "pending", deliveryGeneration: generation },
    update,
    { returnDocument: "after" }
  );
  if (updated) publishInvitationUpdate(updated);
};

const startInvitationEmailDispatch = (delivery) => {
  setImmediate(() => {
    dispatchInvitationEmail(delivery).catch(async (error) => {
      console.error("Invitation email dispatch failed:", error.message);
      const updated = await AdminInvitation.findOneAndUpdate(
        {
          _id: delivery.invitationId,
          status: "pending",
          deliveryGeneration: delivery.generation,
        },
        {
          $set: {
            deliveryStatus: "failed",
            lastDeliveryAttemptAt: new Date(),
            lastDeliveryError: sanitizeDeliveryError(error.message),
          },
          $inc: { deliveryAttempts: 1 },
        },
        { returnDocument: "after" }
      ).catch((updateError) => {
        console.error("Invitation delivery status update failed:", updateError.message);
        return null;
      });
      if (updated) publishInvitationUpdate(updated);
    });
  });
};

const createInvitationResponse = (invitation, rawToken) => ({
  rawToken,
  inviteUrl: createInvitationUrl(rawToken),
  invitation: invitationDto(invitation),
});

const teamInvitationTtlHours = () => Math.max(1, Number(process.env.TEAM_INVITATION_TTL_HOURS) || 72);

export const getInvitationOptions = () => ({
  roles: INVITATION_ROLE_OPTIONS,
  expiresInHours: teamInvitationTtlHours(),
});

const reconcileStaleInvitationDeliveries = async () => {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - STALE_INVITATION_SEND_MS);

  const candidates = await AdminInvitation.find({
    $or: [
      { status: "pending", expiresAt: { $lte: now } },
      { deliveryStatus: "pending_send" },
      { deliveryStatus: null },
      { deliveryStatus: { $exists: false } },
    ],
  })
    .select(
      "status deliveryStatus expiresAt lastSentAt lastDeliveryAttemptAt updatedAt createdAt"
    )
    .lean();

  if (!candidates.length) return;

  const bulkOps = [];

  for (const item of candidates) {
    const isExpired =
      item.status === "expired" ||
      (item.status === "pending" && item.expiresAt && new Date(item.expiresAt) <= now);
    const nextStatus = isExpired ? "expired" : item.status;
    const missingOrPendingDelivery =
      !item.deliveryStatus || item.deliveryStatus === "pending_send";

    let nextDeliveryStatus = item.deliveryStatus;
    let nextDeliveryError;

    if (missingOrPendingDelivery) {
      if (item.lastSentAt) {
        nextDeliveryStatus = "sent";
      } else if (
        nextStatus === "revoked" ||
        nextStatus === "expired" ||
        nextStatus === "accepted"
      ) {
        nextDeliveryStatus = "cancelled";
        nextDeliveryError = null;
      } else if (nextStatus === "pending") {
        const activityTime = new Date(
          item.lastDeliveryAttemptAt || item.updatedAt || item.createdAt || 0
        );
        if (activityTime < staleCutoff) {
          nextDeliveryStatus = "failed";
          nextDeliveryError =
            "Email delivery timed out before confirmation. Click Retry email to send a fresh invite.";
        }
      }
    }

    const $set = {};
    if (nextStatus !== item.status) {
      $set.status = nextStatus;
    }
    if (nextDeliveryStatus && nextDeliveryStatus !== item.deliveryStatus) {
      $set.deliveryStatus = nextDeliveryStatus;
    }
    if (nextDeliveryError !== undefined) {
      $set.lastDeliveryError = nextDeliveryError;
    }

    if (Object.keys($set).length > 0) {
      bulkOps.push({
        updateOne: {
          filter: { _id: item._id },
          update: { $set },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await AdminInvitation.bulkWrite(bulkOps, { ordered: false }).catch((err) => {
      console.error("Failed to reconcile stale invitation deliveries:", err.message);
    });
  }
};

export const createInvitation = async ({ email, role = "vendor", adminId }) => {
  const normalizedEmail = normalizeInviteEmail(email);
  const roleOption = getInvitationRole(role);
  if (!roleOption) throw new ApiError(400, "Select a supported invitation role.");

  await AdminInvitation.updateMany(
    {
      email: normalizedEmail,
      status: "pending",
      $or: [
        { deliveryStatus: { $in: ["pending_send", null] } },
        { deliveryStatus: { $exists: false } },
      ],
    },
    { $set: { status: "revoked", deliveryStatus: "cancelled" } }
  );
  await AdminInvitation.updateMany(
    { email: normalizedEmail, status: "pending" },
    { $set: { status: "revoked" } }
  );

  const rawToken = createRawInvitationToken();
  const ttlHours = teamInvitationTtlHours();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const invitation = await AdminInvitation.create({
    email: normalizedEmail,
    role: roleOption.value,
    tokenHash: invitationTokenHash(rawToken),
    invitedBy: adminId,
    expiresAt,
    status: "pending",
    deliveryStatus: "pending_send",
    deliveryGeneration: 1,
    deliveryAttempts: 0,
  });

  await AuditLog.create({
    action: "admin_invited",
    performedBy: adminId,
    targetEmail: normalizedEmail,
    metadata: { role: roleOption.value, invitationId: invitation._id },
  }).catch((error) => console.error("Invitation audit log failed:", error.message));

  publishInvitationUpdate(invitation);
  startInvitationEmailDispatch({
    invitationId: invitation._id,
    rawToken,
    generation: invitation.deliveryGeneration,
  });
  return createInvitationResponse(invitation, rawToken);
};

export const getInvitations = async () => {
  await reconcileStaleInvitationDeliveries();

  const invitations = await AdminInvitation.find()
    .select(
      "email role status deliveryStatus deliveryAttempts lastDeliveryAttemptAt lastSentAt lastDeliveryError expiresAt acceptedAt createdAt updatedAt invitedBy"
    )
    .populate("invitedBy", "fullName email")
    .sort({ createdAt: -1 })
    .lean();
  return invitations;
};

export const resendInvitation = async (invitationId, adminId) => {
  const current = await AdminInvitation.findById(invitationId);
  if (!current) throw new ApiError(404, "Invitation not found.");
  if (current.status === "accepted") throw new ApiError(409, "Accepted invitations cannot be resent.");
  if (current.status === "revoked") throw new ApiError(409, "Revoked invitations cannot be resent.");

  const rawToken = createRawInvitationToken();
  const previousGeneration = Number(current.deliveryGeneration) || 1;
  const generation = previousGeneration + 1;
  const ttlHours = teamInvitationTtlHours();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const updated = await AdminInvitation.findOneAndUpdate(
    {
      _id: current._id,
      status: { $in: ["pending", "expired"] },
      $or: [
        { deliveryGeneration: previousGeneration },
        { deliveryGeneration: { $exists: false } },
      ],
    },
    {
      $set: {
        status: "pending",
        tokenHash: invitationTokenHash(rawToken),
        expiresAt,
        deliveryStatus: "pending_send",
        deliveryGeneration: generation,
        deliveryAttempts: 0,
        lastDeliveryAttemptAt: null,
        lastSentAt: null,
        lastDeliveryError: null,
      },
    },
    { returnDocument: "after" }
  );
  if (!updated) throw new ApiError(409, "This invitation changed while it was being resent. Refresh and retry.");

  await AuditLog.create({
    action: "admin_invitation_resent",
    performedBy: adminId,
    targetEmail: updated.email,
    metadata: { role: updated.role, invitationId: updated._id, deliveryGeneration: generation },
  }).catch((error) => console.error("Invitation resend audit log failed:", error.message));

  publishInvitationUpdate(updated);
  startInvitationEmailDispatch({ invitationId: updated._id, rawToken, generation });
  return createInvitationResponse(updated, rawToken);
};

export const revokeInvitation = async (invitationId, adminId) => {
  const invitation = await AdminInvitation.findById(invitationId);
  if (!invitation) throw new ApiError(404, "Invitation not found.");
  if (invitation.status === "accepted") throw new ApiError(409, "Accepted invitations cannot be revoked.");

  invitation.status = "revoked";
  if (!invitation.deliveryStatus || invitation.deliveryStatus === "pending_send") {
    invitation.deliveryStatus = invitation.lastSentAt ? "sent" : "cancelled";
    invitation.lastDeliveryError = null;
  }
  await invitation.save();
  await AuditLog.create({
    action: "admin_invitation_revoked",
    performedBy: adminId,
    targetEmail: invitation.email,
    metadata: { role: invitation.role, invitationId: invitation._id, action: "revoked" },
  }).catch((error) => console.error("Invitation revoke audit log failed:", error.message));
  publishInvitationUpdate(invitation);
  return invitationDto(invitation);
};

export const getAccessRequests = async () => {
  return await Auth.find({ status: "pending" })
    .select("fullName email role status createdAt")
    .sort({ createdAt: -1 })
    .lean();
};

export const approveAccessRequest = async (userId, role = "super_admin", adminId) => {
  const user = await Auth.findById(userId);

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (user.status === "active") {
    throw new ApiError(400, "User is already active.");
  }

  const normalizedRole = role === "superadmin" || role === "admin" ? "super_admin" : role;

  user.status = "active";
  user.isActive = true;
  user.role = normalizedRole;
  user.approvedBy = adminId;
  user.approvedAt = new Date();

  await user.save();

  // Audit log
  await AuditLog.create({
    action: "admin_approved",
    performedBy: adminId,
    targetEmail: user.email,
    targetUser: user._id,
    metadata: { assignedRole: role },
  }).catch((err) => console.error("Audit log error:", err));

  try {
    realtimeHub.broadcast("team", "TEAM_REQUEST_UPDATED", {
      userId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      status: "active",
      role,
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime broadcast error:", rtErr);
  }

  // Dispatch account approval & role activation notification
  sendRoleChangeNotification({
    email: user.email,
    fullName: user.fullName,
    previousRole: "pending_approval",
    newRole: normalizedRole,
    changedBy: "SuperAdmin Approval",
  }).catch((err) => console.error("Access request approval email error:", err.message));

  user.password = undefined;
  return user;
};

export const rejectAccessRequest = async (userId, adminId) => {
  const user = await Auth.findById(userId);

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  user.status = "rejected";
  user.isActive = false;
  user.approvedBy = adminId;

  await user.save();

  // Audit log
  await AuditLog.create({
    action: "admin_rejected",
    performedBy: adminId,
    targetEmail: user.email,
    targetUser: user._id,
  }).catch((err) => console.error("Audit log error:", err));

  try {
    realtimeHub.broadcast("team", "TEAM_REQUEST_UPDATED", {
      userId: user._id.toString(),
      email: user.email,
      status: "rejected",
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime broadcast error:", rtErr);
  }

  user.password = undefined;
  return user;
};

export const getTeamMembers = async () => {
  const [authAccounts, marketplaceAccounts] = await Promise.all([
    Auth.find({ status: { $in: ["active", "suspended"] }, role: { $ne: "consultant" } })
      .select("fullName email role status isActive lastLogin createdAt")
      .sort({ createdAt: -1 })
      .lean(),
    User.find({
      status: { $in: ["active", "suspended", "offboarded"] },
      role: { $ne: "consultant" },
    })
      .select("name email role status lastLogin createdAt")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const memberMap = new Map();
  for (const account of authAccounts) {
    const email = normalizeInviteEmail(account.email);
    memberMap.set(email, {
      _id: account._id.toString(),
      fullName: account.fullName,
      email,
      role: account.role === "superadmin" ? "super_admin" : account.role,
      status: account.status || "active",
      isActive: account.isActive !== false && account.status === "active",
      lastLogin: account.lastLogin,
      createdAt: account.createdAt,
      sourceCollection: "Auth",
    });
  }

  for (const account of marketplaceAccounts) {
    const email = normalizeInviteEmail(account.email);
    if (memberMap.has(email)) continue;
    memberMap.set(email, {
      _id: account._id.toString(),
      fullName: account.name,
      email,
      role: account.role === "superadmin" ? "super_admin" : account.role,
      status: account.status || "active",
      isActive: account.status === "active",
      lastLogin: account.lastLogin,
      createdAt: account.createdAt,
      sourceCollection: "MarketplaceUser",
    });
  }

  return Array.from(memberMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
};

export const updateMemberRole = async (targetUserId, newRole, adminUser) => {
  const normalizedNewRole = newRole === "superadmin" ? "super_admin" : newRole;
  const allowedRoles = ["super_admin", "vendor", "user", "professional"];
  if (!allowedRoles.includes(normalizedNewRole)) {
    throw new ApiError(
      400,
      `Invalid role specified. Must be one of: ${allowedRoles.join(", ")}`
    );
  }

  // Prevent self-demotion or self-lockout
  const adminIdStr = (adminUser?._id || adminUser?.id || "").toString();
  if (targetUserId.toString() === adminIdStr) {
    throw new ApiError(
      400,
      "You cannot modify your own role to prevent system lockout."
    );
  }

  let user = await Auth.findById(targetUserId).select("+password");
  if (!user) {
    // If not in Auth, search in User collection
    const mUserDoc = await User.findById(targetUserId).select("+passwordHash");
    if (mUserDoc) {
      // Find or create Auth counterpart
      user = await Auth.findOne({ email: mUserDoc.email.toLowerCase().trim() }).select("+password");
      if (!user) {
        user = await Auth.create({
          fullName: mUserDoc.name,
          email: mUserDoc.email.toLowerCase().trim(),
          password: mUserDoc.passwordHash || (await bcrypt.hash("Admin@123456", 10)),
          role: normalizedNewRole,
          status: mUserDoc.status || "active",
          isActive: mUserDoc.status === "active",
          lastLogin: mUserDoc.lastLogin || null,
        });
      }
    }
  }

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const previousRole = user.role;
  user.role = normalizedNewRole;
  // Atomically increment tokenVersion to invalidate all existing sessions
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  // Dual-collection synchronization with marketplace_users
  const normalizedEmail = user.email.toLowerCase().trim();
  const marketplaceRole = normalizedNewRole;

  try {
    let mUser = await User.findOne({ email: normalizedEmail });
    if (mUser) {
      mUser.role = marketplaceRole;
      mUser.status = user.isActive ? "active" : "suspended";
      mUser.tokenVersion = (mUser.tokenVersion || 0) + 1;
      await mUser.save();
    } else if (newRole === "vendor" || newRole === "user" || newRole === "professional") {
      await User.create({
        name: user.fullName,
        email: normalizedEmail,
        phone: user.phone || "",
        passwordHash: user.password,
        role: marketplaceRole,
        status: user.isActive ? "active" : "suspended",
        businessName: user.fullName + (newRole === "professional" ? " Practice" : " Workspaces"),
        tokenVersion: 1,
        lastLogin: user.lastLogin || null,
      });
    }

    if (normalizedNewRole === "professional") {
      let prof = await ProfessionalProfile.findOne({
        $or: [{ userId: user._id }, { contactEmail: normalizedEmail }],
      });
      if (!prof) {
        let category = await ProfessionalCategory.findOne({ isActive: true }).sort({ sortOrder: 1 });
        if (!category) {
          category = await ProfessionalCategory.findOne({});
        }
        if (!category) {
          category = await ProfessionalCategory.create({
            slug: "consulting-advisory",
            name: "Consulting & Advisory",
            label: "Consulting & Advisory",
            description: "General consulting and business advisory services",
            isActive: true,
          });
        }
        const slug = await generateUniqueSlug(user.fullName || "professional");
        const categoryLabel = category?.name || category?.label || "Professional Advisor";
        await ProfessionalProfile.create({
          userId: user._id,
          categoryId: category._id,
          slug,
          fullName: user.fullName || "Verified Professional",
          headline: `${categoryLabel} & Business Advisor`,
          summary: `${user.fullName || "Empaneled professional"} is an empaneled advisor on the i-VANTAGE platform.`,
          city: "Gurugram",
          contactEmail: normalizedEmail,
          contactPhone: user.phone || null,
          status: "PUBLISHED",
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          completeness: 80,
        });
      }
    }
  } catch (syncErr) {
    console.error("Marketplace users synchronization error:", syncErr);
  }

  // Audit log entry
  await AuditLog.create({
    action: "member_role_changed",
    performedBy: adminUser._id,
    targetEmail: user.email,
    targetUser: user._id,
    metadata: {
      previousRole,
      newRole,
      marketplaceRole,
    },
  }).catch((err) => console.error("Audit log error:", err));

  // Real-time live synchronization broadcast
  try {
    realtimeHub.broadcast("team", "TEAM_MEMBER_ROLE_CHANGED", {
      memberId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      previousRole,
      newRole,
      marketplaceRole,
      updatedBy: adminUser?.email || "Admin",
      timestamp: Date.now(),
    });

    realtimeHub.broadcast("users", "VENDOR_ROLE_CHANGED", {
      vendorId: user._id.toString(),
      email: user.email,
      oldRole: previousRole,
      newRole: marketplaceRole,
      name: user.fullName,
      updatedBy: adminUser?.email || "Admin",
    });

    realtimeHub.broadcast("team", "USER_DIRECTORY_UPDATED", {});
    realtimeHub.broadcast("users", "USER_DIRECTORY_UPDATED", {});
  } catch (rtErr) {
    console.error("Realtime broadcast error:", rtErr);
  }

  user.password = undefined;

  // Send email notification about role change (fire-and-forget)
  sendRoleChangeNotification({
    email: user.email,
    fullName: user.fullName,
    previousRole,
    newRole,
    changedBy: adminUser?.fullName || adminUser?.email || "Admin",
  }).catch((err) => console.error("Role change email notification error:", err));

  return user;
};

export const toggleMemberStatus = async (targetUserId, isActive, adminUser) => {
  // Prevent self-lockout
  const adminIdStr = (adminUser?._id || adminUser?.id || "").toString();
  const adminEmail = (adminUser?.email || "").toLowerCase().trim();

  if (targetUserId.toString() === adminIdStr) {
    throw new ApiError(
      400,
      "You cannot modify your own active status to prevent system lockout."
    );
  }

  const user = await Auth.findById(targetUserId);
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (user.email.toLowerCase().trim() === adminEmail) {
    throw new ApiError(
      400,
      "You cannot modify your own active status to prevent system lockout."
    );
  }

  const previousStatus = user.status;
  const previousIsActive = user.isActive;

  const newStatus = isActive ? "active" : "suspended";
  user.isActive = Boolean(isActive);
  user.status = newStatus;
  // Increment tokenVersion to force session invalidation on suspend
  if (!isActive) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }
  await user.save();

  // Dual-collection synchronization with marketplace_users
  const normalizedEmail = user.email.toLowerCase().trim();
  try {
    const marketCol = mongoose.connection.db?.collection("marketplace_users");
    if (marketCol) {
      const updateOp = {
        $set: {
          status: newStatus,
          updatedAt: new Date(),
        },
      };
      // Also increment tokenVersion when suspending
      if (!isActive) {
        updateOp.$inc = { tokenVersion: 1 };
      }
      await marketCol.updateOne(
        { email: normalizedEmail },
        updateOp
      );
    }
  } catch (syncErr) {
    console.error("Marketplace users synchronization error:", syncErr);
  }

  // Audit log entry
  await AuditLog.create({
    action: "member_status_toggled",
    performedBy: adminUser._id,
    targetEmail: user.email,
    targetUser: user._id,
    metadata: {
      previousStatus,
      previousIsActive,
      newStatus,
      isActive: Boolean(isActive),
    },
  }).catch((err) => console.error("Audit log error:", err));

  // Real-time live synchronization broadcast
  try {
    realtimeHub.broadcast("team", "TEAM_MEMBER_STATUS_CHANGED", {
      memberId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      status: newStatus,
      isActive: Boolean(isActive),
      previousStatus,
      updatedBy: adminUser?.email || "Admin",
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime broadcast error:", rtErr);
  }

  user.password = undefined;
  return user;
};

export const deleteTeamMember = async (targetUserId, adminUser) => {
  // Prevent self-deletion / self-lockout
  const adminIdStr = (adminUser?._id || adminUser?.id || "").toString();
  const adminEmail = (adminUser?.email || "").toLowerCase().trim();

  if (targetUserId.toString() === adminIdStr) {
    throw new ApiError(
      400,
      "You cannot delete your own account to prevent system lockout."
    );
  }

  const user = await Auth.findById(targetUserId);
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (user.email.toLowerCase().trim() === adminEmail) {
    throw new ApiError(
      400,
      "You cannot delete your own account to prevent system lockout."
    );
  }

  const userEmail = user.email.toLowerCase().trim();
  const deletedUserData = {
    _id: user._id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };

  // 1. Delete from Auth collection
  await Auth.findByIdAndDelete(targetUserId);

  // 2. Dual-collection synchronization: delete from marketplace_users
  try {
    const marketCol = mongoose.connection.db?.collection("marketplace_users");
    if (marketCol) {
      await marketCol.deleteOne({ email: userEmail });
    }
  } catch (syncErr) {
    console.error("Marketplace users deletion error:", syncErr);
  }

  // 3. Clean up invitations for this email if any
  try {
    const invCol = mongoose.connection.db?.collection("invitations");
    if (invCol) {
      await invCol.deleteMany({ email: userEmail });
    }
  } catch (invErr) {
    console.error("Invitation cleanup error:", invErr);
  }

  // 4. Audit log entry
  await AuditLog.create({
    action: "member_deleted",
    performedBy: adminUser._id,
    targetEmail: user.email,
    targetUser: user._id,
    metadata: {
      deletedMember: deletedUserData,
    },
  }).catch((err) => console.error("Audit log error:", err));

  // Real-time live synchronization broadcast
  try {
    realtimeHub.broadcast("team", "TEAM_MEMBER_DELETED", {
      memberId: targetUserId.toString(),
      email: userEmail,
      fullName: user.fullName,
      deletedBy: adminUser?.email || "Admin",
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime broadcast error:", rtErr);
  }

  return {
    message: "Member successfully removed from team and access.",
    deletedUser: deletedUserData,
  };
};
