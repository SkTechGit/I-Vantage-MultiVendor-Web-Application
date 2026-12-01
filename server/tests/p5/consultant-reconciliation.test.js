import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDb, startTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import Property from "../../src/modules/properties/property.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import MarketplaceLead from "../../src/modules/marketplace-leads/lead.model.js";
import MarketplaceCategory from "../../src/modules/marketplace-categories/category.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import { runConsultantReconciliation } from "../../src/jobs/consultantReconciliation.js";

describe("Nightly i-VC assignment reconciliation", () => {
  let admin;
  let suspendedConsultant;
  let category;

  beforeAll(async () => startTestDb());
  afterAll(async () => stopTestDb());
  beforeEach(async () => {
    await clearTestDb();
    admin = await Auth.create({
      fullName: "Reconciliation Admin",
      email: "reconciliation-admin@example.com",
      password: "Password@123!",
      role: "super_admin",
      status: "active",
      isActive: true,
    });
    suspendedConsultant = await User.create({
      name: "Suspended Consultant",
      email: "suspended-reconciliation@example.com",
      phone: "9811200400",
      passwordHash: "hash",
      role: "consultant",
      status: "suspended",
    });
    category = await MarketplaceCategory.create({ name: "Workspace", slug: "workspace-reconciliation" });
  });

  it("returns suspended assignments to pool, preserves original attribution, and is idempotent", async () => {
    const property = await Property.create({
      name: "Reconciliation Property",
      address: "10 Test Road",
      city: "gurugram",
      area: "Cyber City",
      consultantId: suspendedConsultant._id,
      status: "assigned",
      assignmentHistory: [{ consultantId: suspendedConsultant._id, from: new Date(), assignedBy: admin._id }],
    });
    const listing = await Listing.create({
      title: "Reconciliation Listing",
      slug: "reconciliation-listing",
      categoryId: category._id,
      location: { city: "gurugram", area: "Cyber City", address: "10 Test Road" },
      pricing: { basePrice: 10000 },
      propertyId: property._id,
      consultantOverrideId: suspendedConsultant._id,
      effectiveConsultantId: suspendedConsultant._id,
      status: "approved",
      isLive: true,
    });
    const openLead = await MarketplaceLead.create({
      listingId: listing._id,
      propertyId: property._id,
      name: "Open Lead",
      phone: "9811200401",
      assignedConsultantId: suspendedConsultant._id,
      originalConsultantId: suspendedConsultant._id,
      status: "contacted",
    });
    const closedLead = await MarketplaceLead.create({
      listingId: listing._id,
      propertyId: property._id,
      name: "Closed Lead",
      phone: "9811200402",
      assignedConsultantId: suspendedConsultant._id,
      originalConsultantId: suspendedConsultant._id,
      status: "booking_confirmed",
    });

    const firstRun = await runConsultantReconciliation(new Date("2026-11-29T02:00:00.000Z"));
    expect(firstRun).toEqual({ propertiesUnassigned: 1, listingsReconciled: 1, leadsReassigned: 1 });
    expect((await Property.findById(property._id).lean()).consultantId).toBeNull();
    const listingAfter = await Listing.findById(listing._id).lean();
    expect(listingAfter.consultantOverrideId).toBeNull();
    expect(listingAfter.effectiveConsultantId).toBeNull();
    const leadAfter = await MarketplaceLead.findById(openLead._id).lean();
    expect(leadAfter.assignedConsultantId).toBeNull();
    expect(String(leadAfter.originalConsultantId)).toBe(String(suspendedConsultant._id));
    expect(leadAfter.assignmentHistory[0].changedBy).toBeNull();
    expect(String((await MarketplaceLead.findById(closedLead._id).lean()).assignedConsultantId))
      .toBe(String(suspendedConsultant._id));

    expect(await runConsultantReconciliation(new Date("2026-11-30T02:00:00.000Z"))).toEqual({
      propertiesUnassigned: 0,
      listingsReconciled: 0,
      leadsReassigned: 0,
    });
    expect(await AuditLog.countDocuments({ action: "reconciliation_run" })).toBe(2);
  });
});
