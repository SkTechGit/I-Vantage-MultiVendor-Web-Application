import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import Property from "../../src/modules/properties/property.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import MarketplaceLead from "../../src/modules/marketplace-leads/lead.model.js";
import MarketplaceCategory from "../../src/modules/marketplace-categories/category.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import Notification from "../../src/modules/notifications/notification.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";

describe("Phase 2: Properties & Transactional Assignment Engine", () => {
  let superAdmin;
  let adminToken;
  let staffAssignPerm;
  let consultantA;
  let tokenA;
  let consultantB;
  let consultantC;
  let category;

  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    // 1. Super Admin
    superAdmin = await Auth.create({
      fullName: "Super Admin Ops",
      email: "superadmin-p2@i-vantage.in",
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

    // 2. Staff user with property:assign and property:edit permissions
    staffAssignPerm = await Auth.create({
      fullName: "Staff Assign Ops",
      email: "staff-p2@i-vantage.in",
      password: "Password@123!",
      role: "user",
      permissions: ["property:create", "property:edit", "property:assign"],
      status: "active",
      isActive: true,
    });

    // 3. Consultant A
    consultantA = await User.create({
      name: "Consultant Alpha",
      email: "alpha-p2@i-vantage.in",
      phone: "9811100001",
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

    // 4. Consultant B
    consultantB = await User.create({
      name: "Consultant Beta",
      email: "beta-p2@i-vantage.in",
      phone: "9811100002",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });

    // 5. Consultant C
    consultantC = await User.create({
      name: "Consultant Gamma",
      email: "gamma-p2@i-vantage.in",
      phone: "9811100003",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });

    // 6. Category
    category = await MarketplaceCategory.create({
      name: "Coworking Space",
      slug: "coworking-space",
      description: "Shared workspace solutions",
      isActive: true,
    });
  });

  /* -------------------------------------------------------------------------- */
  /*                          1. Admin Property CRUD                            */
  /* -------------------------------------------------------------------------- */
  it("allows admin to create property, sets unassigned default, records audit log", async () => {
    const res = await request(app)
      .post("/api/v1/properties/admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        name: "Cyber City Horizon Tower",
        address: "DLF Cyber City Phase 2",
        city: "gurugram",
        area: "DLF Phase 2",
        partner: {
          name: "CyberLand DLF Ltd",
          phone: "9811199999",
          email: "landlord@cyberland.in",
        },
        notes: "Keycard required for 4th floor entrance.",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe("Cyber City Horizon Tower");
    expect(res.body.data.city).toBe("gurugram");
    expect(res.body.data.status).toBe("unassigned");
    expect(res.body.data.consultantId).toBeNull();

    // Verify audit log
    const audit = await AuditLog.findOne({
      action: "property_created",
      "metadata.name": "Cyber City Horizon Tower",
    });
    expect(audit).toBeTruthy();
  });

  it("creates properties unassigned and ignores assignment fields outside the assignment engine", async () => {
    const res = await request(app)
      .post("/api/v1/properties/admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        name: "Assignment Guard Tower",
        address: "100 Example Avenue",
        city: "gurugram",
        area: "Sector 44",
        consultantId: consultantA._id.toString(),
        status: "assigned",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.consultantId).toBeNull();
    expect(res.body.data.status).toBe("unassigned");
    expect(res.body.data.assignmentHistory).toHaveLength(0);

    const updateRes = await request(app)
      .patch(`/api/v1/properties/admin/${res.body.data._id}`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ consultantId: consultantA._id.toString(), status: "assigned" });

    expect(updateRes.status).toBe(200);
    const unchanged = await Property.findById(res.body.data._id);
    expect(unchanged.consultantId).toBeNull();
    expect(unchanged.status).toBe("unassigned");
  });

  it("rejects unauthorized property creation without proper role/permission", async () => {
    const res = await request(app)
      .post("/api/v1/properties/admin")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        name: "Hacked Property",
        address: "Some address",
        city: "gurugram",
        area: "Cyber City",
      });

    expect([401, 403]).toContain(res.status);
  });

  it("allows only staff with property:assign to use the assignment endpoint", async () => {
    const property = await Property.create({
      name: "Permission Control Property",
      address: "100 Example Avenue",
      city: "gurugram",
      area: "Sector 44",
      status: "unassigned",
    });
    const staffToken = generateAccessToken({
      id: staffAssignPerm._id.toString(),
      email: staffAssignPerm.email,
      role: "user",
      tokenVersion: 0,
    });
    const noPermissionStaff = await Auth.create({
      fullName: "Staff Without Assignment Permission",
      email: "staff-no-assign-p2@i-vantage.in",
      password: "Password@123!",
      role: "user",
      permissions: ["property:edit"],
      status: "active",
      isActive: true,
    });
    const noPermissionToken = generateAccessToken({
      id: noPermissionStaff._id.toString(),
      email: noPermissionStaff.email,
      role: "user",
      tokenVersion: 0,
    });

    const permitted = await request(app)
      .patch(`/api/v1/properties/admin/${property._id}/assign`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${staffToken}`)
      .send({ consultantId: consultantA._id.toString(), reason: "Regional assignment" });
    expect(permitted.status).toBe(200);

    const denied = await request(app)
      .patch(`/api/v1/properties/admin/${property._id}/assign`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${noPermissionToken}`)
      .send({ consultantId: consultantB._id.toString(), reason: "Unauthorized reassignment" });
    expect(denied.status).toBe(403);

    const unchanged = await Property.findById(property._id);
    expect(unchanged.consultantId.toString()).toBe(consultantA._id.toString());
  });

  /* -------------------------------------------------------------------------- */
  /*               2. Transactional Assignment & Reassignment Engine            */
  /* -------------------------------------------------------------------------- */
  it("assigns property to Consultant A, updates listings, appends history row, and emits notification", async () => {
    // 1. Create property
    const property = await Property.create({
      name: "One Horizon Center",
      address: "Golf Course Road",
      city: "gurugram",
      area: "Sector 43",
      status: "unassigned",
    });

    // 2. Create listing tied to property without override
    const listing = await Listing.create({
      title: "Private Office Horizon",
      slug: "private-office-horizon",
      categoryId: category._id,
      propertyId: property._id,
      location: { city: "gurugram", area: "Sector 43", address: "Golf Course Road" },
      pricing: { basePrice: 25000, unit: "per-month" },
      status: "approved",
      isLive: true,
      effectiveConsultantId: null,
      consultantOverrideId: null,
    });

    // 3. Assign property to Consultant A
    const assignRes = await request(app)
      .patch(`/api/v1/properties/admin/${property._id}/assign`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        consultantId: consultantA._id.toString(),
        reason: "Initial regional allocation",
      });

    expect(assignRes.status).toBe(200);
    expect(assignRes.body.success).toBe(true);

    const refreshedProp = await Property.findById(property._id);
    expect(refreshedProp.consultantId.toString()).toBe(consultantA._id.toString());
    expect(refreshedProp.status).toBe("assigned");
    expect(refreshedProp.assignmentHistory.length).toBe(1);
    expect(refreshedProp.assignmentHistory[0].consultantId.toString()).toBe(consultantA._id.toString());
    expect(refreshedProp.assignmentHistory[0].to).toBeNull();
    expect(refreshedProp.assignmentHistory[0].reason).toBe("Initial regional allocation");

    // Verify listing inherited effective consultant
    const refreshedListing = await Listing.findById(listing._id);
    expect(refreshedListing.effectiveConsultantId.toString()).toBe(consultantA._id.toString());

    // Verify notification sent to Consultant A
    const notif = await Notification.findOne({
      recipientId: consultantA._id,
      category: "property",
    });
    expect(notif).toBeTruthy();
    expect(notif.title).toBe("New Property Assigned");

    const detailRes = await request(app)
      .get(`/api/v1/properties/admin/${property._id}`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.consultantId.fullName).toBe("Consultant Alpha");
  });

  it("reassigns property to Consultant B: closes history row, transfers open leads while preserving originalConsultantId, and respects per-listing overrides", async () => {
    // 1. Create property assigned to Consultant A with history
    const property = await Property.create({
      name: "Signature Tower B",
      address: "NH 8, South City 1",
      city: "gurugram",
      area: "Sector 30",
      consultantId: consultantA._id,
      status: "assigned",
      assignmentHistory: [
        {
          consultantId: consultantA._id,
          from: new Date(Date.now() - 30 * 86400000),
          to: null,
          reason: "Prior allocation",
          assignedBy: superAdmin._id,
        },
      ],
    });

    // 2. Listing 1 (no override -> should transfer to B)
    const listingNormal = await Listing.create({
      title: "Shared Desk Signature",
      slug: "shared-desk-signature",
      categoryId: category._id,
      propertyId: property._id,
      location: { city: "gurugram", area: "Sector 30", address: "NH 8" },
      pricing: { basePrice: 12000, unit: "per-month" },
      status: "approved",
      isLive: true,
      effectiveConsultantId: consultantA._id,
      consultantOverrideId: null,
    });

    // 3. Listing 2 (with manual override to Consultant C -> MUST remain Consultant C)
    const listingOverride = await Listing.create({
      title: "Executive Suite Signature",
      slug: "executive-suite-signature",
      categoryId: category._id,
      propertyId: property._id,
      location: { city: "gurugram", area: "Sector 30", address: "NH 8" },
      pricing: { basePrice: 65000, unit: "per-month" },
      status: "approved",
      isLive: true,
      effectiveConsultantId: consultantC._id,
      consultantOverrideId: consultantC._id,
    });

    // 4. Open lead (status: "contacted") -> should transfer to Consultant B
    const openLead = await MarketplaceLead.create({
      name: "Rohan Verma",
      phone: "9812345678",
      email: "rohan@enterprise.in",
      propertyId: property._id,
      listingId: listingNormal._id,
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "contacted",
    });

    const propertyOnlyOpenLead = await MarketplaceLead.create({
      name: "Property Only Lead",
      phone: "9812345679",
      propertyId: property._id,
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "new",
    });

    const overrideOpenLead = await MarketplaceLead.create({
      name: "Override Listing Lead",
      phone: "9812345680",
      propertyId: property._id,
      listingId: listingOverride._id,
      assignedConsultantId: consultantC._id,
      originalConsultantId: consultantC._id,
      status: "contacted",
    });

    // 5. Terminal lead (status: "booking_confirmed") -> MUST remain with Consultant A
    const bookedLead = await MarketplaceLead.create({
      name: "Sneha Kapoor",
      phone: "9876543210",
      email: "sneha@client.in",
      propertyId: property._id,
      listingId: listingNormal._id,
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "booking_confirmed",
    });

    // Reassign property from A to B
    const reassignRes = await request(app)
      .patch(`/api/v1/properties/admin/${property._id}/assign`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        consultantId: consultantB._id.toString(),
        reason: "Consultant A transferred to Delhi territory",
      });

    expect(reassignRes.status).toBe(200);

    // Verify property assignment history
    const refreshedProp = await Property.findById(property._id);
    expect(refreshedProp.consultantId.toString()).toBe(consultantB._id.toString());
    expect(refreshedProp.assignmentHistory.length).toBe(2);

    // Prior row closed
    expect(refreshedProp.assignmentHistory[0].consultantId.toString()).toBe(consultantA._id.toString());
    expect(refreshedProp.assignmentHistory[0].to).not.toBeNull();

    // New row open
    expect(refreshedProp.assignmentHistory[1].consultantId.toString()).toBe(consultantB._id.toString());
    expect(refreshedProp.assignmentHistory[1].to).toBeNull();
    expect(refreshedProp.assignmentHistory[1].reason).toBe("Consultant A transferred to Delhi territory");

    // Verify normal listing updated to B
    const refreshedNormal = await Listing.findById(listingNormal._id);
    expect(refreshedNormal.effectiveConsultantId.toString()).toBe(consultantB._id.toString());

    // Verify overridden listing stayed with C
    const refreshedOverride = await Listing.findById(listingOverride._id);
    expect(refreshedOverride.effectiveConsultantId.toString()).toBe(consultantC._id.toString());
    expect(refreshedOverride.consultantOverrideId.toString()).toBe(consultantC._id.toString());

    // Verify open lead transferred to B, but originalConsultantId stays A
    const refreshedOpenLead = await MarketplaceLead.findById(openLead._id);
    expect(refreshedOpenLead.assignedConsultantId.toString()).toBe(consultantB._id.toString());
    expect(refreshedOpenLead.originalConsultantId.toString()).toBe(consultantA._id.toString());

    const refreshedPropertyOnlyLead = await MarketplaceLead.findById(propertyOnlyOpenLead._id);
    expect(refreshedPropertyOnlyLead.assignedConsultantId.toString()).toBe(consultantB._id.toString());
    expect(refreshedPropertyOnlyLead.originalConsultantId.toString()).toBe(consultantA._id.toString());

    const refreshedOverrideLead = await MarketplaceLead.findById(overrideOpenLead._id);
    expect(refreshedOverrideLead.assignedConsultantId.toString()).toBe(consultantC._id.toString());
    expect(refreshedOverrideLead.originalConsultantId.toString()).toBe(consultantC._id.toString());

    // Verify terminal booked lead was untouched
    const refreshedBooked = await MarketplaceLead.findById(bookedLead._id);
    expect(refreshedBooked.assignedConsultantId.toString()).toBe(consultantA._id.toString());
  });

  it("rolls back property, listing, lead, and history writes when reassignment fails mid-transaction", async () => {
    const property = await Property.create({
      name: "Rollback Assignment Target",
      address: "Rollback Road",
      city: "gurugram",
      area: "Sector 1",
      consultantId: consultantA._id,
      status: "assigned",
      assignmentHistory: [{
        consultantId: consultantA._id,
        from: new Date(Date.now() - 60_000),
        to: null,
        reason: "Initial assignment",
        assignedBy: superAdmin._id,
      }],
    });
    const listing = await Listing.create({
      title: "Rollback Listing",
      slug: "rollback-listing",
      categoryId: category._id,
      propertyId: property._id,
      location: { city: "gurugram", area: "Sector 1", address: "Rollback Road" },
      pricing: { basePrice: 10000 },
      status: "approved",
      isLive: true,
      consultantOverrideId: null,
      effectiveConsultantId: consultantA._id,
    });
    const lead = await MarketplaceLead.create({
      name: "Rollback Lead",
      phone: "9812345600",
      phoneNorm: "9812345600",
      propertyId: property._id,
      listingId: listing._id,
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "contacted",
    });
    const priorUpdatedAt = property.updatedAt;
    const failAuditWrite = vi
      .spyOn(AuditLog, "create")
      .mockRejectedValueOnce(new Error("Injected audit write failure"));

    let response;
    try {
      response = await request(app)
        .patch(`/api/v1/properties/admin/${property._id}/assign`)
        .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
        .send({ consultantId: consultantB._id.toString(), reason: "Rollback test" });
      expect(failAuditWrite).toHaveBeenCalledOnce();
    } finally {
      failAuditWrite.mockRestore();
    }

    expect(response.status).toBe(500);
    const persistedProperty = await Property.findById(property._id);
    expect(persistedProperty.consultantId.toString()).toBe(consultantA._id.toString());
    expect(persistedProperty.status).toBe("assigned");
    expect(persistedProperty.assignmentHistory).toHaveLength(1);
    expect(persistedProperty.assignmentHistory[0].to).toBeNull();
    expect(persistedProperty.updatedAt.toISOString()).toBe(priorUpdatedAt.toISOString());

    const persistedListing = await Listing.findById(listing._id);
    expect(persistedListing.effectiveConsultantId.toString()).toBe(consultantA._id.toString());
    const persistedLead = await MarketplaceLead.findById(lead._id);
    expect(persistedLead.assignedConsultantId.toString()).toBe(consultantA._id.toString());
    expect(persistedLead.originalConsultantId.toString()).toBe(consultantA._id.toString());
  });

  /* -------------------------------------------------------------------------- */
  /*                          3. Concurrency Conflict Test                      */
  /* -------------------------------------------------------------------------- */
  it("rejects concurrent assignments on the same property: strictly 1 succeeds (200), 1 conflicts (409), zero split history rows", async () => {
    const property = await Property.create({
      name: "Two Horizon Center Concurrency Target",
      address: "Golf Course Road",
      city: "gurugram",
      area: "Sector 43",
      status: "unassigned",
    });

    // Fire 2 simultaneous assignment requests with different consultants
    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/v1/properties/admin/${property._id}/assign`)
        .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
        .send({
          consultantId: consultantA._id.toString(),
          reason: "Parallel assign candidate A",
        }),
      request(app)
        .patch(`/api/v1/properties/admin/${property._id}/assign`)
        .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
        .send({
          consultantId: consultantB._id.toString(),
          reason: "Parallel assign candidate B",
        }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    // One must succeed with 200, one must fail with 409 Conflict
    expect(statuses).toEqual([200, 409]);

    // Verify database state: exactly 1 active assignmentHistory row where to is null
    const finalProp = await Property.findById(property._id);
    const activeOpenRows = finalProp.assignmentHistory.filter((h) => !h.to);
    expect(activeOpenRows.length).toBe(1);
    expect(activeOpenRows[0].consultantId.toString()).toBe(finalProp.consultantId.toString());
  });

  /* -------------------------------------------------------------------------- */
  /*                          4. Soft Capacity Target                           */
  /* -------------------------------------------------------------------------- */
  it("enforces soft capacity target: requires justification reason if consultant has 10+ active properties", async () => {
    // Seed 10 active properties assigned to Consultant A
    const propertyDocs = [];
    for (let i = 1; i <= 10; i++) {
      propertyDocs.push({
        name: `Portfolio Workspace ${i}`,
        address: `Road ${i}`,
        city: "gurugram",
        area: "Sector 14",
        consultantId: consultantA._id,
        status: "assigned",
      });
    }
    await Property.insertMany(propertyDocs);

    // New 11th property to assign
    const newProperty = await Property.create({
      name: "Property 11 Over Capacity Test",
      address: "Golf Course Ext Road",
      city: "gurugram",
      area: "Sector 65",
      status: "unassigned",
    });

    // Attempt assignment without reason -> MUST fail with 400
    const failRes = await request(app)
      .patch(`/api/v1/properties/admin/${newProperty._id}/assign`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        consultantId: consultantA._id.toString(),
        reason: "",
      });

    expect(failRes.status).toBe(400);
    expect(failRes.body.message).toMatch(/Capacity warning/i);

    // Provide justification reason -> MUST succeed with 200
    const passRes = await request(app)
      .patch(`/api/v1/properties/admin/${newProperty._id}/assign`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({
        consultantId: consultantA._id.toString(),
        reason: "Enterprise client explicitly requested Consultant Alpha due to prior relationship.",
      });

    expect(passRes.status).toBe(200);
    expect(passRes.body.success).toBe(true);
  });

  /* -------------------------------------------------------------------------- */
  /*                5. Consultant Scoped Self-Service & Isolation               */
  /* -------------------------------------------------------------------------- */
  it("isolates consultant property views: Consultant A cannot view or edit Consultant B's property", async () => {
    // Property assigned to Consultant B
    const propB = await Property.create({
      name: "Beta Isolated Space",
      address: "MG Road",
      city: "gurugram",
      area: "Sector 28",
      consultantId: consultantB._id,
      status: "assigned",
      notes: "Beta confidential notes",
    });

    // Consultant A attempts to read Property B -> 404 (or 403)
    const readRes = await request(app)
      .get(`/api/v1/properties/me/${propB._id}`)
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`);

    expect([403, 404]).toContain(readRes.status);

    // Consultant A attempts to edit notes on Property B -> 404 (or 403)
    const editRes = await request(app)
      .patch(`/api/v1/properties/me/${propB._id}`)
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        notes: "Tampered by Alpha",
      });

    expect([403, 404]).toContain(editRes.status);

    // Verify Property B notes were untouched
    const freshPropB = await Property.findById(propB._id);
    expect(freshPropB.notes).toBe("Beta confidential notes");
  });

  it("allows Consultant A to update operational notes on own property but strips critical fields", async () => {
    const propA = await Property.create({
      name: "Alpha Own Space",
      address: "Udyog Vihar Phase 4",
      city: "gurugram",
      area: "Udyog Vihar",
      consultantId: consultantA._id,
      status: "assigned",
      notes: "Original notes",
    });

    const updateRes = await request(app)
      .patch(`/api/v1/properties/me/${propA._id}`)
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        notes: "Updated key pickup location is reception desk 2.",
        manualReviewRequired: true,
        // Attempt tampering with address or assignment
        address: "Hacked Address",
        consultantId: consultantB._id.toString(),
        city: "hacked_city",
      });

    expect(updateRes.status).toBe(200);

    const freshPropA = await Property.findById(propA._id);
    expect(freshPropA.notes).toBe("Updated key pickup location is reception desk 2.");
    expect(freshPropA.manualReviewRequired).toBe(true);

    // Tampered fields were rejected/ignored
    expect(freshPropA.address).toBe("Udyog Vihar Phase 4");
    expect(freshPropA.city).toBe("gurugram");
    expect(freshPropA.consultantId.toString()).toBe(consultantA._id.toString());
  });

  /* -------------------------------------------------------------------------- */
  /*                          6. Allocation Matrix API                          */
  /* -------------------------------------------------------------------------- */
  it("computes portfolio allocation matrix across consultants (15 properties distribution)", async () => {
    // Seed 15 properties across consultants:
    // 2 to Alpha, 4 to Beta, 3 to Gamma, 6 unassigned = 15 total
    const properties = [
      // Alpha: 2
      { name: "P1 Alpha", address: "A1", city: "gurugram", area: "DLF", consultantId: consultantA._id, status: "assigned" },
      { name: "P2 Alpha", address: "A2", city: "gurugram", area: "DLF", consultantId: consultantA._id, status: "assigned" },
      // Beta: 4
      { name: "P3 Beta", address: "B1", city: "delhi", area: "Connaught Place", consultantId: consultantB._id, status: "assigned" },
      { name: "P4 Beta", address: "B2", city: "delhi", area: "Connaught Place", consultantId: consultantB._id, status: "assigned" },
      { name: "P5 Beta", address: "B3", city: "noida", area: "Sector 62", consultantId: consultantB._id, status: "assigned" },
      { name: "P6 Beta", address: "B4", city: "noida", area: "Sector 62", consultantId: consultantB._id, status: "assigned" },
      // Gamma: 3
      { name: "P7 Gamma", address: "G1", city: "bengaluru", area: "Indiranagar", consultantId: consultantC._id, status: "assigned" },
      { name: "P8 Gamma", address: "G2", city: "bengaluru", area: "Koramangala", consultantId: consultantC._id, status: "assigned" },
      { name: "P9 Gamma", address: "G3", city: "bengaluru", area: "Whitefield", consultantId: consultantC._id, status: "assigned" },
      // Unassigned: 6
      { name: "P10 Unassigned", address: "U1", city: "gurugram", area: "Cyber City", consultantId: null, status: "unassigned" },
      { name: "P11 Unassigned", address: "U2", city: "gurugram", area: "Cyber City", consultantId: null, status: "unassigned" },
      { name: "P12 Unassigned", address: "U3", city: "delhi", area: "Okhla", consultantId: null, status: "unassigned" },
      { name: "P13 Unassigned", address: "U4", city: "delhi", area: "Okhla", consultantId: null, status: "unassigned" },
      { name: "P14 Unassigned", address: "U5", city: "noida", area: "Sector 18", consultantId: null, status: "unassigned" },
      { name: "P15 Unassigned", address: "U6", city: "noida", area: "Sector 18", consultantId: null, status: "unassigned" },
    ];
    await Property.insertMany(properties);

    const res = await request(app)
      .get("/api/v1/properties/admin/allocation-matrix")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { summary, consultants } = res.body.data;
    expect(summary.totalProperties).toBe(15);
    expect(summary.assignedCount).toBe(9);
    expect(summary.unassignedCount).toBe(6);
    expect(summary.activeConsultantsCount).toBe(3);

    const alphaStats = consultants.find((c) => c.consultantId === consultantA._id.toString());
    const betaStats = consultants.find((c) => c.consultantId === consultantB._id.toString());
    const gammaStats = consultants.find((c) => c.consultantId === consultantC._id.toString());

    expect(alphaStats.assignedPropertyCount).toBe(2);
    expect(alphaStats.fullName).toBe("Consultant Alpha");
    expect(betaStats.assignedPropertyCount).toBe(4);
    expect(gammaStats.assignedPropertyCount).toBe(3);
  });

  it("escapes regex metacharacters in admin property search", async () => {
    const property = await Property.create({
      name: "Suite [A] Workspace",
      address: "Example Avenue",
      city: "gurugram",
      area: "Sector 44",
      status: "unassigned",
    });

    const res = await request(app)
      .get("/api/v1/properties/admin")
      .query({ search: "[" })
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.properties.some((item) => item._id === property._id.toString())).toBe(true);
  });

  it("treats a blank admin status filter as all statuses", async () => {
    const property = await Property.create({
      name: "All Statuses Property",
      address: "Example Avenue",
      city: "gurugram",
      area: "Sector 44",
      status: "unassigned",
    });

    const res = await request(app)
      .get("/api/v1/properties/admin")
      .query({ status: "" })
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.properties.some((item) => item._id === property._id.toString())).toBe(true);
  });
});
