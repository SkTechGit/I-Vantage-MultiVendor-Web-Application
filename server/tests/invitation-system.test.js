import request from "supertest";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mailCapture = vi.hoisted(() => ({
  messages: [],
  shouldFail: false,
  sendMail: vi.fn(async (message) => {
    mailCapture.messages.push(message);
    if (mailCapture.shouldFail) throw new Error("Mock SMTP unavailable");
    return {
      messageId: `invite-mock-${mailCapture.messages.length}`,
      accepted: [message.to],
      rejected: [],
    };
  }),
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: mailCapture.sendMail })),
  },
}));

import app from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./setup/testDb.js";
import Auth from "../src/modules/auth/auth.model.js";
import User from "../src/modules/users/user.model.js";
import AdminInvitation from "../src/modules/auth/admin-invitation.model.js";
import EmailDispatchLog from "../src/models/emailDispatchLog.model.js";
import { generateAccessToken } from "../src/utils/jwt.js";

const originalEnv = {
  smtpHost: process.env.SMTP_HOST,
  smtpPort: process.env.SMTP_PORT,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
  testDelivery: process.env.EMAIL_TEST_DELIVERY,
};

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

async function waitForInvitation(invitationId, predicate, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const invitation = await AdminInvitation.findById(invitationId).lean();
    if (invitation && predicate(invitation)) return invitation;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for invitation delivery state.");
}

async function createAdmin() {
  const admin = await Auth.create({
    fullName: "Invitation Admin",
    email: "invitation-admin@example.test",
    password: "TestAdmin!234",
    role: "super_admin",
    status: "active",
    isActive: true,
  });
  const token = generateAccessToken({
    id: admin._id,
    email: admin.email,
    role: admin.role,
    tokenVersion: admin.tokenVersion || 0,
  });
  return { admin, authorization: `Bearer ${token}` };
}

async function issueInvite(authorization, email, role = "user") {
  return request(app)
    .post("/api/v1/auth/team/invite")
    .set("Authorization", authorization)
    .send({ email, role });
}

function rawTokenFromInvite(response) {
  return new URL(response.body.data.inviteUrl).searchParams.get("token");
}

async function createAuthSession(email, role = "user") {
  const user = await Auth.create({
    fullName: "Existing Invitee",
    email,
    password: "ExistingUser!234",
    role,
    status: "active",
    isActive: true,
  });
  const token = generateAccessToken({
    id: user._id,
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion || 0,
  });
  return { user, authorization: `Bearer ${token}` };
}

