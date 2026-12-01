/**
 * tests/p4/lead-routing.test.js — Phase 4
 *
 * Tests:
 *  1. Two-source routing: listingId → marketplace_enquiry
 *  2. Two-source routing: no listingId → general_enquiry
 *  3. Client consultant IDs are ignored for general enquiries
 *  4. 24-hour dedupe merge (same phone + listing)
 *  5. Isolation REST: Consultant A cannot read Consultant B's leads
 *  6. SuperAdmin assign/reassign/unassign
 *  7. Consultant status transitions + firstResponseAt
 *  8. Consultant adds follow-up + visit
 *  9. SLA monitor sets correct slaStage
 */

import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import MarketplaceLead from "../../src/modules/marketplace-leads/lead.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import ConsultantProfile from "../../src/modules/consultants/consultantProfile.model.js";
import MarketplaceCategory from "../../src/modules/marketplace-categories/category.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";
import { runSlaMonitor } from "../../src/jobs/slaMonitor.js";
import realtimeHub from "../../src/modules/realtime/realtime.hub.js";
import Notification from "../../src/modules/notifications/notification.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import { createEnquiry } from "../../src/modules/marketplace-leads/leadRouting.service.js";
import EmailDispatchLog from "../../src/models/emailDispatchLog.model.js";
import * as emailUtils from "../../src/utils/email.js";
import { sendIdempotentEmail } from "../../src/utils/email.js";
import { addBusinessMinutes } from "../../src/modules/marketplace-leads/leadRouting.service.js";

