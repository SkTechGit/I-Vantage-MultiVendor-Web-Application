import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";

const emailTestCapture = vi.hoisted(() => {
  const messages = [];
  return {
    messages,
    sendMail: vi.fn(async (message) => {
      messages.push(message);
      return { messageId: `test-email-${messages.length}` };
    }),
  };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: emailTestCapture.sendMail })),
  },
}));

const originalSmtpConfig = {
  host: process.env.SMTP_HOST,
  user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS,
  testDelivery: process.env.EMAIL_TEST_DELIVERY,
};

import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import ConsultantApplication from "../../src/modules/consultants/consultantApplication.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import Notification from "../../src/modules/notifications/notification.model.js";
import MarketplaceLead from "../../src/modules/marketplace-leads/lead.model.js";
import EmailDispatchLog from "../../src/models/emailDispatchLog.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";

function extractCookieValue(setCookieHeader, cookieName) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const raw of cookies) {
    if (typeof raw === "string" && raw.startsWith(`${cookieName}=`)) {
      return raw.split(";")[0].slice(cookieName.length + 1);
    }
  }
  return null;
}

function extractTokenFromEmails(messages, recipientEmail, paramName, startIndex = 0) {
  const matching = messages
    .slice(startIndex)
    .filter((m) => String(m.to).toLowerCase() === recipientEmail.toLowerCase())
    .reverse();
  for (const msg of matching) {
    const regex = new RegExp(`(?:\\?|&)${paramName}=([a-f0-9]+)`, "i");
    const m = String(msg.html || "").match(regex);
    if (m?.[1]) return m[1];
  }
  return null;
}

async function waitForEmailToken(messages, recipientEmail, paramName, startIndex = 0, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const tok = extractTokenFromEmails(messages, recipientEmail, paramName, startIndex);
    if (tok) return tok;
    await new Promise((r) => setTimeout(r, 25));
  }
  return null;
}

