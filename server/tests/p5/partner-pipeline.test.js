import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import PartnerSuggestion from "../../src/modules/partner-pipeline/partnerSuggestion.model.js";
import Property from "../../src/modules/properties/property.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";

describe("Phase 5 consultant partner pipeline", () => {
  let consultantA;
  let consultantB;
  let tokenA;
  let tokenB;
  let adminToken;
  let unprivilegedStaffToken;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    consultantA = await User.create({
      name: "Partner Referrer A",
      email: "referrer-a-p5@example.com",
      phone: "9811200101",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });
    consultantB = await User.create({
      name: "Partner Referrer B",
      email: "referrer-b-p5@example.com",
      phone: "9811200102",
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
    tokenB = generateAccessToken({
      id: consultantB._id.toString(),
      email: consultantB.email,
      role: "consultant",
      tokenVersion: 0,
    });

    const superAdmin = await Auth.create({
      fullName: "Partner Pipeline Admin",
      email: "admin-p5@example.com",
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

    const staff = await Auth.create({
      fullName: "Unprivileged Staff",
      email: "staff-p5@example.com",
      password: "Password@123!",
      role: "user",
      permissions: ["consultant:review"],
      status: "active",
      isActive: true,
    });
    unprivilegedStaffToken = generateAccessToken({
      id: staff._id.toString(),
      email: staff.email,
      role: "user",
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("scopes referrals to the submitting consultant and ignores client ownership/status fields", async () => {
    const response = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        companyName: "North Star Workspaces",
        contactName: "Nina Shah",
        email: "nina@northstar.example",
        phone: "98112 00103",
        address: "12 Central Avenue",
        city: "Gurugram",
        area: "Cyber City",
        state: "Haryana",
        partnerType: "coworking_operator",
        notes: "Interested in onboarding two locations.",
        referredBy: consultantB._id.toString(),
        status: "converted",
      });

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe("submitted");
    expect(response.body.data.referredBy).toBe(consultantA._id.toString());
    expect(response.body.data.phone).toBe("9811200103");

    const stored = await PartnerSuggestion.findById(response.body.data._id);
    expect(stored.referredBy.toString()).toBe(consultantA._id.toString());
    expect(stored.status).toBe("submitted");

    const consultantAList = await request(app)
      .get("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`);
    const consultantBList = await request(app)
      .get("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenB}`);

    expect(consultantAList.status).toBe(200);
    expect(consultantAList.body.data).toHaveLength(1);
    expect(consultantBList.status).toBe(200);
    expect(consultantBList.body.data).toHaveLength(0);
    expect(await AuditLog.countDocuments({ action: "partner_suggested" })).toBe(1);
  });

  it("requires a real contact method and protects the admin pipeline by permission", async () => {
    const invalid = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        companyName: "Harbour Offices",
        contactName: "Harish Rao",
        city: "Delhi",
        partnerType: "commercial_landlord",
      });
    expect(invalid.status).toBe(400);

    const forbidden = await request(app)
      .get("/api/v1/partner-pipeline/admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${unprivilegedStaffToken}`);
    expect(forbidden.status).toBe(403);

    const allowed = await request(app)
      .get("/api/v1/partner-pipeline/admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(allowed.status).toBe(200);
  });

  it("requires partner:onboard permission, enforces pipeline transitions, and audits status changes", async () => {
    const created = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        companyName: "Cedar Managed Offices",
        contactName: "Chetan Das",
        phone: "9811200104",
        address: "88 Harbour Road",
        city: "Noida",
        area: "Connaught Place",
        partnerType: "managed_office_operator",
      });
    expect(created.status).toBe(201);

    const update = await request(app)
      .patch(`/api/v1/partner-pipeline/admin/${created.body.data._id}`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ status: "contacted", reason: "Initial outreach completed." });
    expect(update.status).toBe(200);
    expect(update.body.data.status).toBe("contacted");
    expect(update.body.data.referredBy).toBe(consultantA._id.toString());

    const invalidTransition = await request(app)
      .patch(`/api/v1/partner-pipeline/admin/${created.body.data._id}`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ status: "onboarded", reason: "Skip onboarding." });
    expect(invalidTransition.status).toBe(409);
    expect((await PartnerSuggestion.findById(created.body.data._id)).status).toBe("contacted");

    const audit = await AuditLog.findOne({ action: "partner_status_changed" }).lean();
    expect(audit.metadata).toMatchObject({
      fromStatus: "submitted",
      toStatus: "contacted",
      suggestionId: created.body.data._id,
    });
  });

  it("deduplicates partner phone, website, or normalized address across referrers", async () => {
    const first = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        companyName: "North Star Workspaces",
        contactName: "Nina Shah",
        phone: "9811200200",
        address: "12 Central Avenue",
        city: "Gurugram",
        area: "Cyber City",
        website: "https://northstar.example",
        partnerType: "coworking_operator",
      });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenB}`)
      .send({
        companyName: "North Star Gurugram",
        contactName: "Nina Shah",
        phone: "9811200201",
        address: "12 CENTRAL AVENUE",
        city: "Gurugram",
        area: "Cyber City",
        website: "https://different.example",
        partnerType: "coworking_operator",
      });
    expect(duplicate.status).toBe(409);
    expect(await PartnerSuggestion.countDocuments()).toBe(1);
  });

  it("records the full onboarding lifecycle and creates one company-owned Property", async () => {
    const created = await request(app)
      .post("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        companyName: "Harbour Workspaces",
        contactName: "Harish Rao",
        email: "harish@harbour.example",
        phone: "9811200300",
        address: "88 Harbour Road",
        city: "Delhi",
        area: "Connaught Place",
        website: "https://harbour.example",
        partnerType: "managed_office_operator",
        services: ["Managed offices", "Meeting rooms"],
        description: "Two flexible workspace floors.",
      });
    expect(created.status).toBe(201);

    const updateStatus = async (status, reason) => request(app)
      .patch(`/api/v1/partner-pipeline/admin/${created.body.data._id}`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ status, reason });

    expect((await updateStatus("under_review", "Initial eligibility review.")).status).toBe(200);
    expect((await updateStatus("onboarding_in_progress", "Documents confirmed.")).status).toBe(200);
    const onboarded = await updateStatus("onboarded", "Partner is ready for listings.");
    expect(onboarded.status).toBe(200);
    expect(onboarded.body.data.propertyId).toBeTruthy();
    expect(onboarded.body.data.referredBy).toBe(consultantA._id.toString());

    const property = await Property.findById(onboarded.body.data.propertyId).lean();
    expect(property).toMatchObject({
      name: "Harbour Workspaces",
      address: "88 Harbour Road",
      city: "delhi",
      area: "Connaught Place",
      status: "unassigned",
      manualReviewRequired: true,
    });
    expect(String(property.referredBy)).toBe(String(consultantA._id));
    expect(await Property.countDocuments({ name: "Harbour Workspaces" })).toBe(1);
    expect(onboarded.body.data.statusHistory.map((entry) => entry.status)).toEqual([
      "submitted",
      "under_review",
      "onboarding_in_progress",
      "onboarded",
    ]);
  });
});