describe("Phase 4: Two-Source Lead Routing & SLA Monitor", () => {
  let superAdmin, adminToken;
  let consultantA, tokenA;
  let consultantB, tokenB;
  let category, listing;

  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    // Super Admin
    superAdmin = await Auth.create({
      fullName: "Super Admin P4",
      email: "superadmin-p4@i-vantage.in",
      password: "Password@123!",
      role: "super_admin",
      status: "active",
      isActive: true,
    });
    adminToken = generateAccessToken({
      id: superAdmin._id.toString(),
      email: superAdmin.email,
      role: "super_admin",
      tokenVersion: 0,
    });

    // Consultant A
    consultantA = await User.create({
      name: "Consultant Alpha P4",
      email: "alpha-p4@i-vantage.in",
      phone: "9811200001",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });
    tokenA = generateAccessToken({
      id: consultantA._id.toString(),
      email: consultantA.email,
      role: "consultant",
      tokenVersion: 0,
    });

    // Consultant B
    consultantB = await User.create({
      name: "Consultant Beta P4",
      email: "beta-p4@i-vantage.in",
      phone: "9811200002",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });
    tokenB = generateAccessToken({
      id: consultantB._id.toString(),
      email: consultantB.email,
      role: "consultant",
      tokenVersion: 0,
    });

    // Category + Listing
    category = await MarketplaceCategory.create({
      name: "Coworking",
      slug: "coworking",
      isActive: true,
    });
    listing = await Listing.create({
      title: "Test Coworking Space P4",
      slug: "test-coworking-p4",
      categoryId: category._id,
      status: "approved",
      isLive: true,
      consultantOverrideId: consultantA._id,
      location: { address: "123 MG Road", area: "MG Road", city: "bengaluru", state: "Karnataka" },
      pricing: { basePrice: 5000 },
      description: "Test space for P4",
      capacity: 10,
    });
  });

  /* ====== Test 1: Listing path → marketplace_enquiry ====== */
  it("T1: listingId path → marketplace_enquiry, assignedConsultantId set", async () => {
    const res = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        listingId: listing._id.toString(),
        name: "Ravi Sharma",
        phone: "9988776655",
        email: "ravi@test.com",
        message: "Looking for 10 seats",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const lead = await MarketplaceLead.findById(res.body.data._id);
    expect(lead).toBeTruthy();
    expect(lead.source).toBe("marketplace_enquiry");
    expect(lead.listingId?.toString()).toBe(listing._id.toString());
    expect(lead.assignedConsultantId?.toString()).toBe(consultantA._id.toString());
    expect(lead.originalConsultantId?.toString()).toBe(consultantA._id.toString());
    expect(lead.phoneNorm).toBe("9988776655");
    expect(lead.status).toBe("new");
    expect(lead.slaDueAt).toBeTruthy();
    const consultantEvent = realtimeHub.eventHistory.find(
      (event) => event.channel === "leads" && event.payload.leadId === lead._id.toString(),
    );
    expect(consultantEvent).toBeTruthy();
    expect(Object.keys(consultantEvent.payload).sort()).toEqual(["leadId", "timestamp"]);
  });

  /* ====== Test 2: No listingId → general_enquiry, pool ====== */
  it("T2: no listingId → general_enquiry, assignedConsultantId null", async () => {
    const res = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        name: "Priya Nair",
        phone: "9123456789",
        message: "General workspace enquiry",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const lead = await MarketplaceLead.findById(res.body.data._id);
    expect(lead.source).toBe("general_enquiry");
    expect(lead.assignedConsultantId).toBeNull();
    expect(lead.status).toBe("new");
  });

  it("T2a: caller-supplied source and listing details cannot forge assignment or source", async () => {
    const res = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        name: "Tampered Enquiry",
        phone: "9000011112",
        source: "marketplace_enquiry",
        listingTitle: "Forged Listing",
        spaceTitle: "Forged Listing",
        spaceLocation: "Forged Location",
        consultantId: consultantA._id.toString(),
        assignedConsultantId: consultantA._id.toString(),
        originalConsultantId: consultantA._id.toString(),
        status: "booking_confirmed",
        isLive: true,
        slug: "client-controlled-slug",
      });
    expect(res.status).toBe(201);
    const lead = await MarketplaceLead.findById(res.body.data._id);
    expect(lead.source).toBe("general_enquiry");
    expect(lead.assignedConsultantId).toBeNull();
    expect(lead.spaceTitle).toBe("Workspace Enquiry");
    expect(lead.spaceLocation).toBe("");
    expect(lead.originalConsultantId).toBeNull();
    expect(lead.status).toBe("new");
    expect(lead.isLive).toBeUndefined();
    expect(lead.slug).toBeUndefined();
  });

  /* ====== Test 3: Client consultant IDs are ignored ====== */
  it("T3: consultantId on a profile CTA cannot bypass general-enquiry pool routing", async () => {
    await ConsultantProfile.create({
      userId: consultantA._id,
      slug: "alpha-p4",
      fullName: "Consultant Alpha P4",
      status: "PUBLISHED",
      publicVisible: true,
      city: "Mumbai",
      experienceYears: 3,
      specializations: ["Office Space"],
    });

    const res = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        consultantId: consultantA._id.toString(),
        name: "Deepak Verma",
        phone: "9000011111",
        message: "Reached via profile",
      });

    expect(res.status).toBe(201);
    const lead = await MarketplaceLead.findById(res.body.data._id);
    expect(lead.source).toBe("general_enquiry");
    expect(lead.assignedConsultantId).toBeNull();
    expect(lead.originalConsultantId).toBeNull();
    expect(lead.spaceTitle).toBe("Workspace Enquiry");
  });

  /* ====== Test 4: 24-hour dedupe merge ====== */
  it("T4: same phone + listingId within 24h → dedupe merge, no duplicate", async () => {
    // First submission
    const r1 = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        listingId: listing._id.toString(),
        name: "Anita Roy",
        phone: "9898989898",
        message: "First enquiry",
      });
    expect(r1.status).toBe(201);

    // Second submission — same phone + same listing within 24h
    const r2 = await request(app)
      .post("/api/v1/marketplace-leads")
      .send({
        listingId: listing._id.toString(),
        name: "Anita Roy",
        phone: "9898989898",
        message: "Follow-up enquiry",
      });
    expect(r2.status).toBe(201);

    // Should still be just 1 lead document
    const count = await MarketplaceLead.countDocuments({ phoneNorm: "9898989898" });
    expect(count).toBe(1);

    // The merged lead should have a note with the second message
    const lead = await MarketplaceLead.findById(r1.body.data._id);
    const hasDedupeNote = lead.notes.some((n) => n.text.includes("Follow-up enquiry"));
    expect(hasDedupeNote).toBe(true);
  });

  /* ====== Test 5: Isolation — Consultant A cannot read Consultant B's leads ====== */
  it("T5: REST lead and activity access is isolated by assigned consultant", async () => {
    // Create a lead assigned to B
    const leadB = await MarketplaceLead.create({
      name: "Lead for B",
      phone: "9777000001",
      phoneNorm: "9777000001",
      source: "general_enquiry",
      status: "new",
      assignedConsultantId: consultantB._id,
      originalConsultantId: consultantB._id,
      slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      slaStage: "ok",
    });

    // A tries to get B's lead by ID
    const res = await request(app)
      .get(`/api/v1/consultants/me/leads/${leadB._id}`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`]);

    expect(res.status).toBe(404);

    const updateRes = await request(app)
      .patch(`/api/v1/consultants/me/leads/${leadB._id}`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({ status: "contacted" });
    const followUpRes = await request(app)
      .post(`/api/v1/consultants/me/leads/${leadB._id}/followups`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({ scheduledAt: new Date(Date.now() + 60_000).toISOString() });
    const visitRes = await request(app)
      .post(`/api/v1/consultants/me/leads/${leadB._id}/visits`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({ scheduledAt: new Date(Date.now() + 60_000).toISOString() });
    expect(updateRes.status).toBe(404);
    expect(followUpRes.status).toBe(404);
    expect(visitRes.status).toBe(404);

    // A's lead list should be empty
    const listRes = await request(app)
      .get("/api/v1/consultants/me/leads")
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`]);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(0);
    const unchanged = await MarketplaceLead.findById(leadB._id);
    expect(unchanged.status).toBe("new");
    expect(unchanged.followUps).toHaveLength(0);
    expect(unchanged.visits).toHaveLength(0);
  });

  it("T10: consultant SSE and poll events are isolated to the target consultant", async () => {
    const marker = `isolation-${Date.now()}`;
    const streamServer = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => streamServer.once("listening", resolve));
    const port = streamServer.address().port;
    const controllerA = new AbortController();
    const controllerB = new AbortController();
    let readerA;
    let readerB;

    try {
      const [streamA, streamB] = await Promise.all([
        fetch(`http://127.0.0.1:${port}/api/v1/realtime/stream?channels=leads&portal=consultant`, {
          headers: {
            cookie: `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`,
            "x-portal": "consultant",
          },
          signal: controllerA.signal,
        }),
        fetch(`http://127.0.0.1:${port}/api/v1/realtime/stream?channels=leads&portal=consultant`, {
          headers: {
            cookie: `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenB}`,
            "x-portal": "consultant",
          },
          signal: controllerB.signal,
        }),
      ]);
      expect(streamA.status).toBe(200);
      expect(streamB.status).toBe(200);
      readerA = streamA.body.getReader();
      readerB = streamB.body.getReader();
      await Promise.all([readerA.read(), readerB.read()]);

      const readA = readerA.read().then(
        (result) => ({ kind: "chunk", result }),
        (error) => ({ kind: "error", error }),
      );
      const readB = readerB.read();
      realtimeHub.broadcastToUser(consultantB._id, "leads", "NEW_LEAD", { leadId: marker });

      const bChunk = await readB;
      expect(new TextDecoder().decode(bChunk.value)).toContain(marker);
      const aResult = await Promise.race([
        readA,
        new Promise((resolve) => setTimeout(() => resolve({ kind: "timeout" }), 100)),
      ]);
      expect(aResult.kind).toBe("timeout");

      const isolatedEvent = realtimeHub.eventHistory.find((event) => event.payload.leadId === marker);
      expect(Object.keys(isolatedEvent.payload).sort()).toEqual(["leadId"]);
    } finally {
      controllerA.abort();
      controllerB.abort();
      await Promise.all([
        readerA?.cancel().catch(() => {}),
        readerB?.cancel().catch(() => {}),
      ]);
      await new Promise((resolve) => streamServer.close(resolve));
    }

    const pollA = await request(app)
      .get("/api/v1/realtime/poll?channels=leads&since=0&portal=consultant")
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`]);
    const pollB = await request(app)
      .get("/api/v1/realtime/poll?channels=leads&since=0&portal=consultant")
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenB}`]);
    expect(pollA.body.events.some((event) => event.payload.leadId === marker)).toBe(false);
    expect(pollB.body.events.some((event) => event.payload.leadId === marker)).toBe(true);
  });

  it("T11: concurrent same-phone listing submissions dedupe to one durable lead", async () => {
    const started = Date.now();
    const submissions = await Promise.all(Array.from({ length: 20 }, (_, index) =>
      createEnquiry({
        listingId: listing._id.toString(),
        name: "Concurrent Enquiry",
        phone: "9666000011",
        email: "",
        message: `Concurrent ${index}`,
        channel: "web",
        honeypot: "",
      }),
    ));
    const elapsedMs = Date.now() - started;
    const count = await MarketplaceLead.countDocuments({ phoneNorm: "9666000011", listingId: listing._id });
    console.info(`[P4 load] 20 concurrent duplicate submissions completed in ${elapsedMs}ms; durable leads=${count}; merged=${submissions.filter((item) => item.dedupeMerged).length}`);
    expect(count).toBe(1);
    expect(submissions.filter((item) => item.dedupeMerged)).toHaveLength(19);
    expect(elapsedMs).toBeLessThan(30_000);
  });

  it("T12: realtime failure cannot roll back lead or its transactional notifications", async () => {
    const originalUserBroadcast = realtimeHub.broadcastToUser;
    const originalRoleBroadcast = realtimeHub.broadcastToRoles;
    realtimeHub.broadcastToUser = () => { throw new Error("Injected consultant SSE failure"); };
    realtimeHub.broadcastToRoles = () => { throw new Error("Injected admin SSE failure"); };
    try {
      const response = await request(app)
        .post("/api/v1/marketplace-leads")
        .send({
          listingId: listing._id.toString(),
          name: "Fault Injection",
          phone: "9666000099",
          message: "Must persist despite realtime outage",
        });
      expect(response.status).toBe(201);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const persisted = await MarketplaceLead.findById(response.body.data._id);
      expect(persisted).toBeTruthy();
      const notifications = await Notification.countDocuments({
        "metadata.leadId": persisted._id.toString(),
      });
      expect(notifications).toBe(2);
    } finally {
      realtimeHub.broadcastToUser = originalUserBroadcast;
      realtimeHub.broadcastToRoles = originalRoleBroadcast;
    }
  });

  it("T13: SMTP faults retry three times and a later successful retry remains idempotent", async () => {
    let attempts = 0;
    const eventKey = `p4-fault-${Date.now()}`;
    const failed = await sendIdempotentEmail({
      eventKey,
      recipient: "retry@example.test",
      subject: "Fault injection",
      html: "<p>test</p>",
      maxAttempts: 3,
      baseDelayMs: 0,
      sendFn: async () => {
        attempts += 1;
        return { sent: false, error: "Injected SMTP outage" };
      },
    });
    expect(failed.sent).toBe(false);
    expect(attempts).toBe(3);
    const failedLog = await EmailDispatchLog.findOne({ eventKey });
    expect(failedLog.status).toBe("failed");
    expect(failedLog.attempts).toBe(3);

    let recoverySends = 0;
    const recovered = await sendIdempotentEmail({
      eventKey,
      recipient: "retry@example.test",
      subject: "Recovery",
      html: "<p>recovered</p>",
      baseDelayMs: 0,
      sendFn: async () => {
        recoverySends += 1;
        return { sent: true };
      },
    });
    const duplicate = await sendIdempotentEmail({
      eventKey,
      recipient: "retry@example.test",
      subject: "Recovery",
      html: "<p>recovered</p>",
      sendFn: async () => {
        recoverySends += 1;
        return { sent: true };
      },
    });
    expect(recovered.sent).toBe(true);
    expect(duplicate.deduplicated).toBe(true);
    expect(recoverySends).toBe(1);
    const sentLog = await EmailDispatchLog.findOne({ eventKey });
    expect(sentLog.status).toBe("sent");
  });

  /* ====== Test 6: Admin assign/reassign/unassign ====== */
  it("T6: SuperAdmin can assign, reassign, and unassign a lead; originalConsultantId preserved", async () => {
    // Create pool lead
    const lead = await MarketplaceLead.create({
      name: "Pool Lead",
      phone: "9555000001",
      phoneNorm: "9555000001",
      source: "general_enquiry",
      status: "new",
      slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      slaStage: "ok",
    });

    // Assign to A
    const r1 = await request(app)
      .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
      .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
      .send({ consultantId: consultantA._id.toString() });

    expect(r1.status).toBe(200);
    expect(r1.body.data.assignedConsultantId.toString()).toBe(consultantA._id.toString());
    expect(r1.body.data.originalConsultantId.toString()).toBe(consultantA._id.toString());
    expect(r1.body.data.status).toBe("new");

    // Reassign to B
    const r2 = await request(app)
      .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
      .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
      .send({ consultantId: consultantB._id.toString() });

    expect(r2.status).toBe(200);
    expect(r2.body.data.assignedConsultantId.toString()).toBe(consultantB._id.toString());
    // originalConsultantId must remain A (immutable-like guard)
    expect(r2.body.data.originalConsultantId.toString()).toBe(consultantA._id.toString());
    expect(r2.body.data.assignmentHistory).toHaveLength(2);

    // Unassign (null)
    const r3 = await request(app)
      .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
      .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
      .send({ consultantId: null });

    expect(r3.status).toBe(200);
    expect(r3.body.data.assignedConsultantId).toBeNull();
    expect(r3.body.data.status).toBe("new");
    // originalConsultantId still preserved
    expect(r3.body.data.originalConsultantId.toString()).toBe(consultantA._id.toString());
    expect(r3.body.data.assignmentHistory).toHaveLength(3);
    expect(r3.body.data.assignmentHistory[2].fromConsultantId.toString()).toBe(consultantB._id.toString());

    const auditRows = await AuditLog.find({ "metadata.leadId": lead._id.toString() })
      .sort({ createdAt: 1 })
      .lean();
    expect(auditRows.map((entry) => entry.action)).toEqual([
      "lead_assigned",
      "lead_reassigned",
      "lead_unassigned",
    ]);
  });

  it("SuperAdmin assignment lifecycle emails each affected consultant idempotently", async () => {
    const lead = await MarketplaceLead.create({
      name: "Assignment Email Lead",
      phone: "9555000091",
      phoneNorm: "9555000091",
      source: "general_enquiry",
      status: "new",
    });
    const sendSpy = vi.spyOn(emailUtils, "sendIdempotentEmail").mockResolvedValue({
      sent: true,
      deduplicated: false,
    });

    try {
      const assign = await request(app)
        .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
        .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
        .send({ consultantId: consultantA._id.toString() });
      expect(assign.status).toBe(200);
      await vi.waitFor(() => expect(sendSpy).toHaveBeenCalledTimes(1));

      const reassign = await request(app)
        .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
        .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
        .send({ consultantId: consultantB._id.toString() });
      expect(reassign.status).toBe(200);
      await vi.waitFor(() => expect(sendSpy).toHaveBeenCalledTimes(3));

      const unassign = await request(app)
        .patch(`/api/v1/marketplace-leads/admin/${lead._id}/assign`)
        .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
        .send({ consultantId: null });
      expect(unassign.status).toBe(200);
      await vi.waitFor(() => expect(sendSpy).toHaveBeenCalledTimes(4));

      const assignmentEmails = sendSpy.mock.calls.map(([message]) => message);
      expect(assignmentEmails.map((message) => message.recipient).sort()).toEqual([
        consultantA.email,
        consultantB.email,
        consultantA.email,
        consultantB.email,
      ].sort());
      expect(new Set(assignmentEmails.map((message) => message.eventKey)).size).toBe(4);
    } finally {
      sendSpy.mockRestore();
    }
  });

  it("SuperAdmin lead status changes are validated and audited transactionally", async () => {
    const lead = await MarketplaceLead.create({
      name: "Admin Status Lead",
      phone: "9555000092",
      phoneNorm: "9555000092",
      source: "general_enquiry",
      status: "new",
      assignedConsultantId: consultantA._id,
    });

    const invalid = await request(app)
      .patch(`/api/v1/marketplace-leads/admin/${lead._id}`)
      .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
      .send({ status: "not-a-workflow-state" });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch(`/api/v1/marketplace-leads/admin/${lead._id}`)
      .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
      .send({ status: "contacted" });
    expect(updated.status).toBe(200);

    const audit = await AuditLog.findOne({
      action: "lead_status_changed",
      "metadata.leadId": lead._id.toString(),
      portal: "admin_portal",
    }).lean();
    expect(audit).toBeTruthy();
    expect(audit.metadata).toMatchObject({
      fromStatus: "new",
      toStatus: "contacted",
      assignedConsultantId: consultantA._id.toString(),
    });
  });

  /* ====== Test 7: Consultant status transitions + firstResponseAt ====== */
  it("T7: Consultant can transition status and firstResponseAt is set on first action", async () => {
    const lead = await MarketplaceLead.create({
      name: "Transition Test",
      phone: "9444000001",
      phoneNorm: "9444000001",
      source: "marketplace_enquiry",
      status: "new",
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      slaStage: "ok",
    });

    const res = await request(app)
      .patch(`/api/v1/consultants/me/leads/${lead._id}`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({ status: "contacted", note: "Called the client" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("contacted");
    expect(res.body.data.firstResponseAt).toBeTruthy();
    expect(res.body.data.notes).toHaveLength(1);
    expect(res.body.data.notes[0].text).toBe("Called the client");

    const audit = await AuditLog.findOne({
      action: "lead_status_changed",
      "metadata.leadId": lead._id.toString(),
      portal: "consultant_portal",
    }).lean();
    expect(audit).toBeTruthy();
    expect(audit.metadata).toMatchObject({
      fromStatus: "new",
      toStatus: "contacted",
      assignedConsultantId: consultantA._id.toString(),
    });
  });

  it("lead status mutation rolls back when its audit write fails", async () => {
    const consultantLead = await MarketplaceLead.create({
      name: "Audit Rollback Consultant Lead",
      phone: "9444000081",
      phoneNorm: "9444000081",
      source: "marketplace_enquiry",
      status: "new",
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
    });
    const statusAuditFailure = vi.spyOn(AuditLog, "create")
      .mockRejectedValueOnce(new Error("Injected status audit failure"));

    try {
      const response = await request(app)
        .patch(`/api/v1/consultants/me/leads/${consultantLead._id}`)
        .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
        .send({ status: "contacted" });
      expect(response.status).toBe(500);
    } finally {
      statusAuditFailure.mockRestore();
    }

    const unchangedConsultantLead = await MarketplaceLead.findById(consultantLead._id);
    expect(unchangedConsultantLead.status).toBe("new");
    expect(unchangedConsultantLead.firstResponseAt).toBeNull();

    const poolLead = await MarketplaceLead.create({
      name: "Audit Rollback Assignment Lead",
      phone: "9444000082",
      phoneNorm: "9444000082",
      source: "general_enquiry",
      status: "new",
    });
    const assignmentAuditFailure = vi.spyOn(AuditLog, "create")
      .mockRejectedValueOnce(new Error("Injected assignment audit failure"));
    try {
      const response = await request(app)
        .patch(`/api/v1/marketplace-leads/admin/${poolLead._id}/assign`)
        .set("Cookie", [`${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`])
        .send({ consultantId: consultantA._id.toString() });
      expect(response.status).toBe(500);
    } finally {
      assignmentAuditFailure.mockRestore();
    }

    const unchangedPoolLead = await MarketplaceLead.findById(poolLead._id);
    expect(unchangedPoolLead.assignedConsultantId).toBeNull();
    expect(unchangedPoolLead.originalConsultantId).toBeNull();
    expect(unchangedPoolLead.assignmentHistory).toHaveLength(0);
  });

  /* ====== Test 8: Consultant follow-up + visit ====== */
  it("T8: Consultant can add follow-up and site visit", async () => {
    const lead = await MarketplaceLead.create({
      name: "Activity Test",
      phone: "9333000001",
      phoneNorm: "9333000001",
      source: "marketplace_enquiry",
      status: "contacted",
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      slaStage: "ok",
    });

    // Add follow-up
    const fuRes = await request(app)
      .post(`/api/v1/consultants/me/leads/${lead._id}/followups`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({
        scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        notes: "Call back tomorrow",
      });

    expect(fuRes.status).toBe(201);
    expect(fuRes.body.data).toHaveLength(1);
    expect(fuRes.body.data[0].outcome).toBe("pending");

    // Add site visit
    const visitRes = await request(app)
      .post(`/api/v1/consultants/me/leads/${lead._id}/visits`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({
        scheduledAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        location: "123 MG Road, Bengaluru",
        notes: "Client wants to see hot desks",
      });

    expect(visitRes.status).toBe(201);
    expect(visitRes.body.data).toHaveLength(1);

    // Status should auto-advance to site_visit_scheduled
    const updatedLead = await MarketplaceLead.findById(lead._id);
    expect(updatedLead.status).toBe("site_visit_scheduled");

    const visitId = visitRes.body.data[0]._id;
    const completeVisit = await request(app)
      .patch(`/api/v1/consultants/me/leads/${lead._id}/visits/${visitId}`)
      .set("Cookie", [`${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`])
      .send({ outcome: "visited" });
    expect(completeVisit.status).toBe(200);
    expect((await MarketplaceLead.findById(lead._id)).status).toBe("site_visit_completed");

    const statusAudits = await AuditLog.find({
      action: "lead_status_changed",
      "metadata.leadId": lead._id.toString(),
      portal: "consultant_portal",
    }).sort({ createdAt: 1 }).lean();
    expect(statusAudits.map((entry) => [entry.metadata.fromStatus, entry.metadata.toStatus])).toEqual([
      ["contacted", "site_visit_scheduled"],
      ["site_visit_scheduled", "site_visit_completed"],
    ]);
  });

  /* ====== Test 9: SLA monitor ====== */
  it("T9: SLA monitor sets slaStage=warning for overdue open leads", async () => {
    const createdAt = new Date("2024-01-15T04:30:00.000Z");
    const dueAt = addBusinessMinutes(createdAt, 15);
    await MarketplaceLead.create({
      name: "SLA Test Lead",
      phone: "9222000001",
      phoneNorm: "9222000001",
      source: "general_enquiry",
      status: "new",
      slaDueAt: dueAt,
      slaStage: "ok",
      createdAt,
    });

    const result = await runSlaMonitor(dueAt);
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.reminded).toBeGreaterThanOrEqual(1);

    const updated = await MarketplaceLead.findOne({ phoneNorm: "9222000001" });
    expect(updated.slaStage).toBe("warning");
  });

  it("T14: SLA escalates at 150% and 300% of configured business minutes", async () => {
    const createdAt = new Date("2024-01-15T04:30:00.000Z");
    const dueAt = addBusinessMinutes(createdAt, 15);
    const lead = await MarketplaceLead.create({
      name: "Escalation Test Lead",
      phone: "9222000099",
      phoneNorm: "9222000099",
      source: "general_enquiry",
      status: "new",
      assignedConsultantId: consultantA._id,
      slaDueAt: dueAt,
      slaStage: "ok",
      createdAt,
    });

    const at150Percent = addBusinessMinutes(createdAt, 22.5);
    const breached = await runSlaMonitor(at150Percent);
    expect(breached.alerted).toBe(1);
    expect((await MarketplaceLead.findById(lead._id)).slaStage).toBe("breached");

    const at300Percent = addBusinessMinutes(createdAt, 45);
    const critical = await runSlaMonitor(at300Percent);
    expect(critical.critical).toBe(1);
    expect((await MarketplaceLead.findById(lead._id)).slaStage).toBe("critical");
    expect(await Notification.countDocuments({ "metadata.leadId": lead._id.toString() })).toBe(4);
  });
});