describe("P1 Consultant Onboarding & Lifecycle (No OTP — Email Verify Only)", () => {
  let adminUser;
  let adminToken;
  let staffReviewOnly;
  let staffReviewToken;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    emailTestCapture.messages.length = 0;
    emailTestCapture.sendMail.mockClear();
    process.env.SMTP_HOST = "smtp.test";
    process.env.SMTP_USER = "mailer@test.in";
    process.env.SMTP_PASS = "test-password";
    process.env.EMAIL_TEST_DELIVERY = "true";

    adminUser = await Auth.create({
      fullName: "Super Admin",
      email: "admin-p1@i-vantage.in",
      password: "Password@123!",
      role: "super_admin",
      status: "active",
      isActive: true,
    });
    adminToken = generateAccessToken({
      id: adminUser._id.toString(),
      email: adminUser.email,
      role: "super_admin",
      tokenVersion: 0,
    });

    staffReviewOnly = await Auth.create({
      fullName: "Onboarding Reviewer",
      email: "reviewer@i-vantage.in",
      password: "Password@123!",
      role: "user",
      permissions: ["consultant:review"],
      permissionPreset: "onboarding",
      status: "active",
      isActive: true,
    });
    staffReviewToken = generateAccessToken({
      id: staffReviewOnly._id.toString(),
      email: staffReviewOnly.email,
      role: "user",
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    for (const [key, value] of Object.entries({
      SMTP_HOST: originalSmtpConfig.host,
      SMTP_USER: originalSmtpConfig.user,
      SMTP_PASS: originalSmtpConfig.pass,
      EMAIL_TEST_DELIVERY: originalSmtpConfig.testDelivery,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await stopTestDb();
  });

  it("Criteria 1 & 2: 3-step start, single-use hashed email verification (24h TTL), duplicate phone/email draft resume, and sequential IVC refNo submit", async () => {
    const startRes = await request(app).post("/api/v1/consultants/applications/start").send({
      fullName: "Rohan Mehta",
      email: "Rohan.Mehta@Example.com",
      phone: "+91 98111-22333",
      city: "Gurugram",
      utm: { source: "meta_ads", campaign: "ivc_q4" },
    });

    expect(startRes.status).toBe(201);
    expect(startRes.body.status).toBe("created");
    expect(startRes.body.emailVerified).toBe(false);

    // Token must be hashed at rest (never stored plaintext)
    const appDoc = await ConsultantApplication.findOne({ emailNorm: "rohan.mehta@example.com" });
    expect(appDoc.phoneNorm).toBe("9811122333");
    expect(appDoc.verifyTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(appDoc.verifyExpiresAt.getTime()).toBeGreaterThan(Date.now());

    const verifyToken = await waitForEmailToken(
      emailTestCapture.messages,
      "rohan.mehta@example.com",
      "verifyToken"
    );
    expect(verifyToken).toBeTruthy();
    expect(appDoc.verifyTokenHash).not.toBe(verifyToken);

    // Duplicate detection on matching normalized phone returns existing draft (0 new rows)
    const emailsBeforeDup = emailTestCapture.messages.length;
    const dupPhoneRes = await request(app).post("/api/v1/consultants/applications/start").send({
      fullName: "Rohan Duplicate",
      email: "alt-rohan@example.com",
      phone: "09811122333",
      city: "Delhi",
    });
    expect(dupPhoneRes.status).toBe(200);
    expect(dupPhoneRes.body.status).toBe("existing_resumed");
    expect(await ConsultantApplication.countDocuments()).toBe(1);

    // Wait specifically for the newly re-issued verification email
    const freshVerifyToken = await waitForEmailToken(
      emailTestCapture.messages,
      "rohan.mehta@example.com",
      "verifyToken",
      emailsBeforeDup
    );

    // Verify expired TTL rejection check first
    await ConsultantApplication.updateOne(
      { _id: appDoc._id },
      { $set: { verifyExpiresAt: new Date(Date.now() - 1000) } }
    );
    const expiredVerify = await request(app)
      .post("/api/v1/consultants/applications/verify-email")
      .send({ token: freshVerifyToken });
    expect(expiredVerify.status).toBe(410);

    // Restore future expiry and complete single-use verification
    await ConsultantApplication.updateOne(
      { _id: appDoc._id },
      { $set: { verifyExpiresAt: new Date(Date.now() + 60 * 60 * 1000) } }
    );
    const verifyOk = await request(app)
      .post("/api/v1/consultants/applications/verify-email")
      .send({ token: freshVerifyToken });
    expect(verifyOk.status).toBe(200);
    const resumeToken = verifyOk.body.data.resumeToken;
    expect(resumeToken).toBeTruthy();

    // Replay of consumed single-use verification token must fail
    const replayVerify = await request(app)
      .post("/api/v1/consultants/applications/verify-email")
      .send({ token: freshVerifyToken });
    expect(replayVerify.status).toBe(400);

    // Duplicate start AFTER verification sends resume link rather than resetting verification
    const resumeRes = await request(app).post("/api/v1/consultants/applications/start").send({
      fullName: "Rohan Mehta",
      email: "rohan.mehta@example.com",
      phone: "9811122333",
      city: "Gurugram",
    });
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.status).toBe("existing_resumed");
    expect(resumeRes.body.emailVerified).toBe(true);
    const latestResumeToken = await waitForEmailToken(
      emailTestCapture.messages,
      "rohan.mehta@example.com",
      "resumeToken"
    );
    expect(latestResumeToken).toBeTruthy();

    // Autosave 3-step draft & submit with legal consent
    const patchDraft = await request(app)
      .patch("/api/v1/consultants/applications/me")
      .set("x-resume-token", latestResumeToken)
      .send({
        currentStep: 2,
        steps: {
          step1: {
            fullName: "Rohan Mehta",
            city: "Gurugram",
            state: "Haryana",
            operatingAreas: ["Sohna Road", "Cyber City"],
            languages: ["English", "Hindi"],
          },
          step2: {
            headline: "Commercial Managed Office Specialist",
            primarySkill: "Managed Office Advisory",
            skills: ["Coworking", "Managed Office", "Enterprise Leasing"],
            yearsExperience: 6,
            workPreference: "full_time",
            bio: "Over six years structuring flexible commercial workspace mandates across Gurugram.",
          },
        },
      });
    expect(patchDraft.status).toBe(200);

    const submitRes = await request(app)
      .post("/api/v1/consultants/applications/me/submit")
      .set("x-resume-token", latestResumeToken)
      .send({ consentAccepted: true });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.refNo).toMatch(/^IVC-\d{4}-\d{6}$/);
    expect(submitRes.body.data.status).toBe("submitted");

    // Verify Admin notification + Audit log + DispatchLog were recorded
    const adminNotif = await Notification.findOne({ audience: "admin", category: "consultant" });
    expect(adminNotif).toBeTruthy();
    const audit = await AuditLog.findOne({ action: "consultant_application_submitted" });
    expect(audit).toBeTruthy();
    const dispatchCount = await EmailDispatchLog.countDocuments({ status: "sent" });
    expect(dispatchCount).toBeGreaterThanOrEqual(2);
  });

  it("Criteria 3, 4, 5, 6 & 7: Approval txn, iv_ivc_token login, contact 409 conflict, public privacy, revision diff, suspension revocation & /professionals non-regression", async () => {
    // 1. Seed 2 submitted applications (Applicant 1 & Applicant 2)
    const submitApplicant = async (name, email, phone) => {
      await request(app).post("/api/v1/consultants/applications/start").send({
        fullName: name,
        email,
        phone,
        city: "Gurugram",
      });
      const vTok = await waitForEmailToken(emailTestCapture.messages, email, "verifyToken");
      const vRes = await request(app)
        .post("/api/v1/consultants/applications/verify-email")
        .send({ token: vTok });
      const rTok = vRes.body.data.resumeToken;

      await request(app)
        .patch("/api/v1/consultants/applications/me")
        .set("x-resume-token", rTok)
        .send({
          steps: {
            step1: { fullName: name, city: "Gurugram", operatingAreas: ["Sohna Road"] },
            step2: {
              headline: `${name} Workspace Consultant`,
              primarySkill: "Enterprise Advisory",
              skills: ["Coworking", "Managed Offices"],
              yearsExperience: 5,
              bio: "Helping fast-growing startups shortlist verified workspace centres.",
            },
          },
        });
      const subRes = await request(app)
        .post("/api/v1/consultants/applications/me/submit")
        .set("x-resume-token", rTok)
        .send({ consentAccepted: true });
      return subRes.body.data._id;
    };

    const appId1 = await submitApplicant("Ananya Verma", "ananya@test.in", "9820011223");
    const appId2 = await submitApplicant("Vikram Kapoor", "vikram@test.in", "9820011224");

    // 2. Staff WITH consultant:review permission approves App 1 (publishImmediately: false -> DRAFT)
    const approveRes1 = await request(app)
      .patch(`/api/v1/admin/consultants/applications/${appId1}/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${staffReviewToken}`)
      .send({ publishImmediately: false });
    expect(approveRes1.status).toBe(200);
    const profile1Id = approveRes1.body.data.profile._id;
    const profile1Slug = approveRes1.body.data.profile.slug;

    // Staff WITHOUT consultant:contact permission must get 403 on official contact endpoint
    const deniedContact = await request(app)
      .patch(`/api/v1/admin/consultants/${profile1Id}/contact`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${staffReviewToken}`)
      .send({ officialPhone: "9810099887", reason: "Attempt without perm" });
    expect(deniedContact.status).toBe(403);

    // SuperAdmin approves App 2 too
    const approveRes2 = await request(app)
      .patch(`/api/v1/admin/consultants/applications/${appId2}/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ publishImmediately: true });
    expect(approveRes2.status).toBe(200);
    const profile2Id = approveRes2.body.data.profile._id;

    // 3. Criterion 3: Set Password & Consultant Portal Login (sets iv_ivc_token)
    const setPwdTok = await waitForEmailToken(
      emailTestCapture.messages,
      "ananya@test.in",
      "token"
    );
    expect(setPwdTok).toBeTruthy();

    const setPwdRes = await request(app)
      .post("/api/v1/auth/consultant/set-password")
      .send({ token: setPwdTok, password: "StrongPassword@123" });
    expect(setPwdRes.status).toBe(200);

    const loginRes = await request(app)
      .post("/api/v1/auth/consultant/login")
      .send({ email: "ananya@test.in", password: "StrongPassword@123" });
    expect(loginRes.status).toBe(200);
    const ivcCookieToken = extractCookieValue(
      loginRes.headers["set-cookie"],
      SCOPED_COOKIES.CONSULTANT_ACCESS
    );
    expect(ivcCookieToken).toBeTruthy();
    const ivcRefreshToken = extractCookieValue(
      loginRes.headers["set-cookie"],
      SCOPED_COOKIES.CONSULTANT_REFRESH
    );
    expect(ivcRefreshToken).toBeTruthy();

    // Publish Consultant 1
    await request(app)
      .patch(`/api/v1/admin/consultants/${profile1Id}/profile`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ status: "PUBLISHED", publicVisible: true });

    // 4. Criterion 4: Assign official contact & verify 409 collision on second consultant
    const assignContact1 = await request(app)
      .patch(`/api/v1/admin/consultants/${profile1Id}/contact`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        officialPhone: "9810099887",
        officialEmail: "ananya.desk@i-vantage.in",
        contactPublicApproved: true,
        reason: "Primary Gurugram desk line",
      });
    expect(assignContact1.status).toBe(200);
    expect(assignContact1.body.data.contactHistory.length).toBe(1);

    const getContact1 = await request(app)
      .get(`/api/v1/admin/consultants/${profile1Id}/contact`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(getContact1.status).toBe(200);
    expect(getContact1.body.data.officialPhone).toBe("9810099887");
    expect(getContact1.body.data.contactHistory.length).toBe(1);

    const collisionRes = await request(app)
      .patch(`/api/v1/admin/consultants/${profile2Id}/contact`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        officialPhone: "9810099887",
        reason: "Should conflict",
      });
    expect(collisionRes.status).toBe(409);

    // 5. Criterion 5: Public Directory & Profile hide personal email/phone & show approved official contact
    const pubList = await request(app).get("/api/v1/consultants");
    expect(pubList.status).toBe(200);
    const jsonListStr = JSON.stringify(pubList.body.data);
    expect(jsonListStr).not.toContain("ananya@test.in");
    expect(jsonListStr).not.toContain("9820011223");
    expect(jsonListStr).toContain("9810099887");

    // Profile Enquiry CTA -> marketplace_leads attribution
    const enquiryRes = await request(app).post("/api/v1/marketplace-leads").send({
      consultantId: profile1Id,
      name: "Client Corporate",
      phone: "9900112233",
      message: "Need 20 seats in Cyber City",
      source: "general_enquiry",
    });
    expect(enquiryRes.status).toBe(201);
    const createdLead = await MarketplaceLead.findById(enquiryRes.body.data._id);
    expect(createdLead.assignedConsultantId).toBeNull();
    expect(createdLead.originalConsultantId).toBeNull();

    // 6. Criterion 7: Consultant Console notification bell + Revision workflow when PUBLISHED
    const notifRes = await request(app)
      .get("/api/v1/consultants/me/notifications")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcCookieToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(notifRes.body.data.notifications)).not.toContain(
      createdLead._id.toString()
    );

    const revSubmit = await request(app)
      .patch("/api/v1/consultants/me/profile")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcCookieToken}`)
      .send({ headline: "Updated Enterprise Managed Office Specialist" });
    expect(revSubmit.status).toBe(200);
    expect(revSubmit.body.data.queuedRevision).toBe(true);

    // Live public profile keeps old headline until Admin approves revision
    const preRevPublic = await request(app).get(`/api/v1/consultants/${profile1Slug}`);
    expect(preRevPublic.body.data.headline).toBe("Ananya Verma Workspace Consultant");

    const revApprove = await request(app)
      .patch(`/api/v1/admin/consultants/${profile1Id}/revision/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(revApprove.status).toBe(200);

    const postRevPublic = await request(app).get(`/api/v1/consultants/${profile1Slug}`);
    expect(postRevPublic.body.data.headline).toBe("Updated Enterprise Managed Office Specialist");

    // 7. Criterion 6: Suspend consultant -> immediately revokes JWT & hides public profile, /professionals intact
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/consultants/${profile1Id}/suspend`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ reason: "Compliance hold" });
    expect(suspendRes.status).toBe(200);

    const suspendedOverview = await request(app)
      .get("/api/v1/consultants/me/overview")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcCookieToken}`);
    expect([401, 403]).toContain(suspendedOverview.status);

    const suspendedRefresh = await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_REFRESH}=${ivcRefreshToken}`);
    expect([401, 403]).toContain(suspendedRefresh.status);

    const suspendedPublic = await request(app).get(`/api/v1/consultants/${profile1Slug}`);
    expect(suspendedPublic.status).toBe(404);

    // Existing /professionals route stays untouched & healthy
    const proOk = await request(app).get("/api/v1/professionals");
    expect(proOk.status).toBe(200);
  });
});
