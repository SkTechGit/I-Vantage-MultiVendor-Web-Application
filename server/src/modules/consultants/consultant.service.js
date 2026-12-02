import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import slugify from "slugify";
import ApiError from "../../utils/ApiError.js";
import env from "../../config/env.config.js";
import User from "../users/user.model.js";
import Property from "../properties/property.model.js";
import Listing from "../listings/listing.model.js";
import MarketplaceLead from "../marketplace-leads/lead.model.js";
import Lead from "../leads/lead.model.js";
import Service from "../services/service.model.js";
import ConsultantApplication, {
  generateNextApplicationRefNo,
} from "./consultantApplication.model.js";
import ConsultantProfile from "./consultantProfile.model.js";
import {
  PROFILE_STATUS,
  ACCOUNT_STATUS,
  APPLICATION_STATUS,
  RESERVED_SLUGS,
  CONSENT_VERSION,
  normalizeEmail,
  normalizePhoneIN,
  isValidPhoneIN,
  sha256Hex,
  generateRawToken,
} from "./consultant.constants.js";
import {
  startApplicationSchema,
  verifyEmailSchema,
  saveDraftSchema,
  submitApplicationSchema,
  setPasswordSchema,
  adminApproveApplicationSchema,
  adminReasonSchema,
  officialContactSchema,
  adminProfileDecisionSchema,
  adminRejectRevisionSchema,
  consultantUpdateProfileSchema,
} from "./consultant.validation.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import {
  createNotification,
  getNotifications,
  markAsRead,
  markAllAsRead,
} from "../notifications/notification.service.js";
import realtimeHub from "../realtime/realtime.hub.js";
import {
  sendConsultantVerificationEmail,
  sendConsultantApplicationSubmittedEmail,
  sendConsultantApprovalSetPasswordEmail,
  sendConsultantDecisionEmail,
  sendInternalFormNotification,
} from "../../utils/email.js";
import { escapeRegex } from "../listings/listing.validation.js";
import { uploadImage } from "../../utils/cloudinary.js";
import { scopedToConsultant } from "../../utils/scopedQuery.js";
import { dispatchLeadToCRMSafely } from "../../services/crmLeadService.js";

/* -------------------------------------------------------------------------- */
/*                               Shared Helpers                               */
/* -------------------------------------------------------------------------- */

function toPublicConsultantDTO(profile) {
  if (!profile) return null;
  const p = profile.toObject ? profile.toObject() : profile;
  const dto = {
    _id: p._id?.toString(),
    id: p._id?.toString(),
    slug: p.slug,
    fullName: p.fullName,
    headline: p.headline,
    bio: p.bio,
    photoUrl: p.photoUrl || "",
    city: p.city,
    state: p.state || "",
    operatingAreas: p.operatingAreas || [],
    secondaryCities: p.secondaryCities || [],
    skills: p.skills || [],
    primarySkill: p.primarySkill || "",
    languages: p.languages || [],
    yearsExperience: p.yearsExperience || 0,
    experience: p.experience || [],
    linkedinUrl: p.linkedinUrl || "",
    websiteUrl: p.websiteUrl || "",
    workPreference: p.workPreference,
    contactPublicApproved: Boolean(p.contactPublicApproved),
    updatedAt: p.updatedAt,
    // Strictly expose official i-VC contact info ONLY when explicitly approved for public display
    ...(p.contactPublicApproved && p.officialPhone
      ? { officialPhone: p.officialPhone }
      : {}),
    ...(p.contactPublicApproved && p.officialEmail
      ? { officialEmail: p.officialEmail }
      : {}),
    createdAt: p.createdAt,
  };
  return dto;
}

function sanitizeApplicationForApplicant(appDoc) {
  if (!appDoc) return null;
  const a = appDoc.toObject ? appDoc.toObject() : appDoc;
  return {
    _id: a._id?.toString(),
    refNo: a.refNo || null,
    emailNorm: a.emailNorm,
    phoneNorm: a.phoneNorm,
    emailVerified: Boolean(a.emailVerified),
    currentStep: a.currentStep || 1,
    steps: a.steps || { step1: {}, step2: {}, step3: {} },
    consent: a.consent || {},
    status: a.status,
    reviewReason: a.reviewReason || "",
    submittedAt: a.submittedAt || null,
    updatedAt: a.updatedAt,
  };
}

async function generateUniqueConsultantSlug(fullName, city, session = null) {
  const baseRaw = slugify(`${fullName || "consultant"}-${city || "india"}`, {
    lower: true,
    strict: true,
    trim: true,
  });
  let baseSlug = baseRaw || "ivc-consultant";
  if (RESERVED_SLUGS.has(baseSlug)) {
    baseSlug = `${baseSlug}-advisor`;
  }

  let candidate = baseSlug;
  let counter = 1;
  while (
    RESERVED_SLUGS.has(candidate) ||
    (await ConsultantProfile.exists({ slug: candidate }).session(session))
  ) {
    candidate = `${baseSlug}-${counter++}`;
  }
  return candidate;
}

async function resolveVerifiedApplicationByResumeToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 16) {
    throw new ApiError(401, "Valid application resume token is required.");
  }

  const tokenHash = sha256Hex(rawToken.trim());
  const appDoc = await ConsultantApplication.findOne({
    resumeTokenHash: tokenHash,
    resumeExpiresAt: { $gt: new Date() },
  });

  if (!appDoc) {
    throw new ApiError(401, "Resume link is invalid or has expired.");
  }
  if (!appDoc.emailVerified) {
    throw new ApiError(403, "Please verify your email address before continuing.");
  }
  return appDoc;
}

