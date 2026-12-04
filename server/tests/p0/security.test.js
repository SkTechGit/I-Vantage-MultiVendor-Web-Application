import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import RateLimit from "../../src/models/rateLimit.model.js";
import EmailDispatchLog from "../../src/models/emailDispatchLog.model.js";
import realtimeHub from "../../src/modules/realtime/realtime.hub.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";
import { requirePermission } from "../../src/modules/auth/auth.middleware.js";
import { authRateLimiter } from "../../src/middlewares/rateLimit.middleware.js";
import { recordAuditLog } from "../../src/utils/auditLogger.js";
import { sendIdempotentEmail } from "../../src/utils/email.js";
import { hasValidDocumentSignature } from "../../src/middlewares/upload.middleware.js";
import {
  createNotification,
  getNotifications,
} from "../../src/modules/notifications/notification.service.js";

describe("P0 Security Hardening Suite", () => {
  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("F-01: rejects unauthenticated / invalid-key /disallowed-event POST /realtime/broadcast and accepts valid key", async () => {
    const noKeyRes = await request(app)
      .post("/api/v1/realtime/broadcast")
      .send({ channel: "listings", type: "CACHE_INVALIDATE", payload: {} });
    expect(noKeyRes.status).toBe(403);

    const badKeyRes = await request(app)
      .post("/api/v1/realtime/broadcast")
      .set("x-internal-service-key", "wrong-key")
      .send({ channel: "listings", type: "CACHE_INVALIDATE", payload: {} });
    expect(badKeyRes.status).toBe(403);

    const badEventRes = await request(app)
      .post("/api/v1/realtime/broadcast")
      .set("x-internal-service-key", process.env.INTERNAL_SERVICE_KEY)
      .send({ channel: "listings", type: "ARBITRARY_CUSTOM_EVENT", payload: {} });
    expect(badEventRes.status).toBe(400);

    const okRes = await request(app)
      .post("/api/v1/realtime/broadcast")
      .set("x-internal-service-key", process.env.INTERNAL_SERVICE_KEY)
      .send({ channel: "listings", type: "CACHE_INVALIDATE", payload: { scope: "spaces" } });
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
  });

  it("F-03: restricts anonymous SSE/poll to explicit public listings channel and isolates user-targeted events", async () => {
    const guestWildcard = await request(app).get("/api/v1/realtime/poll?channels=*");
    expect(guestWildcard.status).toBe(401);

    const guestPrivate = await request(app).get("/api/v1/realtime/poll?channels=leads");
    expect(guestPrivate.status).toBe(401);

    const guestStreamWildcard = await request(app).get("/api/v1/realtime/stream?channels=*");
    expect(guestStreamWildcard.status).toBe(401);

    const guestPublicListings = await request(app).get("/api/v1/realtime/poll?channels=listings&since=0");
    expect(guestPublicListings.status).toBe(200);
    expect(guestPublicListings.body.success).toBe(true);

    const consultantA = await User.create({
      name: "Consultant Alpha",
      email: "alpha@ivc.test",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });
    const consultantB = await User.create({
      name: "Consultant Beta",
      email: "beta@ivc.test",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });

    const tokenA = generateAccessToken({
      id: consultantA._id.toString(),
      email: consultantA.email,
      role: "consultant",
      tokenVersion: 0,
    });

    realtimeHub.broadcastToUser(consultantB._id.toString(), "leads", "NEW_LEAD", {
      leadId: "secret-b-lead",
    });
    realtimeHub.broadcastToRoles(["super_admin"], "leads", "NEW_LEAD", {
      leadId: "secret-admin-lead",
    });
    realtimeHub.broadcastToUser(consultantA._id.toString(), "leads", "NEW_LEAD", {
      leadId: "visible-a-lead",
    });

    const pollA = await request(app)
      .get("/api/v1/realtime/poll?channels=leads&since=0")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`);

    expect(pollA.status).toBe(200);
    const leadIds = pollA.body.events.map((e) => e.payload?.leadId);
    expect(leadIds).toContain("visible-a-lead");
    expect(leadIds).not.toContain("secret-b-lead");
    expect(leadIds).not.toContain("secret-admin-lead");
  });

  it("F-02: strips privileged fields on vendor listing create and patch", async () => {
    const vendor = await User.create({
      name: "Vendor One",
      businessName: "WorkHub Cowork",
      email: "vendor1@test.in",
      passwordHash: "hash",
      role: "vendor",
      status: "active",
    });

    const token = generateAccessToken({
      id: vendor._id.toString(),
      email: vendor.email,
      role: "vendor",
      tokenVersion: 0,
    });

    const fakeAdminId = new mongoose.Types.ObjectId().toString();
    const fakePropId = new mongoose.Types.ObjectId().toString();
    const categoryId = new mongoose.Types.ObjectId().toString();

    const createRes = await request(app)
      .post("/api/v1/vendor/listings")
      .set("x-portal", "vendor")
      .set("Cookie", `${SCOPED_COOKIES.VENDOR_ACCESS}=${token}`)
      .send({
        title: "DLF Cyber City Workspace",
        description: "Premium coworking space in Gurugram Cyber City.",
        categoryId,
        location: {
          city: "gurugram",
          area: "Cyber City",
          address: "Tower B, DLF Cyber City",
        },
        pricing: { basePrice: 12000, currency: "INR", unit: "per-seat" },
        status: "approved",
        isLive: true,
        slug: "hijacked-admin-slug",
        approvedBy: fakeAdminId,
        propertyId: fakePropId,
        effectiveConsultantId: fakeAdminId,
      });

    expect(createRes.status).toBe(201);
    const createdDoc = await Listing.findById(createRes.body.data._id);
    expect(createdDoc.status).toBe("pending_review");
    expect(createdDoc.isLive).toBe(false);
    expect(createdDoc.slug).not.toBe("hijacked-admin-slug");
    expect(createdDoc.approvedBy).toBeUndefined();
    expect(createdDoc.propertyId).toBeNull();
    expect(createdDoc.effectiveConsultantId).toBeNull();

    const patchRes = await request(app)
      .patch(`/api/v1/vendor/listings/${createdDoc._id}`)
      .set("x-portal", "vendor")
      .set("Cookie", `${SCOPED_COOKIES.VENDOR_ACCESS}=${token}`)
      .send({
        title: "DLF Cyber City Updated Space",
        status: "approved",
        isLive: true,
        slug: "hijacked-patch-slug",
        propertyId: fakePropId,
      });

    expect(patchRes.status).toBe(200);
    const updatedDoc = await Listing.findById(createdDoc._id);
    expect(updatedDoc.title).toBe("DLF Cyber City Updated Space");
    expect(updatedDoc.status).toBe("pending_review");
    expect(updatedDoc.isLive).toBe(false);
    expect(updatedDoc.slug).toBe(createdDoc.slug);
    expect(updatedDoc.propertyId).toBeNull();
  });

  it("F-04 & F-05: public listings strip private vendor email and safely escape regex metacharacters", async () => {
    const vendor = await User.create({
      name: "Secret Owner",
      businessName: "Public Brand Spaces",
      email: "private-vendor-secret@example.com",
      passwordHash: "hash",
      role: "vendor",
      status: "active",
    });

    const listing = await Listing.create({
      title: "Sohna Road Business Hub",
      slug: "sohna-road-business-hub",
      description: "Clean serviced offices on Sohna Road.",
      categoryId: new mongoose.Types.ObjectId(),
      vendorId: vendor._id,
      location: {
        city: "gurugram",
        area: "Sohna Road",
        address: "Welldone Tech Park",
      },
      pricing: { basePrice: 8000, currency: "INR", unit: "per-seat" },
      status: "approved",
      isLive: true,
    });

    const listRes = await request(app).get("/api/v1/listings");
    expect(listRes.status).toBe(200);
    expect(JSON.stringify(listRes.body)).not.toContain("private-vendor-secret@example.com");
    expect(listRes.body.data[0].vendorId.email).toBeUndefined();

    const detailRes = await request(app).get(`/api/v1/listings/${listing.slug}`);
    expect(detailRes.status).toBe(200);
    expect(JSON.stringify(detailRes.body)).not.toContain("private-vendor-secret@example.com");
    expect(detailRes.body.data.vendorId.email).toBeUndefined();

    const regexAttackRes = await request(app)
      .get("/api/v1/listings")
      .query({ search: "(((unclosed[regex**+?^", city: "guru[gram(" });
    expect(regexAttackRes.status).toBe(200);
    expect(regexAttackRes.body.success).toBe(true);
    expect(Array.isArray(regexAttackRes.body.data)).toBe(true);
  });

  it("F-06: authRateLimiter persists TTL rate counters in MongoDB and enforces 429", async () => {
    const miniApp = express();
    miniApp.use(express.json());
    miniApp.post("/limited", authRateLimiter(2, 60_000, "test_rl"), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const first = await request(miniApp).post("/limited").send({ phone: "+91 98765 43210" });
    expect(first.status).toBe(200);

    const second = await request(miniApp).post("/limited").send({ phone: "+91 98765 43210" });
    expect(second.status).toBe(200);

    const third = await request(miniApp).post("/limited").send({ phone: "+91 98765 43210" });
    expect(third.status).toBe(429);

    const storedCounters = await RateLimit.find({ key: { $regex: /^test_rl:/ } });
    expect(storedCounters.length).toBeGreaterThanOrEqual(2);
  });

  it("F-06: atomically starts a fresh rate window after the stored counter expires", async () => {
    const miniApp = express();
    miniApp.post("/limited", authRateLimiter(2, 60_000, "expired_rl"), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const first = await request(miniApp).post("/limited").send({});
    expect(first.status).toBe(200);

    const counter = await RateLimit.findOne({ key: { $regex: /^expired_rl:ip:/ } });
    expect(counter).not.toBeNull();
    await RateLimit.updateOne(
      { _id: counter._id },
      { $set: { count: 9, expiresAt: new Date(Date.now() - 1_000) } }
    );

    const nextWindowRequest = await request(miniApp).post("/limited").send({});
    expect(nextWindowRequest.status).toBe(200);

    const refreshed = await RateLimit.findById(counter._id).lean();
    expect(refreshed.count).toBe(1);
    expect(refreshed.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("reports process liveness separately from MongoDB readiness", async () => {
    const live = await request(app).get("/health/live");
    const ready = await request(app).get("/health/ready");

    expect(live.status).toBe(200);
    expect(live.body).toEqual({ status: "ok" });
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({ status: "ready", database: "connected" });
  });

  it("F-08: requirePermission blocks unauthorized staff, permits granted staff and super_admin", async () => {
    const miniApp = express();
    miniApp.get(
      "/assign-property",
      (req, _res, next) => {
        req.user = req.headers["x-test-user"]
          ? JSON.parse(String(req.headers["x-test-user"]))
          : null;
        next();
      },
      requirePermission("property:assign"),
      (_req, res) => res.status(200).json({ ok: true })
    );

    const deniedStaff = await request(miniApp)
      .get("/assign-property")
      .set(
        "x-test-user",
        JSON.stringify({ _id: "u1", role: "user", permissions: ["consultant:review"] })
      );
    expect(deniedStaff.status).toBe(403);

    const allowedStaff = await request(miniApp)
      .get("/assign-property")
      .set(
        "x-test-user",
        JSON.stringify({ _id: "u2", role: "user", permissions: ["property:assign"] })
      );
    expect(allowedStaff.status).toBe(200);

    const superAdmin = await request(miniApp)
      .get("/assign-property")
      .set("x-test-user", JSON.stringify({ _id: "sa", role: "super_admin", permissions: [] }));
    expect(superAdmin.status).toBe(200);
  });

  it("F-09: recordAuditLog accepts expanded i-VC action enums and throws on invalid action in test mode", async () => {
    const admin = await Auth.create({
      fullName: "Super Admin",
      email: "sa-audit@i-vantage.in",
      password: "Password@123!",
      role: "super_admin",
      status: "active",
      isActive: true,
    });

    const entry = await recordAuditLog({
      action: "consultant_approved",
      portal: "admin_portal",
      performedBy: admin._id,
      metadata: { refNo: "IVC-2026-000001" },
    });
    expect(entry).toBeTruthy();
    expect(entry.action).toBe("consultant_approved");

    await expect(
      recordAuditLog({
        action: "totally_nonexistent_enum_action",
        portal: "admin_portal",
        performedBy: admin._id,
      })
    ).rejects.toThrow();
  });

  it("F-16: rejects > 50kb JSON payloads on strict public lead submission route", async () => {
    const oversizedPayload = {
      name: "Heavy Payload",
      phone: "9876543210",
      notes: "A".repeat(65_000),
    };
    const res = await request(app).post("/api/v1/marketplace-leads").send(oversizedPayload);
    expect(res.status).toBe(413);
  });

  it("Idempotent Email Retry: delivers strictly once per event+recipient across failed retries", async () => {
    let transportCalls = 0;
    const flakySend = async () => {
      transportCalls += 1;
      if (transportCalls < 3) {
        return { sent: false, error: "Temporary SMTP error" };
      }
      return { sent: true, messageId: "msg-retry-ok" };
    };

    const firstRun = await sendIdempotentEmail({
      eventKey: "app_verify:IVC-2026-000001",
      recipient: "Consultant@Example.com",
      subject: "Verify your i-VC email",
      html: "<p>Verify</p>",
      maxAttempts: 3,
      baseDelayMs: 5,
      sendFn: flakySend,
    });

    expect(firstRun.sent).toBe(true);
    expect(firstRun.deduplicated).toBe(false);
    expect(transportCalls).toBe(3);

    const logDoc = await EmailDispatchLog.findOne({
      idempotencyKey: "app_verify:IVC-2026-000001::consultant@example.com",
    });
    expect(logDoc.status).toBe("sent");
    expect(logDoc.attempts).toBe(3);

    const replayRun = await sendIdempotentEmail({
      eventKey: "app_verify:IVC-2026-000001",
      recipient: "consultant@example.com",
      subject: "Verify your i-VC email",
      html: "<p>Verify</p>",
      maxAttempts: 3,
      baseDelayMs: 5,
      sendFn: flakySend,
    });

    expect(replayRun.sent).toBe(true);
    expect(replayRun.deduplicated).toBe(true);
    expect(transportCalls).toBe(3);
  });

  it("F-07: blocks wildcard preview/tunnel CORS origins in production while allowing i-vantage.in", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const blockedRes = await request(app)
        .get("/")
        .set("Origin", "https://preview-branch.vercel.app");
      expect(blockedRes.headers["access-control-allow-origin"]).toBeUndefined();

      const allowedRes = await request(app)
        .get("/")
        .set("Origin", "https://i-vantage.in");
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.headers["access-control-allow-origin"]).toBe("https://i-vantage.in");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it("F-13: verifies document magic-byte signatures and rejects spoofed extensions", () => {
    expect(
      hasValidDocumentSignature(Buffer.from("%PDF-1.7\n..."), "application/pdf")
    ).toBe(true);
    expect(
      hasValidDocumentSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), "image/png")
    ).toBe(true);
    expect(
      hasValidDocumentSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")
    ).toBe(true);

    // Spoofed script or HTML pretending to be PDF or PNG
    expect(
      hasValidDocumentSignature(Buffer.from("<script>alert(1)</script>"), "application/pdf")
    ).toBe(false);
    expect(
      hasValidDocumentSignature(Buffer.from("MZ\x90\x00executable"), "image/png")
    ).toBe(false);
  });

  it("Notification Scoping: isolates consultant notifications per recipientId and separate from admin audience", async () => {
    const consultantAId = new mongoose.Types.ObjectId();
    const consultantBId = new mongoose.Types.ObjectId();

    await createNotification({
      title: "Admin Ops Alert",
      message: "Admin review pending.",
      audience: "admin",
      recipientId: null,
    });
    await createNotification({
      title: "Lead Assigned A",
      message: "Private notification for consultant A.",
      audience: "consultant",
      recipientId: consultantAId,
      category: "lead",
    });
    await createNotification({
      title: "Lead Assigned B",
      message: "Private notification for consultant B.",
      audience: "consultant",
      recipientId: consultantBId,
      category: "lead",
    });

    const feedA = await getNotifications({
      audience: "consultant",
      recipientId: consultantAId,
    });
    expect(feedA.notifications.length).toBe(1);
    expect(feedA.notifications[0].title).toBe("Lead Assigned A");
    expect(feedA.unreadCount).toBe(1);

    const feedB = await getNotifications({
      audience: "consultant",
      recipientId: consultantBId,
    });
    expect(feedB.notifications.length).toBe(1);
    expect(feedB.notifications[0].title).toBe("Lead Assigned B");

    const adminFeed = await getNotifications({ audience: "admin" });
    expect(adminFeed.notifications.some((n) => n.audience !== "admin")).toBe(false);
  });
});
