import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import User from "../../src/modules/users/user.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import Property from "../../src/modules/properties/property.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";
import { scopedToConsultant } from "../../src/utils/scopedQuery.js";
import { backfillProperties } from "../../scripts/backfill-properties.js";
import mongoose from "mongoose";

describe("P0 Consultant Isolation, Token Invalidation & Backfill Skeleton", () => {
  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("scopedToConsultant ignores spoofed body/query IDs and enforces verified consultant role", () => {
    const fakeBodyId = new mongoose.Types.ObjectId();
    const realConsultantId = new mongoose.Types.ObjectId();

    const scoped = scopedToConsultant(
      {
        user: { _id: realConsultantId, role: "consultant" },
        body: { consultantId: fakeBodyId.toString() },
        query: { consultantId: fakeBodyId.toString() },
      },
      "consultantId",
      { status: "assigned" }
    );

    expect(scoped.consultantId).toEqual(realConsultantId);
    expect(scoped.consultantId).not.toEqual(fakeBodyId);
    expect(scoped.status).toBe("assigned");

    expect(() => scopedToConsultant({ user: null })).toThrow();
    expect(() =>
      scopedToConsultant({ user: { _id: realConsultantId, role: "vendor" } })
    ).toThrow();
  });

  it("enforces cross-portal isolation for iv_ivc_token while keeping /professionals intact", async () => {
    const consultant = await User.create({
      name: "Consultant Portal User",
      email: "ivc-user@test.in",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });

    const proUser = await User.create({
      name: "Professional User",
      email: "pro-user@test.in",
      passwordHash: "hash",
      role: "professional",
      status: "active",
    });

    const ivcToken = generateAccessToken({
      id: consultant._id.toString(),
      email: consultant.email,
      role: "consultant",
      tokenVersion: 0,
    });

    const proToken = generateAccessToken({
      id: proUser._id.toString(),
      email: proUser.email,
      role: "professional",
      tokenVersion: 0,
    });

    // Consultant token rejected on admin & vendor APIs
    const adminAttempt = await request(app)
      .get("/api/v1/admin/listings")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcToken}`);
    expect(adminAttempt.status).toBe(403);

    const vendorAttempt = await request(app)
      .get("/api/v1/vendor/listings")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcToken}`);
    expect(vendorAttempt.status).toBe(403);

    // Consultant /auth/me succeeds cleanly under consultant portal cookie
    const ivcMe = await request(app)
      .get("/api/v1/auth/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${ivcToken}`);
    expect(ivcMe.status).toBe(200);
    expect(ivcMe.body.data.role).toBe("consultant");

    // Existing /professionals public & portal auth remains untouched and functional
    const proPublic = await request(app).get("/api/v1/professionals");
    expect(proPublic.status).toBe(200);

    const proMe = await request(app)
      .get("/api/v1/auth/me")
      .set("x-portal", "professional")
      .set("Cookie", `${SCOPED_COOKIES.PRO_ACCESS}=${proToken}`);
    expect(proMe.status).toBe(200);
    expect(proMe.body.data.role).toBe("professional");
  });

  it("immediately rejects suspended consultant accounts and stale tokenVersion JWTs", async () => {
    const consultant = await User.create({
      name: "Suspended Consultant",
      email: "suspended-ivc@test.in",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
      tokenVersion: 2,
    });

    const staleToken = generateAccessToken({
      id: consultant._id.toString(),
      email: consultant.email,
      role: "consultant",
      tokenVersion: 1,
    });

    const staleRes = await request(app)
      .get("/api/v1/auth/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${staleToken}`);
    expect(staleRes.status).toBe(401);
    expect(staleRes.body.code).toBe("TOKEN_VERSION_MISMATCH");

    await User.updateOne({ _id: consultant._id }, { $set: { status: "suspended" } });
    const currentToken = generateAccessToken({
      id: consultant._id.toString(),
      email: consultant.email,
      role: "consultant",
      tokenVersion: 2,
    });

    const suspendedRes = await request(app)
      .get("/api/v1/auth/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${currentToken}`);
    expect(suspendedRes.status).toBe(403);
  });

  it("backfillProperties groups unlinked listings dynamically and commits idempotently", async () => {
    const vendor = await User.create({
      name: "Partner One",
      businessName: "WorkLoft India",
      email: "partner@workloft.in",
      passwordHash: "hash",
      role: "vendor",
      status: "active",
    });

    const catId = new mongoose.Types.ObjectId();
    await Listing.create([
      {
        title: "WorkLoft Cyber Hub Hot Desks",
        slug: "workloft-cyber-hub-hot-desks",
        description: "Hot desks at Cyber Hub Gurugram.",
        categoryId: catId,
        vendorId: vendor._id,
        location: { city: "gurugram", area: "Cyber Hub", address: "Building 10B, DLF Cyber City" },
        pricing: { basePrice: 9000 },
        status: "approved",
        isLive: true,
      },
      {
        title: "WorkLoft Cyber Hub Private Cabins",
        slug: "workloft-cyber-hub-private-cabins",
        description: "Private cabins at the same Cyber Hub building.",
        categoryId: catId,
        vendorId: vendor._id,
        location: { city: "gurugram", area: "Cyber Hub", address: "Building 10B, DLF Cyber City" },
        pricing: { basePrice: 18000 },
        status: "approved",
        isLive: true,
      },
      {
        title: "WorkLoft Golf Course Suites",
        slug: "workloft-golf-course-suites",
        description: "Managed suites on Golf Course Road.",
        categoryId: catId,
        vendorId: vendor._id,
        location: { city: "gurugram", area: "Golf Course Road", address: "Two Horizon Center" },
        pricing: { basePrice: 25000 },
        status: "approved",
        isLive: true,
      },
    ]);

    const drySummary = await backfillProperties({ commit: false, log: () => {} });
    expect(drySummary.mode).toBe("dry-run");
    expect(drySummary.unlinkedListingsCount).toBe(3);
    expect(drySummary.propertyGroupsCount).toBe(2);
    expect(drySummary.propertiesCreated).toBe(0);
    expect(await Property.countDocuments()).toBe(0);

    const commitSummary = await backfillProperties({ commit: true, log: () => {} });
    expect(commitSummary.propertiesCreated).toBe(2);
    expect(commitSummary.listingsLinked).toBe(3);

    const createdProperties = await Property.find();
    expect(createdProperties.length).toBe(2);
    expect(createdProperties.every((p) => p.status === "unassigned")).toBe(true);
    expect(createdProperties.every((p) => p.consultantId === null)).toBe(true);
    expect(createdProperties.every((p) => p.manualReviewRequired === true)).toBe(true);

    const secondCommit = await backfillProperties({ commit: true, log: () => {} });
    expect(secondCommit.unlinkedListingsCount).toBe(0);
    expect(secondCommit.propertiesCreated).toBe(0);
    expect(await Property.countDocuments()).toBe(2);
  });
});