async function dispatchVerificationEmail(options) {
  try {
    const result = await sendConsultantVerificationEmail(options);
    if (!result.sent) {
      console.error(
        "[i-VC] Verification email was not delivered:",
        result.error || result.reason || "email transport unavailable"
      );
    }
    return Boolean(result.sent);
  } catch (error) {
    console.error("[i-VC] Verification email dispatch failed:", error.message);
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*                  1. Public 3-Step Registration & Email Verify              */
/* -------------------------------------------------------------------------- */

function extractApplicationAttribution(parsed) {
  const u = parsed.utm || {};
  const m = parsed.metadata || {};
  return {
    source: u.source || u.utm_source || m.utm_source || "",
    medium: u.medium || u.utm_medium || m.utm_medium || "",
    campaign: u.campaign || u.utm_campaign || m.utm_campaign || "",
    content: u.content || u.utm_content || m.utm_content || "",
    term: u.term || u.utm_term || m.utm_term || "",
    landing_page: u.landing_page || m.landing_page || "",
  };
}

function buildQualificationNote(qualification) {
  if (!qualification) return "";
  return [
    qualification.education && `Education: ${qualification.education}`,
    qualification.graduationYear && `Graduated: ${qualification.graduationYear}`,
    qualification.currentStatus && `Status: ${qualification.currentStatus}`,
    qualification.experience && `Experience: ${qualification.experience}`,
    qualification.commissionComfortable && `Commission OK: ${qualification.commissionComfortable}`,
    qualification.openToTravel && `Open to expand: ${qualification.openToTravel}`,
    qualification.motivation && `Motivation: ${qualification.motivation}`,
  ]
    .filter(Boolean)
    .join(" | ");
}

function mergeApplicationQualificationSteps(existingSteps, parsed) {
  const baseStep1 = existingSteps?.step1 || {};
  const baseStep2 = existingSteps?.step2 || {};
  const baseStep3 = existingSteps?.step3 || {};
  const q = parsed.qualification;

  return {
    step1: {
      operatingAreas: [],
      secondaryCities: [],
      languages: ["English", "Hindi"],
      ...baseStep1,
      fullName: parsed.fullName || baseStep1.fullName,
      city: parsed.city || baseStep1.city,
      ...(q
        ? {
            education: q.education || baseStep1.education || "",
            graduationYear: q.graduationYear || baseStep1.graduationYear || "",
            currentStatus: q.currentStatus || baseStep1.currentStatus || "",
          }
        : {}),
    },
    step2: {
      ...baseStep2,
      ...(q?.experience ? { experienceBand: q.experience } : {}),
      ...(q?.motivation ? { motivation: q.motivation } : {}),
    },
    step3: {
      ...baseStep3,
      ...(q
        ? {
            commissionComfortable: q.commissionComfortable || baseStep3.commissionComfortable || "",
            openToTravel: q.openToTravel || baseStep3.openToTravel || "",
          }
        : {}),
    },
  };
}

async function recordJoinFormSideEffects({ appDoc, parsed, emailNorm, phoneNorm, qualNote }) {
  try {
    const generalService = await Service.findOne({ name: "General Enquiry" })
      .select("_id")
      .lean();
    const leadMessage = [
      `i-VC Consultant Application (${appDoc.refNo || appDoc._id.toString()})`,
      `City: ${parsed.city}`,
      qualNote || "",
    ]
      .filter(Boolean)
      .join("\n");

    const localLead = await Lead.create({
      fullName: parsed.fullName,
      email: emailNorm,
      mobile: phoneNorm,
      location: parsed.city,
      services: generalService?._id ? [generalService._id] : [],
      message: leadMessage,
      source: "WEBSITE",
    });

    if (realtimeHub && typeof realtimeHub.broadcast === "function") {
      realtimeHub.broadcast("leads", "LEAD_CREATED", {
        leadId: localLead._id.toString(),
        name: localLead.fullName,
        email: localLead.email,
        phone: localLead.mobile,
        status: localLead.status || "NEW",
        createdAt: localLead.createdAt,
        timestamp: Date.now(),
      });
    }
  } catch (leadErr) {
    console.error("[i-VC Join Form] Failed to store general Lead record:", leadErr.message);
  }

  await createNotification({
    title: `New i-VC Join Application: ${parsed.fullName}`,
    message: `${parsed.fullName} (${parsed.city}) applied via /join-as-consultant${appDoc.refNo ? ` (${appDoc.refNo})` : ""}.`,
    category: "consultant",
    priority: "high",
    actionUrl: "/admin/consultants/applications",
    audience: "admin",
    metadata: {
      applicationId: appDoc._id.toString(),
      refNo: appDoc.refNo || null,
      city: parsed.city,
    },
  }).catch((err) => console.error("[i-VC Join Form] Notification error:", err.message));

  sendInternalFormNotification({
    eventKey: `ivc_join_form:${appDoc._id.toString()}:${Date.now()}`,
    subject: `[i-VC Application] ${parsed.fullName} (${parsed.city}) — ${appDoc.refNo || "New"}`,
    fields: [
      { label: "Reference No", value: appDoc.refNo || appDoc._id.toString() },
      { label: "Full Name", value: parsed.fullName },
      { label: "Phone", value: phoneNorm },
      { label: "Email", value: emailNorm },
      { label: "City", value: parsed.city },
      { label: "Highest Education", value: parsed.qualification?.education },
      { label: "Graduation Year", value: parsed.qualification?.graduationYear },
      { label: "Current Status", value: parsed.qualification?.currentStatus },
      { label: "Work Experience", value: parsed.qualification?.experience },
      { label: "Commission Comfortable", value: parsed.qualification?.commissionComfortable },
      { label: "Open to Travel", value: parsed.qualification?.openToTravel },
      { label: "Motivation", value: parsed.qualification?.motivation },
    ],
  }).catch((err) => console.error("[i-VC Join Form] Admin email error:", err.message));
}

function buildStartApplicationCrmPayload({ appDoc, parsed, emailNorm, phoneNorm, qualNote, utm, externalIdSuffix = "" }) {
  return {
    channel: parsed.channel || undefined,
    sourceForm: parsed.sourceForm || "consultant_application_start",
    name: parsed.fullName,
    phone: phoneNorm,
    email: emailNorm,
    city: parsed.city,
    location: parsed.city,
    interestedIn: "i-VANTAGE Consultant (i-VC) Program",
    interestedServices: ["i-VC Consultant Application"],
    message: qualNote
      ? `i-VC consultant application${appDoc.refNo ? ` (${appDoc.refNo})` : ""} in ${parsed.city}. ${qualNote}`
      : `Started i-VC consultant application in ${parsed.city}.`,
    metadata: {
      utm_source: utm.source || null,
      utm_medium: utm.medium || null,
      utm_campaign: utm.campaign || null,
      utm_content: utm.content || null,
      utm_term: utm.term || null,
      landing_page: utm.landing_page || null,
    },
    externalId: `${appDoc._id.toString()}${externalIdSuffix}`,
  };
}

export async function startApplication(input, req = null) {
  const parsed = startApplicationSchema.parse(input);
  if (parsed.honeypot && parsed.honeypot.trim().length > 0) {
    // Quiet honeypot trip without leaking details
    return {
      status: "accepted",
      emailVerified: false,
      message: "Verification email dispatched if eligible.",
    };
  }

  const emailNorm = normalizeEmail(parsed.email);
  const phoneNorm = normalizePhoneIN(parsed.phone);
  if (!isValidPhoneIN(phoneNorm)) {
    throw new ApiError(400, "Please enter a valid 10-digit Indian mobile number.");
  }

  // Prevent starting duplicate registration for an existing consultant account
  const existingUser = await User.findOne({
    role: "consultant",
    $or: [{ email: emailNorm }, { phone: phoneNorm }],
  }).lean();
  if (existingUser) {
    throw new ApiError(
      409,
      "An active or pending Consultant account already exists for this email or phone. Please sign in at /consultants/login."
    );
  }

  const isJoinForm =
    parsed.sourceForm === "join_as_consultant" || Boolean(parsed.qualification);
  const utm = extractApplicationAttribution(parsed);
  const qualNote = buildQualificationNote(parsed.qualification);
  const now = new Date();
  const ttlMs = (env.ivc.emailVerifyTtlHours || 24) * 60 * 60 * 1000;
  const resumeTtlMs = 7 * 24 * 60 * 60 * 1000;

  // Duplicate detection & Draft resume across emailNorm OR phoneNorm
  const existingApp = await ConsultantApplication.findOne({
    $or: [{ emailNorm }, { phoneNorm }],
    status: {
      $in: [
        APPLICATION_STATUS.DRAFT,
        APPLICATION_STATUS.SUBMITTED,
        APPLICATION_STATUS.UNDER_REVIEW,
        APPLICATION_STATUS.NEEDS_INFO,
      ],
    },
  });

  if (existingApp) {
    const rawToken = generateRawToken(32);
    const tokenHash = sha256Hex(rawToken);

    if (!existingApp.emailVerified) {
      existingApp.verifyTokenHash = tokenHash;
      existingApp.verifyExpiresAt = new Date(Date.now() + ttlMs);
    } else {
      existingApp.resumeTokenHash = tokenHash;
      existingApp.resumeExpiresAt = new Date(Date.now() + resumeTtlMs);
    }

    if (isJoinForm) {
      if (!existingApp.refNo) {
        existingApp.refNo = await generateNextApplicationRefNo();
      }
      if ([APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.NEEDS_INFO].includes(existingApp.status)) {
        existingApp.steps = mergeApplicationQualificationSteps(existingApp.steps, parsed);
        existingApp.markModified("steps");
      }
      if (parsed.qualification?.consentAccepted && !existingApp.consent?.accepted) {
        existingApp.consent = {
          accepted: true,
          version: CONSENT_VERSION,
          ts: now,
          ip: req?.ip || "",
        };
      }
      if (Object.values(utm).some(Boolean)) {
        existingApp.utm = { ...(existingApp.utm || {}), ...utm };
      }
      if (!existingApp.applicationSource) {
        existingApp.applicationSource = parsed.sourceForm || "join_as_consultant";
      }
    }

    await existingApp.save();

    const sideTasks = [
      dispatchVerificationEmail({
        email: existingApp.emailNorm,
        fullName: existingApp.steps?.step1?.fullName || parsed.fullName,
        verifyToken: rawToken,
        isResume: existingApp.emailVerified,
        applicationId: existingApp._id.toString(),
      }),
    ];

    if (isJoinForm) {
      sideTasks.push(
        recordJoinFormSideEffects({ appDoc: existingApp, parsed, emailNorm, phoneNorm, qualNote }),
        dispatchLeadToCRMSafely(
          buildStartApplicationCrmPayload({
            appDoc: existingApp,
            parsed,
            emailNorm,
            phoneNorm,
            qualNote,
            utm,
            externalIdSuffix: `-r${Date.now()}`,
          }),
          "ConsultantJoinResubmit"
        )
      );
    }

    const [emailSent] = await Promise.all(sideTasks);

    return {
      status: "existing_resumed",
      emailVerified: existingApp.emailVerified,
      emailSent,
      applicationId: existingApp._id.toString(),
      refNo: existingApp.refNo || null,
      message: isJoinForm
        ? `Your application${existingApp.refNo ? ` (${existingApp.refNo})` : ""} has been updated and received by our recruitment team.`
        : !emailSent
          ? "Your application is saved, but we could not deliver the email link. Please try again."
          : existingApp.emailVerified
            ? "We found your existing application and emailed a secure resume link."
            : "We found your pending application and sent a fresh 24-hour email verification link.",
    };
  }

  const rawVerifyToken = generateRawToken(32);
  const verifyTokenHash = sha256Hex(rawVerifyToken);
  const retentionMs = (env.ivc.appRetentionDays || 90) * 24 * 60 * 60 * 1000;
  const generatedRefNo = isJoinForm ? await generateNextApplicationRefNo() : undefined;

  const newApp = await ConsultantApplication.create({
    ...(generatedRefNo ? { refNo: generatedRefNo } : {}),
    applicationSource: parsed.sourceForm || "consultant_application_start",
    emailNorm,
    phoneNorm,
    emailVerified: false,
    verifyTokenHash,
    verifyExpiresAt: new Date(now.getTime() + ttlMs),
    currentStep: 1,
    steps: mergeApplicationQualificationSteps(null, parsed),
    ...(parsed.qualification?.consentAccepted
      ? {
          consent: {
            accepted: true,
            version: CONSENT_VERSION,
            ts: now,
            ip: req?.ip || "",
          },
        }
      : {}),
    utm,
    status: APPLICATION_STATUS.DRAFT,
    expiresAt: new Date(now.getTime() + retentionMs),
  });

  await recordAuditLog({
    action: "consultant_application_started",
    portal: "consultant_portal",
    targetEmail: emailNorm,
    req,
    metadata: {
      applicationId: newApp._id.toString(),
      city: parsed.city,
      refNo: newApp.refNo || null,
      sourceForm: parsed.sourceForm || "consultant_application_start",
    },
  });

  const parallelTasks = [
    dispatchVerificationEmail({
      email: emailNorm,
      fullName: parsed.fullName,
      verifyToken: rawVerifyToken,
      isResume: false,
      applicationId: newApp._id.toString(),
    }),
    dispatchLeadToCRMSafely(
      buildStartApplicationCrmPayload({
        appDoc: newApp,
        parsed,
        emailNorm,
        phoneNorm,
        qualNote,
        utm,
      }),
      "ConsultantAppStart"
    ),
  ];

  if (isJoinForm) {
    parallelTasks.push(
      recordJoinFormSideEffects({ appDoc: newApp, parsed, emailNorm, phoneNorm, qualNote })
    );
  }

  const [emailSent] = await Promise.all(parallelTasks);

  return {
    status: "created",
    emailSent,
    emailVerified: false,
    applicationId: newApp._id.toString(),
    refNo: newApp.refNo || null,
    message: isJoinForm
      ? "Our team has received your i-VANTAGE Consultant application and will contact shortlisted candidates shortly."
      : emailSent
        ? "Application started. Please check your email for the single-use verification link (valid 24 hours)."
        : "Application saved, but the verification email could not be delivered. Please try again.",
  };
}

export async function verifyApplicationEmail(input, req = null) {
  const { token } = verifyEmailSchema.parse(input);
  const tokenHash = sha256Hex(token);
  const rawResumeToken = generateRawToken(32);
  const resumeTokenHash = sha256Hex(rawResumeToken);
  const resumeExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // Single-use atomic claim + consume verifyTokenHash immediately
  const updated = await ConsultantApplication.findOneAndUpdate(
    {
      verifyTokenHash: tokenHash,
      verifyExpiresAt: { $gt: new Date() },
    },
    {
      $set: {
        emailVerified: true,
        verifyTokenHash: null,
        verifyExpiresAt: null,
        resumeTokenHash,
        resumeExpiresAt,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    const expiredDoc = await ConsultantApplication.findOne({ verifyTokenHash: tokenHash }).lean();
    if (expiredDoc) {
      throw new ApiError(410, "This email verification link has expired. Please request a fresh link.");
    }
    throw new ApiError(400, "Invalid or already consumed email verification link.");
  }

  await recordAuditLog({
    action: "consultant_email_verified",
    portal: "consultant_portal",
    targetEmail: updated.emailNorm,
    req,
    metadata: { applicationId: updated._id.toString() },
  });

  return {
    application: sanitizeApplicationForApplicant(updated),
    resumeToken: rawResumeToken,
  };
}

export async function getMyApplication(rawResumeToken) {
  const appDoc = await resolveVerifiedApplicationByResumeToken(rawResumeToken);
  return sanitizeApplicationForApplicant(appDoc);
}

export async function updateMyApplication(rawResumeToken, input) {
  const appDoc = await resolveVerifiedApplicationByResumeToken(rawResumeToken);
  if (![APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.NEEDS_INFO].includes(appDoc.status)) {
    throw new ApiError(400, "This application has already been submitted and cannot be edited.");
  }

  const parsed = saveDraftSchema.parse(input);
  if (parsed.currentStep) {
    appDoc.currentStep = parsed.currentStep;
  }
  if (parsed.steps?.step1) {
    appDoc.steps.step1 = { ...(appDoc.steps?.step1 || {}), ...parsed.steps.step1 };
  }
  if (parsed.steps?.step2) {
    appDoc.steps.step2 = { ...(appDoc.steps?.step2 || {}), ...parsed.steps.step2 };
  }
  if (parsed.steps?.step3) {
    appDoc.steps.step3 = { ...(appDoc.steps?.step3 || {}), ...parsed.steps.step3 };
  }

  appDoc.markModified("steps");
  await appDoc.save();
  return sanitizeApplicationForApplicant(appDoc);
}

export async function submitMyApplication(rawResumeToken, input, req = null) {
  const { consentAccepted } = submitApplicationSchema.parse(input);
  const appDoc = await resolveVerifiedApplicationByResumeToken(rawResumeToken);

  if (![APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.NEEDS_INFO].includes(appDoc.status)) {
    throw new ApiError(400, "Application has already been submitted.");
  }

  const s1 = appDoc.steps?.step1 || {};
  const s2 = appDoc.steps?.step2 || {};

  if (!s1.fullName || !s1.city || !Array.isArray(s1.operatingAreas) || s1.operatingAreas.length === 0) {
    throw new ApiError(400, "Step 1 incomplete: full name, primary city, and at least one operating area are required.");
  }
  if (!s2.headline || !s2.primarySkill || !Array.isArray(s2.skills) || s2.skills.length === 0) {
    throw new ApiError(400, "Step 2 incomplete: headline, primary skill, and at least one skill tag are required.");
  }

  const now = new Date();
  if (!appDoc.refNo) {
    appDoc.refNo = await generateNextApplicationRefNo();
  }
  appDoc.status = APPLICATION_STATUS.SUBMITTED;
  appDoc.submittedAt = now;
  appDoc.currentStep = 3;
  appDoc.consent = {
    accepted: consentAccepted,
    version: CONSENT_VERSION,
    ts: now,
    ip: req?.ip || req?.socket?.remoteAddress || "",
  };
  await appDoc.save();

  await recordAuditLog({
    action: "consultant_application_submitted",
    portal: "consultant_portal",
    targetEmail: appDoc.emailNorm,
    req,
    metadata: { applicationId: appDoc._id.toString(), refNo: appDoc.refNo },
  });

  await createNotification({
    title: `New i-VC Application: ${s1.fullName}`,
    message: `${s1.fullName} (${s1.city}) submitted consultant application ${appDoc.refNo}.`,
    category: "consultant",
    priority: "high",
    actionUrl: "/admin/consultants/applications",
    audience: "admin",
    metadata: { applicationId: appDoc._id.toString(), refNo: appDoc.refNo },
  }).catch((err) => console.error("[i-VC Admin Bell Error]:", err.message));

  sendConsultantApplicationSubmittedEmail({
    email: appDoc.emailNorm,
    fullName: s1.fullName,
    refNo: appDoc.refNo,
    city: s1.city,
  }).catch((err) => console.error("[i-VC Submit Email Error]:", err.message));

  await dispatchLeadToCRMSafely(
    {
      sourceForm: "consultant_application_submitted",
      name: s1.fullName,
      phone: appDoc.phoneNorm,
      email: appDoc.emailNorm,
      city: s1.city,
      location: Array.isArray(s1.operatingAreas) && s1.operatingAreas.length > 0
        ? s1.operatingAreas.join(", ")
        : s1.city,
      interestedIn: s2.primarySkill || "i-VANTAGE Consultant (i-VC)",
      interestedServices: Array.isArray(s2.skills) ? s2.skills : [],
      website: s2.websiteUrl || s1.linkedinUrl || null,
      message: [
        `Ref: ${appDoc.refNo}`,
        s2.headline ? `Headline: ${s2.headline}` : "",
        s2.bio ? `Bio: ${s2.bio}` : "",
        appDoc.steps?.step3?.availabilityNotes
          ? `Notes: ${appDoc.steps.step3.availabilityNotes}`
          : "",
      ]
        .filter(Boolean)
        .join(" | "),
      metadata: appDoc.utm
        ? {
            utm_source: appDoc.utm.source || null,
            utm_medium: appDoc.utm.medium || null,
            utm_campaign: appDoc.utm.campaign || null,
            utm_content: appDoc.utm.content || null,
            utm_term: appDoc.utm.term || null,
            landing_page: appDoc.utm.landing_page || null,
          }
        : null,
      externalId: appDoc.refNo || appDoc._id.toString(),
    },
    "ConsultantAppSubmit"
  );

  return sanitizeApplicationForApplicant(appDoc);
}

/* -------------------------------------------------------------------------- */
/*                       2. Set Password (Post-Approval)                      */
/* -------------------------------------------------------------------------- */

export async function setConsultantPassword(input, req = null) {
  const { token, password } = setPasswordSchema.parse(input);
  const tokenHash = sha256Hex(token);

  const session = await mongoose.startSession();
  let activatedUser = null;
  let appRefNo = null;

  try {
    await session.withTransaction(async () => {
      const appDoc = await ConsultantApplication.findOneAndUpdate(
        {
          setPasswordTokenHash: tokenHash,
          setPasswordExpiresAt: { $gt: new Date() },
          status: APPLICATION_STATUS.APPROVED,
        },
        {
          $set: {
            setPasswordTokenHash: null,
            setPasswordExpiresAt: null,
          },
        },
        { returnDocument: "before", session }
      );

      if (!appDoc || !appDoc.approvedUserId) {
        throw new ApiError(400, "Invalid, expired, or already used password setup link.");
      }

      const passwordHash = await bcrypt.hash(password, 10);
      activatedUser = await User.findByIdAndUpdate(
        appDoc.approvedUserId,
        {
          $set: {
            passwordHash,
            status: ACCOUNT_STATUS.ACTIVE,
          },
          $inc: { tokenVersion: 1 },
        },
        { returnDocument: "after", session }
      );

      if (!activatedUser) {
        throw new ApiError(404, "Associated consultant user account not found.");
      }

      appRefNo = appDoc.refNo;

      await recordAuditLog({
        action: "consultant_password_set",
        portal: "consultant_portal",
        performedBy: activatedUser._id,
        targetUser: activatedUser._id,
        targetEmail: activatedUser.email,
        req,
        session,
        metadata: { refNo: appRefNo },
      });
    });
  } finally {
    await session.endSession();
  }

  return {
    email: activatedUser.email,
    name: activatedUser.name,
    role: activatedUser.role,
    status: activatedUser.status,
  };
}

/* -------------------------------------------------------------------------- */
/*                     3. Admin Application Review Workflow                   */
/* -------------------------------------------------------------------------- */

export async function listApplicationsAdmin(query = {}) {
  const { status = "all", search = "", page = 1, limit = 50 } = query;
  const filter = {};
  if (status && status !== "all") {
    filter.status = status;
  }
  if (search && String(search).trim()) {
    const safe = escapeRegex(String(search).trim(), 80);
    filter.$or = [
      { refNo: { $regex: safe, $options: "i" } },
      { emailNorm: { $regex: safe, $options: "i" } },
      { phoneNorm: { $regex: safe, $options: "i" } },
      { "steps.step1.fullName": { $regex: safe, $options: "i" } },
      { "steps.step1.city": { $regex: safe, $options: "i" } },
    ];
  }

  const numericLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const skip = (Math.max(1, Number(page) || 1) - 1) * numericLimit;

  const [applications, total] = await Promise.all([
    ConsultantApplication.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(numericLimit)
      .lean(),
    ConsultantApplication.countDocuments(filter),
  ]);

  return {
    applications,
    pagination: {
      total,
      page: Number(page) || 1,
      pages: Math.ceil(total / numericLimit),
      limit: numericLimit,
    },
  };
}

export async function getApplicationAdmin(appId) {
  const doc = await ConsultantApplication.findById(appId).lean();
  if (!doc) throw new ApiError(404, "Consultant application not found.");
  return doc;
}

export async function approveApplication(appId, adminUser, input = {}, req = null) {
  const parsed = adminApproveApplicationSchema.parse(input);
  const rawSetPasswordToken = generateRawToken(32);
  const setPasswordTokenHash = sha256Hex(rawSetPasswordToken);
  const setPasswordExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

  let approvedApp = null;
  let createdUser = null;
  let createdProfile = null;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Atomic state transition prevents double-approval race conditions
      const appDoc = await ConsultantApplication.findOneAndUpdate(
        {
          _id: appId,
          status: {
            $in: [
              APPLICATION_STATUS.SUBMITTED,
              APPLICATION_STATUS.UNDER_REVIEW,
              APPLICATION_STATUS.NEEDS_INFO,
            ],
          },
        },
        {
          $set: {
            status: APPLICATION_STATUS.APPROVED,
            reviewedBy: adminUser._id,
            reviewedAt: new Date(),
            reviewerNotes: parsed.reviewerNotes || "",
            setPasswordTokenHash,
            setPasswordExpiresAt,
          },
        },
        { returnDocument: "after", session }
      );

      if (!appDoc) {
        const exists = await ConsultantApplication.findById(appId).session(session);
        if (!exists) throw new ApiError(404, "Consultant application not found.");
        throw new ApiError(409, `Application cannot be approved from current status '${exists.status}'.`);
      }

      const duplicateUser = await User.exists({
        $or: [{ email: appDoc.emailNorm }, { phone: appDoc.phoneNorm }],
      }).session(session);
      if (duplicateUser) {
        throw new ApiError(409, "A user account already exists with this applicant's email or phone.");
      }

      const s1 = appDoc.steps?.step1 || {};
      const s2 = appDoc.steps?.step2 || {};
      const fullName = s1.fullName || "i-VC Consultant";
      const city = s1.city || "Gurugram";

      // Placeholder locked hash until applicant completes /consultants/set-password
      const lockedHash = await bcrypt.hash(generateRawToken(24), 10);

      const [uDoc] = await User.create(
        [
          {
            name: fullName,
            email: appDoc.emailNorm,
            phone: appDoc.phoneNorm,
            passwordHash: lockedHash,
            role: "consultant",
            status: ACCOUNT_STATUS.PENDING,
            registeredVia: "consultant_portal",
            tokenVersion: 0,
          },
        ],
        { session }
      );
      createdUser = uDoc;

      const slug = await generateUniqueConsultantSlug(fullName, city, session);
      const initialStatus = parsed.publishImmediately
        ? PROFILE_STATUS.PUBLISHED
        : PROFILE_STATUS.DRAFT;

      const [pDoc] = await ConsultantProfile.create(
        [
          {
            userId: uDoc._id,
            slug,
            fullName,
            headline: s2.headline || `Workspace & Commercial Property Advisor — ${city}`,
            bio: s2.bio || "",
            city,
            state: s1.state || "",
            operatingAreas: Array.isArray(s1.operatingAreas) ? s1.operatingAreas : [],
            secondaryCities: Array.isArray(s1.secondaryCities) ? s1.secondaryCities : [],
            skills: Array.isArray(s2.skills) ? s2.skills : [],
            primarySkill: s2.primarySkill || "Workspace Advisory",
            languages: Array.isArray(s1.languages) && s1.languages.length ? s1.languages : ["English", "Hindi"],
            yearsExperience: Number(s2.yearsExperience || 0),
            experience: Array.isArray(s2.experience) ? s2.experience : [],
            linkedinUrl: s1.linkedinUrl || "",
            websiteUrl: s2.websiteUrl || "",
            workPreference: s2.workPreference || "full_time",
            status: initialStatus,
            publicVisible: Boolean(parsed.publishImmediately),
            capacityTarget: env.ivc.consultantCapacityTarget || 10,
          },
        ],
        { session }
      );
      createdProfile = pDoc;

      appDoc.approvedUserId = uDoc._id;
      appDoc.approvedProfileId = pDoc._id;
      await appDoc.save({ session });
      approvedApp = appDoc;

      await recordAuditLog({
        action: "consultant_approved",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetUser: uDoc._id,
        targetEmail: appDoc.emailNorm,
        req,
        session,
        metadata: {
          applicationId: appDoc._id.toString(),
          refNo: appDoc.refNo,
          profileId: pDoc._id.toString(),
          slug,
        },
      });
    });
  } finally {
    await session.endSession();
  }

  // Non-blocking post-commit notifications & set-password email
  sendConsultantApprovalSetPasswordEmail({
    email: approvedApp.emailNorm,
    fullName: createdProfile.fullName,
    refNo: approvedApp.refNo,
    setPasswordToken: rawSetPasswordToken,
  }).catch((err) => console.error("[i-VC Approval Email Error]:", err.message));

  realtimeHub.broadcastToRoles(["super_admin"], "consultants", "CONSULTANT_UPDATED", {
    profileId: createdProfile._id.toString(),
    applicationId: approvedApp._id.toString(),
    action: "approved",
  });

  return {
    application: approvedApp,
    user: {
      _id: createdUser._id,
      email: createdUser.email,
      role: createdUser.role,
      status: createdUser.status,
    },
    profile: createdProfile,
  };
}

export async function rejectApplication(appId, adminUser, input, req = null) {
  const { reason, reviewerNotes } = adminReasonSchema.parse(input);
  const appDoc = await ConsultantApplication.findOneAndUpdate(
    {
      _id: appId,
      status: {
        $in: [
          APPLICATION_STATUS.SUBMITTED,
          APPLICATION_STATUS.UNDER_REVIEW,
          APPLICATION_STATUS.NEEDS_INFO,
        ],
      },
    },
    {
      $set: {
        status: APPLICATION_STATUS.REJECTED,
        reviewReason: reason,
        reviewerNotes: reviewerNotes || "",
        reviewedBy: adminUser._id,
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!appDoc) {
    const exists = await ConsultantApplication.findById(appId);
    if (!exists) throw new ApiError(404, "Consultant application not found.");
    throw new ApiError(409, `Cannot reject application in status '${exists.status}'.`);
  }

  await recordAuditLog({
    action: "consultant_rejected",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetEmail: appDoc.emailNorm,
    req,
    metadata: { applicationId: appDoc._id.toString(), refNo: appDoc.refNo, reason },
  });

  sendConsultantDecisionEmail({
    email: appDoc.emailNorm,
    fullName: appDoc.steps?.step1?.fullName,
    refNo: appDoc.refNo,
    decision: "rejected",
    reason,
  }).catch(() => {});

  return appDoc;
}

export async function requestApplicationInfo(appId, adminUser, input, req = null) {
  const { reason, reviewerNotes } = adminReasonSchema.parse(input);
  const rawResumeToken = generateRawToken(32);
  const resumeTokenHash = sha256Hex(rawResumeToken);

  const appDoc = await ConsultantApplication.findOneAndUpdate(
    {
      _id: appId,
      status: { $in: [APPLICATION_STATUS.SUBMITTED, APPLICATION_STATUS.UNDER_REVIEW] },
    },
    {
      $set: {
        status: APPLICATION_STATUS.NEEDS_INFO,
        reviewReason: reason,
        reviewerNotes: reviewerNotes || "",
        reviewedBy: adminUser._id,
        reviewedAt: new Date(),
        resumeTokenHash,
        resumeExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    },
    { returnDocument: "after" }
  );

  if (!appDoc) {
    const exists = await ConsultantApplication.findById(appId);
    if (!exists) throw new ApiError(404, "Consultant application not found.");
    throw new ApiError(409, `Cannot request info in status '${exists.status}'.`);
  }

  await recordAuditLog({
    action: "consultant_info_requested",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetEmail: appDoc.emailNorm,
    req,
    metadata: { applicationId: appDoc._id.toString(), refNo: appDoc.refNo, reason },
  });

  sendConsultantDecisionEmail({
    email: appDoc.emailNorm,
    fullName: appDoc.steps?.step1?.fullName,
    refNo: appDoc.refNo,
    decision: "needs_info",
    reason,
    resumeToken: rawResumeToken,
  }).catch(() => {});

  return appDoc;
}

/* -------------------------------------------------------------------------- */
/*          4. Official Contact Registry, Directory Admin & Suspension        */
/* -------------------------------------------------------------------------- */

export async function getOfficialContactAdmin(profileOrUserId) {
  const profile = await ConsultantProfile.findOne({
    $or: [{ _id: profileOrUserId }, { userId: profileOrUserId }],
  })
    .select("userId slug fullName status publicVisible officialPhone officialEmail contactPublicApproved contactHistory")
    .lean();

  if (!profile) {
    throw new ApiError(404, "Consultant profile not found.");
  }

  return profile;
}

export async function updateOfficialContact(profileOrUserId, input, adminUser, req = null) {
  const parsed = officialContactSchema.parse(input);
  const normalizedPhone = parsed.officialPhone ? normalizePhoneIN(parsed.officialPhone) : null;
  const normalizedEmail = parsed.officialEmail ? normalizeEmail(parsed.officialEmail) : null;

  const session = await mongoose.startSession();
  let updatedProfile = null;

  try {
    await session.withTransaction(async () => {
      const profile = await ConsultantProfile.findOne({
        $or: [{ _id: profileOrUserId }, { userId: profileOrUserId }],
      }).session(session);

      if (!profile) {
        throw new ApiError(404, "Consultant profile not found.");
      }

      const targetPhone = parsed.officialPhone !== undefined ? normalizedPhone : profile.officialPhone;
      const targetEmail = parsed.officialEmail !== undefined ? normalizedEmail : profile.officialEmail;

      // Enforce partial unique check across all non-archived/non-rejected/non-suspended consultants
      if (targetPhone) {
        const phoneCollision = await ConsultantProfile.findOne({
          _id: { $ne: profile._id },
          officialPhone: targetPhone,
          status: {
            $nin: [PROFILE_STATUS.REJECTED, PROFILE_STATUS.SUSPENDED, PROFILE_STATUS.ARCHIVED],
          },
        }).session(session);
        if (phoneCollision) {
          throw new ApiError(
            409,
            `Official phone ${targetPhone} is already assigned to another active consultant (${phoneCollision.fullName}).`
          );
        }
      }

      if (targetEmail) {
        const emailCollision = await ConsultantProfile.findOne({
          _id: { $ne: profile._id },
          officialEmail: targetEmail,
          status: {
            $nin: [PROFILE_STATUS.REJECTED, PROFILE_STATUS.SUSPENDED, PROFILE_STATUS.ARCHIVED],
          },
        }).session(session);
        if (emailCollision) {
          throw new ApiError(
            409,
            `Official email ${targetEmail} is already assigned to another active consultant (${emailCollision.fullName}).`
          );
        }
      }

      const now = new Date();
      if (Array.isArray(profile.contactHistory) && profile.contactHistory.length > 0) {
        const lastEntry = profile.contactHistory[profile.contactHistory.length - 1];
        if (!lastEntry.to) {
          lastEntry.to = now;
        }
      }

      if (targetPhone || targetEmail) {
        profile.contactHistory.push({
          phone: targetPhone,
          email: targetEmail,
          from: now,
          to: null,
          changedBy: adminUser._id,
          reason: parsed.reason,
        });
      }

      const prevContact = {
        officialPhone: profile.officialPhone,
        officialEmail: profile.officialEmail,
        contactPublicApproved: profile.contactPublicApproved,
      };

      profile.officialPhone = targetPhone;
      profile.officialEmail = targetEmail;
      if (parsed.contactPublicApproved !== undefined) {
        profile.contactPublicApproved = Boolean(parsed.contactPublicApproved);
      }
      profile.version = (profile.version || 1) + 1;

      try {
        await profile.save({ session });
      } catch (saveErr) {
        if (saveErr?.code === 11000) {
          throw new ApiError(409, "Official phone or email conflicts with another published consultant.");
        }
        throw saveErr;
      }

      updatedProfile = profile;

      await recordAuditLog({
        action: "contact_changed",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetUser: profile.userId,
        req,
        session,
        metadata: {
          profileId: profile._id.toString(),
          from: prevContact,
          to: {
            officialPhone: profile.officialPhone,
            officialEmail: profile.officialEmail,
            contactPublicApproved: profile.contactPublicApproved,
          },
          reason: parsed.reason,
        },
      });
    });
  } finally {
    await session.endSession();
  }

  createNotification({
    title: "Official Workspace Contact Updated",
    message: `Your official i-VC contact assignment was updated (${updatedProfile.officialPhone || "None"} / ${updatedProfile.officialEmail || "None"}).`,
    category: "consultant",
    priority: "normal",
    actionUrl: "/consultants/dashboard/profile",
    recipientId: updatedProfile.userId,
    audience: "consultant",
    metadata: { profileId: updatedProfile._id.toString() },
  }).catch(() => {});

  return updatedProfile;
}

export async function listProfilesAdmin(query = {}) {
  const { status = "all", search = "", pendingRevisionsOnly = false } = query;
  const filter = {};
  if (status && status !== "all") {
    filter.status = status;
  }
  if (pendingRevisionsOnly === "true" || pendingRevisionsOnly === true) {
    filter["revision.pending"] = true;
  }
  if (search && String(search).trim()) {
    const safe = escapeRegex(String(search).trim(), 80);
    filter.$or = [
      { fullName: { $regex: safe, $options: "i" } },
      { city: { $regex: safe, $options: "i" } },
      { officialEmail: { $regex: safe, $options: "i" } },
      { officialPhone: { $regex: safe, $options: "i" } },
      { slug: { $regex: safe, $options: "i" } },
    ];
  }

  return ConsultantProfile.find(filter)
    .populate("userId", "name email phone status lastLogin")
    .sort({ updatedAt: -1 })
    .lean();
}

export async function adminReviewProfileDecision(profileId, input, adminUser, req = null) {
  const parsed = adminProfileDecisionSchema.parse(input);
  const profile = await ConsultantProfile.findById(profileId);
  if (!profile) throw new ApiError(404, "Consultant profile not found.");

  if (parsed.status !== undefined) {
    profile.status = parsed.status;
  }
  if (parsed.publicVisible !== undefined) {
    profile.publicVisible = parsed.publicVisible;
  }
  if (parsed.capacityTarget !== undefined) {
    profile.capacityTarget = parsed.capacityTarget;
  }
  profile.version = (profile.version || 1) + 1;
  await profile.save();

  await recordAuditLog({
    action: "consultant_profile_updated",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetUser: profile.userId,
    req,
    metadata: {
      profileId: profile._id.toString(),
      status: profile.status,
      publicVisible: profile.publicVisible,
      capacityTarget: profile.capacityTarget,
    },
  });

  realtimeHub.broadcastToUser(profile.userId, "consultants", "CONSULTANT_UPDATED", {
    profileId: profile._id.toString(),
    status: profile.status,
    publicVisible: profile.publicVisible,
  });

  return profile;
}

export async function suspendConsultant(profileOrUserId, input, adminUser, req = null) {
  const { reason } = adminReasonSchema.parse(input);
  const session = await mongoose.startSession();
  let suspendedProfile = null;
  let reallocatedPropertyIds = [];
  let returnedLeadIds = [];

  try {
    await session.withTransaction(async () => {
      const profile = await ConsultantProfile.findOne({
        $or: [{ _id: profileOrUserId }, { userId: profileOrUserId }],
      }).session(session);
      if (!profile) throw new ApiError(404, "Consultant profile not found.");

      const now = new Date();
      profile.status = PROFILE_STATUS.SUSPENDED;
      profile.publicVisible = false;
      profile.contactPublicApproved = false;
      profile.suspensionReason = reason;
      profile.suspendedAt = now;
      profile.suspendedBy = adminUser._id;
      profile.version = (profile.version || 1) + 1;
      await profile.save({ session });

      await User.findByIdAndUpdate(
        profile.userId,
        {
          $set: { status: ACCOUNT_STATUS.SUSPENDED },
          $inc: { tokenVersion: 1 },
        },
        { session }
      );

      const assignedProperties = await Property.find({ consultantId: profile.userId }).session(session);
      reallocatedPropertyIds = assignedProperties.map((property) => property._id);
      for (const property of assignedProperties) {
        for (const assignment of property.assignmentHistory || []) {
          if (!assignment.to && assignment.consultantId?.toString() === profile.userId.toString()) {
            assignment.to = now;
            assignment.reason = [assignment.reason, `Consultant suspended: ${reason}`]
              .filter(Boolean)
              .join("; ")
              .slice(0, 500);
          }
        }
        property.consultantId = null;
        if (property.status !== "archived") property.status = "unassigned";
        await property.save({ session });
        await recordAuditLog({
          action: "property_unassigned",
          portal: "admin_portal",
          performedBy: adminUser._id,
          targetUser: profile.userId,
          req,
          session,
          metadata: {
            propertyId: property._id.toString(),
            propertyName: property.name,
            prevConsultantId: profile.userId.toString(),
            newConsultantId: null,
            reason: `Consultant suspended: ${reason}`,
          },
        });
      }

      const impactedListings = await Listing.find({
        $or: [
          { consultantOverrideId: profile.userId },
          ...(reallocatedPropertyIds.length ? [{ propertyId: { $in: reallocatedPropertyIds } }] : []),
        ],
      }).session(session);
      const linkedPropertyIds = impactedListings
        .map((listing) => listing.propertyId)
        .filter(Boolean);
      const linkedProperties = await Property.find({ _id: { $in: linkedPropertyIds } })
        .select("consultantId")
        .session(session);
      const propertyConsultants = new Map(
        linkedProperties.map((property) => [property._id.toString(), property.consultantId?.toString() || null])
      );
      const possibleConsultantIds = impactedListings.flatMap((listing) => [
        listing.consultantOverrideId?.toString(),
        listing.propertyId ? propertyConsultants.get(listing.propertyId.toString()) : null,
      ]).filter((id) => Boolean(id && id !== profile.userId.toString()));
      const activeConsultants = await User.find({
        _id: { $in: possibleConsultantIds },
        role: "consultant",
        status: "active",
      }).select("_id").session(session);
      const activeConsultantIds = new Set(activeConsultants.map((user) => user._id.toString()));

      for (const listing of impactedListings) {
        const previousConsultantId = listing.effectiveConsultantId?.toString() || null;
        const overrideId = listing.consultantOverrideId?.toString() || null;
        if (overrideId === profile.userId.toString()) listing.consultantOverrideId = null;
        const propertyConsultantId = listing.propertyId
          ? propertyConsultants.get(listing.propertyId.toString()) || null
          : null;
        const candidates = [
          listing.consultantOverrideId?.toString() || null,
          propertyConsultantId,
        ];
        const nextConsultantId = candidates.find(
          (candidate) => candidate && activeConsultantIds.has(candidate)
        ) || null;
        listing.effectiveConsultantId = nextConsultantId;
        await listing.save({ session });
        if (previousConsultantId !== nextConsultantId || overrideId === profile.userId.toString()) {
          await recordAuditLog({
            action: "listing_updated",
            portal: "admin_portal",
            performedBy: adminUser._id,
            targetUser: profile.userId,
            req,
            session,
            metadata: {
              listingId: listing._id.toString(),
              assignmentReconciled: true,
              previousConsultantId,
              nextConsultantId,
              reason: "Consultant suspended",
            },
          });
        }
      }

      const openLeads = await MarketplaceLead.find({
        assignedConsultantId: profile.userId,
        status: { $nin: ["converted", "booking_confirmed", "lost"] },
      }).session(session);
      returnedLeadIds = openLeads.map((lead) => lead._id);
      for (const lead of openLeads) {
        lead.assignmentHistory.push({
          fromConsultantId: profile.userId,
          toConsultantId: null,
          changedBy: adminUser._id,
          reason: `Consultant suspended: ${reason}`,
          changedAt: now,
        });
        lead.assignedConsultantId = null;
        await lead.save({ session });
        await recordAuditLog({
          action: "lead_unassigned",
          portal: "admin_portal",
          performedBy: adminUser._id,
          targetUser: profile.userId,
          req,
          session,
          metadata: {
            leadId: lead._id.toString(),
            fromConsultantId: profile.userId.toString(),
            toConsultantId: null,
            originalConsultantId: lead.originalConsultantId?.toString() || null,
            reason: `Consultant suspended: ${reason}`,
          },
        });
      }

      suspendedProfile = profile;

      await recordAuditLog({
        action: "consultant_suspended",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetUser: profile.userId,
        req,
        session,
        metadata: {
          profileId: profile._id.toString(),
          reason,
          reallocatedPropertyCount: reallocatedPropertyIds.length,
          returnedLeadCount: returnedLeadIds.length,
        },
      });
    });
  } finally {
    await session.endSession();
  }

  realtimeHub.broadcastToUser(suspendedProfile.userId, "consultants", "CONSULTANT_UPDATED", {
    profileId: suspendedProfile._id.toString(),
    status: PROFILE_STATUS.SUSPENDED,
  });
  realtimeHub.broadcastToRoles(["super_admin"], "consultants", "CONSULTANT_UPDATED", {
    profileId: suspendedProfile._id.toString(),
    status: PROFILE_STATUS.SUSPENDED,
  });
  if (reallocatedPropertyIds.length || returnedLeadIds.length) {
    realtimeHub.broadcastToRoles(["super_admin"], "consultants", "CONSULTANT_ASSIGNMENTS_RETURNED", {
      profileId: suspendedProfile._id.toString(),
      propertyIds: reallocatedPropertyIds.map((id) => id.toString()),
      leadIds: returnedLeadIds.map((id) => id.toString()),
    });
  }

  User.findById(suspendedProfile.userId)
    .select("email name")
    .lean()
    .then((u) => {
      if (u?.email) {
        sendConsultantDecisionEmail({
          email: u.email,
          fullName: suspendedProfile.fullName,
          decision: "suspended",
          reason,
        }).catch(() => {});
      }
    });

  return suspendedProfile;
}

export async function activateConsultant(profileOrUserId, adminUser, req = null) {
  const session = await mongoose.startSession();
  let activatedProfile = null;

  try {
    await session.withTransaction(async () => {
      const profile = await ConsultantProfile.findOne({
        $or: [{ _id: profileOrUserId }, { userId: profileOrUserId }],
      }).session(session);
      if (!profile) throw new ApiError(404, "Consultant profile not found.");

      profile.status = PROFILE_STATUS.PUBLISHED;
      profile.suspensionReason = "";
      profile.suspendedAt = null;
      profile.suspendedBy = null;
      profile.version = (profile.version || 1) + 1;
      await profile.save({ session });

      await User.findByIdAndUpdate(
        profile.userId,
        {
          $set: { status: ACCOUNT_STATUS.ACTIVE },
        },
        { session }
      );

      activatedProfile = profile;

      await recordAuditLog({
        action: "consultant_activated",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetUser: profile.userId,
        req,
        session,
        metadata: { profileId: profile._id.toString() },
      });
    });
  } finally {
    await session.endSession();
  }

  realtimeHub.broadcastToRoles(["super_admin"], "consultants", "CONSULTANT_UPDATED", {
    profileId: activatedProfile._id.toString(),
    status: PROFILE_STATUS.PUBLISHED,
  });

  return activatedProfile;
}

export async function approveProfileRevision(profileId, adminUser, req = null) {
  const profile = await ConsultantProfile.findById(profileId);
  if (!profile) throw new ApiError(404, "Consultant profile not found.");
  if (!profile.revision?.pending || !profile.revision?.changes) {
    throw new ApiError(400, "No pending revision found for this consultant profile.");
  }

  const changes = profile.revision.changes;
  const REVISABLE_FIELDS = [
    "fullName",
    "headline",
    "bio",
    "city",
    "state",
    "operatingAreas",
    "secondaryCities",
    "skills",
    "primarySkill",
    "languages",
    "yearsExperience",
    "experience",
    "linkedinUrl",
    "websiteUrl",
    "workPreference",
  ];
  for (const key of REVISABLE_FIELDS) {
    if (changes[key] !== undefined) {
      profile[key] = changes[key];
    }
  }

  profile.revision = {
    pending: false,
    changes: null,
    requestedAt: profile.revision.requestedAt,
    reviewedBy: adminUser._id,
    reviewedAt: new Date(),
    rejectionReason: "",
  };
  profile.version = (profile.version || 1) + 1;
  await profile.save();

  await recordAuditLog({
    action: "consultant_revision_approved",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetUser: profile.userId,
    req,
    metadata: { profileId: profile._id.toString() },
  });

  createNotification({
    title: "Profile Update Approved",
    message: "Your pending profile updates have been approved and are now live.",
    category: "consultant",
    priority: "normal",
    actionUrl: "/consultants/dashboard/profile",
    recipientId: profile.userId,
    audience: "consultant",
    metadata: { profileId: profile._id.toString() },
  }).catch(() => {});

  return profile;
}

export async function rejectProfileRevision(profileId, input, adminUser, req = null) {
  const { reason } = adminRejectRevisionSchema.parse(input);
  const profile = await ConsultantProfile.findById(profileId);
  if (!profile) throw new ApiError(404, "Consultant profile not found.");
  if (!profile.revision?.pending) {
    throw new ApiError(400, "No pending revision found for this consultant profile.");
  }

  profile.revision = {
    pending: false,
    changes: null,
    requestedAt: profile.revision.requestedAt,
    reviewedBy: adminUser._id,
    reviewedAt: new Date(),
    rejectionReason: reason,
  };
  await profile.save();

  await recordAuditLog({
    action: "consultant_revision_rejected",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetUser: profile.userId,
    req,
    metadata: { profileId: profile._id.toString(), reason },
  });

  return profile;
}

/* -------------------------------------------------------------------------- */
/*                      5. Public Directory & Profile Queries                 */
/* -------------------------------------------------------------------------- */

export async function listPublicConsultants(query = {}) {
  const { city, page = 1, limit = 24 } = query;
  const filter = {
    status: PROFILE_STATUS.PUBLISHED,
    publicVisible: true,
  };
  if (city && String(city).trim()) {
    filter.city = { $regex: new RegExp(`^${escapeRegex(city)}$`, "i") };
  }

  const numericLimit = Math.min(50, Math.max(1, Number(limit) || 24));
  const skip = (Math.max(1, Number(page) || 1) - 1) * numericLimit;

  const [profiles, total] = await Promise.all([
    ConsultantProfile.find(filter)
      .sort({ yearsExperience: -1, createdAt: 1 })
      .skip(skip)
      .limit(numericLimit)
      .lean(),
    ConsultantProfile.countDocuments(filter),
  ]);

  return {
    consultants: profiles.map(toPublicConsultantDTO),
    pagination: {
      total,
      page: Number(page) || 1,
      pages: Math.ceil(total / numericLimit),
      limit: numericLimit,
    },
  };
}

export async function getPublicConsultantBySlug(slug) {
  const clean = String(slug || "").trim().toLowerCase();
  if (!clean || RESERVED_SLUGS.has(clean)) {
    return null;
  }

  const profile = await ConsultantProfile.findOne({
    slug: clean,
    status: PROFILE_STATUS.PUBLISHED,
    publicVisible: true,
  }).lean();

  if (!profile) return null;
  return toPublicConsultantDTO(profile);
}

/* -------------------------------------------------------------------------- */
/*                    6. Consultant Scoped /me Self-Service                   */
/* -------------------------------------------------------------------------- */

export async function getMyOverview(req) {
  const filter = scopedToConsultant(req, "userId");
  const profile = await ConsultantProfile.findOne(filter).lean();
  if (!profile) {
    throw new ApiError(404, "Consultant profile not found.");
  }

  const notifSummary = await getNotifications({
    recipientId: req.user._id,
    audience: "consultant",
    limit: 5,
  });

  return {
    profile,
    unreadNotifications: notifSummary.unreadCount,
    recentNotifications: notifSummary.notifications,
    metrics: {
      assignedProperties: 0,
      liveListings: 0,
      openLeads: 0,
      capacityTarget: profile.capacityTarget || 10,
    },
  };
}

export async function getMyProfile(req) {
  const filter = scopedToConsultant(req, "userId");
  const profile = await ConsultantProfile.findOne(filter).lean();
  if (!profile) {
    throw new ApiError(404, "Consultant profile not found.");
  }
  return profile;
}

export async function updateMyProfile(req, input) {
  const parsed = consultantUpdateProfileSchema.parse(input);
  const filter = scopedToConsultant(req, "userId");
  const profile = await ConsultantProfile.findOne(filter);
  if (!profile) {
    throw new ApiError(404, "Consultant profile not found.");
  }
  if ([PROFILE_STATUS.SUSPENDED, PROFILE_STATUS.ARCHIVED].includes(profile.status)) {
    throw new ApiError(403, "Suspended or archived consultant profiles cannot be modified.");
  }

  if (parsed.version !== undefined && profile.version !== parsed.version) {
    throw new ApiError(409, "Profile was modified in another session. Please reload and retry.");
  }

  const { version: _ignoredVersion, ...updateFields } = parsed;

  // Pattern reused from professionals module:
  // If PUBLISHED, queue edits in revision so public SEO page remains live until admin approval
  if (profile.status === PROFILE_STATUS.PUBLISHED) {
    profile.revision = {
      pending: true,
      changes: updateFields,
      requestedAt: new Date(),
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: "",
    };
    await profile.save();

    createNotification({
      title: `Consultant Revision Queued: ${profile.fullName}`,
      message: `${profile.fullName} requested profile changes awaiting admin review.`,
      category: "consultant",
      priority: "normal",
      actionUrl: "/admin/consultants/directory",
      audience: "admin",
      metadata: { profileId: profile._id.toString() },
    }).catch(() => {});

    return { queuedRevision: true, profile };
  }

  for (const [key, val] of Object.entries(updateFields)) {
    if (val !== undefined) {
      profile[key] = val;
    }
  }
  profile.version = (profile.version || 1) + 1;
  await profile.save();

  await recordAuditLog({
    action: "consultant_profile_updated",
    portal: "consultant_portal",
    performedBy: req.user._id,
    targetUser: req.user._id,
    req,
    metadata: { profileId: profile._id.toString(), appliedDirectly: true },
  });

  return { queuedRevision: false, profile };
}

export async function submitMyProfileForReview(req) {
  const filter = scopedToConsultant(req, "userId");
  const profile = await ConsultantProfile.findOne(filter);
  if (!profile) throw new ApiError(404, "Consultant profile not found.");
  if (profile.status === PROFILE_STATUS.SUSPENDED) {
    throw new ApiError(403, "Suspended profiles cannot be submitted for review.");
  }

  profile.status = PROFILE_STATUS.PENDING_REVIEW;
  await profile.save();

  createNotification({
    title: `Consultant Profile Ready for Review: ${profile.fullName}`,
    message: `${profile.fullName} submitted their consultant profile for publication.`,
    category: "consultant",
    priority: "normal",
    actionUrl: "/admin/consultants/directory",
    audience: "admin",
    metadata: { profileId: profile._id.toString() },
  }).catch(() => {});

  return profile;
}

export async function uploadMyPhoto(req) {
  if (!req.file) {
    throw new ApiError(400, "No image file provided.");
  }
  const filter = scopedToConsultant(req, "userId");
  const profile = await ConsultantProfile.findOne(filter);
  if (!profile) throw new ApiError(404, "Consultant profile not found.");

  const uploaded = await uploadImage(req.file, "ivantage/consultants/avatars");
  if (!uploaded?.secure_url) {
    throw new ApiError(502, "Failed to upload consultant photo.");
  }

  profile.photoUrl = uploaded.secure_url;
  profile.version = (profile.version || 1) + 1;
  await profile.save();
  return profile;
}

export async function getMyNotifications(req, query = {}) {
  scopedToConsultant(req, "userId");
  return getNotifications({
    recipientId: req.user._id,
    audience: "consultant",
    limit: query.limit || 30,
    unreadOnly: query.unreadOnly === "true",
    category: query.category || "all",
  });
}

export async function markMyNotificationRead(req, notificationId) {
  scopedToConsultant(req, "userId");
  return markAsRead(notificationId, {
    recipientId: req.user._id,
    audience: "consultant",
  });
}

export async function markAllMyNotificationsRead(req) {
  scopedToConsultant(req, "userId");
  return markAllAsRead({
    recipientId: req.user._id,
    audience: "consultant",
  });
}