describe("dynamic team invitation lifecycle", () => {
  let adminAuthorization;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    mailCapture.messages.length = 0;
    mailCapture.shouldFail = false;
    mailCapture.sendMail.mockClear();
    process.env.SMTP_HOST = "smtp.mock.invalid";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "info@i-vantage.in";
    process.env.SMTP_PASS = "mock-only-not-a-real-credential";
    process.env.SMTP_FROM = '"i-VANTAGE" <info@i-vantage.in>';
    process.env.EMAIL_TEST_DELIVERY = "true";
    ({ authorization: adminAuthorization } = await createAdmin());
  });

  afterAll(async () => {
    restoreEnv("SMTP_HOST", originalEnv.smtpHost);
    restoreEnv("SMTP_PORT", originalEnv.smtpPort);
    restoreEnv("SMTP_USER", originalEnv.smtpUser);
    restoreEnv("SMTP_PASS", originalEnv.smtpPass);
    restoreEnv("SMTP_FROM", originalEnv.smtpFrom);
    restoreEnv("EMAIL_TEST_DELIVERY", originalEnv.testDelivery);
    await stopTestDb();
  });

  it("exposes only the server-authorized, role-aware invitation options", async () => {
    const response = await request(app)
      .get("/api/v1/auth/team/invite-options")
      .set("Authorization", adminAuthorization);

    expect(response.status).toBe(200);
    expect(response.body.data.roles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: "super_admin" }),
        expect.objectContaining({ value: "vendor" }),
        expect.objectContaining({ value: "user" }),
        expect.objectContaining({ value: "professional" }),
      ])
    );
    expect(response.body.data.roles.some((role) => role.value === "consultant")).toBe(false);
  });

  it("persists the invite, sends the matching role email, and returns the one-time copy link", async () => {
    const response = await issueInvite(
      adminAuthorization,
      "New.Admin@example.test",
      "super_admin"
    );

    expect(response.status).toBe(201);
    expect(response.body.data.invitation).toMatchObject({
      email: "new.admin@example.test",
      role: "super_admin",
      deliveryStatus: "pending_send",
    });
    expect(response.body.data.inviteUrl).toContain("/invitation/accept?token=");

    const rawToken = rawTokenFromInvite(response);
    const invitation = await waitForInvitation(
      response.body.data.invitation._id,
      (record) => record.deliveryStatus === "sent"
    );
    expect(invitation.tokenHash).not.toBe(rawToken);
    expect(invitation.tokenHash).toHaveLength(64);
    expect(mailCapture.messages).toHaveLength(1);
    expect(mailCapture.messages[0].to).toBe("new.admin@example.test");
    expect(mailCapture.messages[0].subject).toMatch(/Super Administrator/);
    expect(mailCapture.messages[0].html).toContain(response.body.data.inviteUrl);
    expect(await EmailDispatchLog.countDocuments({ status: "sent" })).toBe(1);
  });

  it("does not silently downgrade unknown or client-injected roles to vendor", async () => {
    const response = await issueInvite(
      adminAuthorization,
      "role-tamper@example.test",
      "owner"
    );

    expect(response.status).toBe(400);
    expect(await AdminInvitation.countDocuments()).toBe(0);
  });

  it("allows invitations for existing accounts and smart-routes them to login", async () => {
    await createAuthSession("existing.member@example.test", "user");
    const created = await issueInvite(
      adminAuthorization,
      "existing.member@example.test",
      "super_admin"
    );
    expect(created.status).toBe(201);

    const validation = await request(app)
      .get(`/api/v1/auth/invitation/validate?token=${rawTokenFromInvite(created)}`);

    expect(validation.status).toBe(200);
    expect(validation.body.data).toMatchObject({
      valid: true,
      email: "existing.member@example.test",
      role: "super_admin",
      accountExists: true,
      actionRequired: "LOGIN",
    });
  });

  it("smart-routes a new invitee to role-specific signup and consumes the invite once", async () => {
    const created = await issueInvite(
      adminAuthorization,
      "new.vendor@example.test",
      "vendor"
    );
    const token = rawTokenFromInvite(created);
    const validation = await request(app)
      .get(`/api/v1/auth/invitation/validate?token=${token}`);

    expect(validation.status).toBe(200);
    expect(validation.body.data).toMatchObject({
      valid: true,
      email: "new.vendor@example.test",
      role: "vendor",
      accountExists: false,
      actionRequired: "SIGNUP",
    });

    const accepted = await request(app)
      .post("/api/v1/auth/invitation/register")
      .send({
        inviteToken: token,
        fullName: "New Vendor",
        phone: "9876543210",
        businessName: "North Workspace",
        password: "VendorPass!234",
      });

    expect(accepted.status).toBe(201);
    expect(accepted.body.data).toMatchObject({
      email: "new.vendor@example.test",
      role: "vendor",
      emailVerified: true,
    });
    expect(accepted.headers["set-cookie"].join(";")).toContain("iv_vendor_token=");
    expect(accepted.headers["set-cookie"].join(";")).not.toMatch(/iv_admin_token=[^;\s]+/);
    expect(await Auth.findOne({ email: "new.vendor@example.test" })).toMatchObject({
      role: "vendor",
      status: "active",
    });
    expect(await User.findOne({ email: "new.vendor@example.test" })).toMatchObject({
      role: "vendor",
      status: "active",
      businessName: "North Workspace",
    });
    expect(await AdminInvitation.findById(created.body.data.invitation._id)).toMatchObject({
      status: "accepted",
    });

    const replay = await request(app)
      .post("/api/v1/auth/invitation/register")
      .send({
        inviteToken: token,
        fullName: "New Vendor",
        phone: "9876543210",
        businessName: "North Workspace",
        password: "VendorPass!234",
      });
    expect(replay.status).toBe(409);
  });

  it("creates a super-admin account from the invitation without vendor-only fields", async () => {
    const created = await issueInvite(
      adminAuthorization,
      "new.admin@example.test",
      "super_admin"
    );
    const token = rawTokenFromInvite(created);

    const accepted = await request(app)
      .post("/api/v1/auth/invitation/register")
      .send({
        inviteToken: token,
        fullName: "New Administrator",
        password: "AdminPass!234",
      });

    expect(accepted.status).toBe(201);
    expect(accepted.body.data).toMatchObject({
      email: "new.admin@example.test",
      role: "super_admin",
      emailVerified: true,
    });
    expect(accepted.headers["set-cookie"].join(";")).toContain("iv_admin_token=");
    expect(await Auth.findOne({ email: "new.admin@example.test" })).toMatchObject({
      role: "super_admin",
      status: "active",
    });
    expect(await User.findOne({ email: "new.admin@example.test" })).toMatchObject({
      role: "super_admin",
      status: "active",
    });
  });

  it("lets a matching existing session accept and updates both account records transactionally", async () => {
    const existing = await createAuthSession("existing.user@example.test", "user");
    const marketplaceUser = await User.create({
      name: existing.user.fullName,
      email: existing.user.email,
      passwordHash: existing.user.password,
      role: "user",
      status: "active",
    });
    const created = await issueInvite(
      adminAuthorization,
      existing.user.email,
      "super_admin"
    );

    const accepted = await request(app)
      .post("/api/v1/auth/invitation/accept")
      .set("Authorization", existing.authorization)
      .send({ inviteToken: rawTokenFromInvite(created) });

    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toMatchObject({
      email: existing.user.email,
      role: "super_admin",
    });
    expect(accepted.headers["set-cookie"].join(";")).toContain("iv_admin_token=");
    expect(await Auth.findById(existing.user._id)).toMatchObject({
      role: "super_admin",
      status: "active",
    });
    expect(await User.findById(marketplaceUser._id)).toMatchObject({
      role: "super_admin",
      status: "active",
    });
  });

  it("rejects a logged-in account with a different email without consuming the invite", async () => {
    const other = await createAuthSession("wrong.account@example.test", "user");
    const created = await issueInvite(
      adminAuthorization,
      "intended.recipient@example.test",
      "super_admin"
    );

    const accepted = await request(app)
      .post("/api/v1/auth/invitation/accept")
      .set("Authorization", other.authorization)
      .send({ inviteToken: rawTokenFromInvite(created) });

    expect(accepted.status).toBe(403);
    expect(accepted.body.message).toMatch(/different email|email.*invitation/i);
    expect(await AdminInvitation.findById(created.body.data.invitation._id)).toMatchObject({
      status: "pending",
    });
  });

  it("keeps consultant accounts outside the general team invitation flow", async () => {
    const consultant = await User.create({
      name: "Independent Consultant",
      email: "consultant.invitee@example.test",
      passwordHash: await bcrypt.hash("ConsultantPass!234", 10),
      role: "consultant",
      status: "active",
    });
    const consultantToken = generateAccessToken({
      id: consultant._id,
      email: consultant.email,
      role: consultant.role,
      tokenVersion: consultant.tokenVersion || 0,
    });
    const created = await issueInvite(
      adminAuthorization,
      consultant.email,
      "super_admin"
    );
    const token = rawTokenFromInvite(created);

    const validation = await request(app)
      .get(`/api/v1/auth/invitation/validate?token=${token}`)
      .set("Authorization", `Bearer ${consultantToken}`);
    expect(validation.status).toBe(200);
    expect(validation.body.data).toMatchObject({
      accountIssue: "CONSULTANT_ACCOUNT",
      actionRequired: "CONTACT_ADMIN",
    });

    const acceptance = await request(app)
      .post("/api/v1/auth/invitation/accept")
      .set("Authorization", `Bearer ${consultantToken}`)
      .send({ inviteToken: token });
    expect(acceptance.status).toBe(409);
    expect(await User.findById(consultant._id)).toMatchObject({ role: "consultant" });
    expect(await AdminInvitation.findById(created.body.data.invitation._id)).toMatchObject({
      status: "pending",
    });
  });

  it("allows only one concurrent accept and leaves no partially assigned role", async () => {
    const existing = await createAuthSession("race.invitee@example.test", "user");
    const created = await issueInvite(
      adminAuthorization,
      existing.user.email,
      "super_admin"
    );
    const token = rawTokenFromInvite(created);
    const accept = () => request(app)
      .post("/api/v1/auth/invitation/accept")
      .set("Authorization", existing.authorization)
      .send({ inviteToken: token });

    const results = await Promise.all([accept(), accept()]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(await AdminInvitation.findById(created.body.data.invitation._id)).toMatchObject({
      status: "accepted",
    });
    expect(await Auth.findById(existing.user._id)).toMatchObject({
      role: "super_admin",
      status: "active",
    });
  });

  it("shows failed delivery and retry rotates the one-time token", async () => {
    mailCapture.shouldFail = true;
    const created = await issueInvite(
      adminAuthorization,
      "retry.invitee@example.test",
      "user"
    );
    const oldToken = rawTokenFromInvite(created);
    await waitForInvitation(
      created.body.data.invitation._id,
      (record) => record.deliveryStatus === "failed"
    );

    const listed = await request(app)
      .get("/api/v1/auth/team/invitations")
      .set("Authorization", adminAuthorization);
    expect(listed.status).toBe(200);
    expect(listed.body.data[0]).toMatchObject({
      deliveryStatus: "failed",
      lastDeliveryError: expect.stringContaining("Mock SMTP unavailable"),
    });
    expect(listed.body.data[0].tokenHash).toBeUndefined();
    expect(listed.body.data[0].rawToken).toBeUndefined();

    mailCapture.shouldFail = false;
    const retried = await request(app)
      .post(`/api/v1/auth/team/invitations/${created.body.data.invitation._id}/resend`)
      .set("Authorization", adminAuthorization);

    expect(retried.status).toBe(200);
    const newToken = rawTokenFromInvite(retried);
    expect(newToken).not.toBe(oldToken);
    await waitForInvitation(
      created.body.data.invitation._id,
      (record) => record.deliveryStatus === "sent"
    );

    const oldTokenCheck = await request(app)
      .get(`/api/v1/auth/invitation/validate?token=${oldToken}`);
    const newTokenCheck = await request(app)
      .get(`/api/v1/auth/invitation/validate?token=${newToken}`);
    expect(oldTokenCheck.status).toBe(404);
    expect(newTokenCheck.status).toBe(200);
    expect(await EmailDispatchLog.countDocuments({ eventKey: /admin_invitation/ })).toBeGreaterThan(1);
  });

  it("includes every authorized account in Team Members while deduplicating email identities", async () => {
    await createAuthSession("team.admin.member@example.test", "super_admin");
    const userRecord = await User.create({
      name: "Marketplace Only User",
      email: "team.marketplace.member@example.test",
      passwordHash: await bcrypt.hash("MarketplacePass!234", 10),
      role: "vendor",
      status: "active",
    });
    await Auth.create({
      fullName: "Marketplace Only User",
      email: userRecord.email,
      password: userRecord.passwordHash,
      role: "vendor",
      status: "active",
      isActive: true,
    });

    const response = await request(app)
      .get("/api/v1/auth/team/members")
      .set("Authorization", adminAuthorization);

    expect(response.status).toBe(200);
    expect(response.body.data.map((member) => member.email)).toEqual(
      expect.arrayContaining([
        "invitation-admin@example.test",
        "team.admin.member@example.test",
        "team.marketplace.member@example.test",
      ])
    );
    expect(response.body.data.filter((member) => member.email === userRecord.email)).toHaveLength(1);
  });

  it("cancels pending_send on revoke and reconciles legacy/stale invitations when listing", async () => {
    const adminDoc = await Auth.findOne({ email: "invitation-admin@example.test" });
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pastExpiry = new Date(Date.now() - 60 * 60 * 1000);

    const oldRevoked = await AdminInvitation.create({
      email: "legacy.revoked@example.test",
      role: "vendor",
      tokenHash: "hash-legacy-revoked-001",
      invitedBy: adminDoc._id,
      expiresAt: futureExpiry,
      status: "revoked",
      deliveryStatus: "pending_send",
      createdAt: threeHoursAgo,
      updatedAt: threeHoursAgo,
    });

    const oldExpired = await AdminInvitation.create({
      email: "legacy.expired@example.test",
      role: "super_admin",
      tokenHash: "hash-legacy-expired-002",
      invitedBy: adminDoc._id,
      expiresAt: pastExpiry,
      status: "pending",
      createdAt: threeHoursAgo,
      updatedAt: threeHoursAgo,
    });
    await AdminInvitation.updateOne(
      { _id: oldExpired._id },
      { $unset: { deliveryStatus: 1 } }
    );

    const stalledPending = await AdminInvitation.create({
      email: "stalled.pending@example.test",
      role: "professional",
      tokenHash: "hash-stalled-pending-003",
      invitedBy: adminDoc._id,
      expiresAt: futureExpiry,
      status: "pending",
      deliveryStatus: "pending_send",
      createdAt: threeHoursAgo,
      updatedAt: threeHoursAgo,
    });
    await AdminInvitation.collection.updateOne(
      { _id: stalledPending._id },
      { $set: { createdAt: threeHoursAgo, updatedAt: threeHoursAgo } }
    );

    // Trigger explicit revoke on an active pending_send invite
    const createdToRevoke = await issueInvite(
      adminAuthorization,
      "instant.revoke@example.test",
      "user"
    );
    const revokeResponse = await request(app)
      .post(`/api/v1/auth/team/invitations/${createdToRevoke.body.data.invitation._id}/revoke`)
      .set("Authorization", adminAuthorization);
    expect(revokeResponse.status).toBe(200);
    expect(revokeResponse.body.data).toMatchObject({
      status: "revoked",
      deliveryStatus: "cancelled",
    });

    // Listing reconciles all legacy / stalled rows in DB and response
    const listed = await request(app)
      .get("/api/v1/auth/team/invitations")
      .set("Authorization", adminAuthorization);
    expect(listed.status).toBe(200);

    const byEmail = new Map(listed.body.data.map((item) => [item.email, item]));
    expect(byEmail.get("legacy.revoked@example.test")).toMatchObject({
      status: "revoked",
      deliveryStatus: "cancelled",
    });
    expect(byEmail.get("legacy.expired@example.test")).toMatchObject({
      status: "expired",
      deliveryStatus: "cancelled",
    });
    expect(byEmail.get("stalled.pending@example.test")).toMatchObject({
      status: "pending",
      deliveryStatus: "failed",
      lastDeliveryError: expect.stringContaining("timed out"),
    });

    expect(await AdminInvitation.findById(oldRevoked._id)).toMatchObject({
      deliveryStatus: "cancelled",
    });
    expect(await AdminInvitation.findById(stalledPending._id)).toMatchObject({
      deliveryStatus: "failed",
    });
  });
});
