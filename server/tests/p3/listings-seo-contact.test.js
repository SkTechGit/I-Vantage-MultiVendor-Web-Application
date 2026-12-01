import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import ConsultantProfile from "../../src/modules/consultants/consultantProfile.model.js";
import Property from "../../src/modules/properties/property.model.js";
import MarketplaceCategory from "../../src/modules/marketplace-categories/category.model.js";
import Media from "../../src/modules/media/media.model.js";
import Listing from "../../src/modules/listings/listing.model.js";
import MarketplaceLead from "../../src/modules/marketplace-leads/lead.model.js";
import ListingRevision from "../../src/modules/listings/listingRevision.model.js";
import ContactEvent from "../../src/modules/listings/contactEvent.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import env from "../../src/config/env.config.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";
import {
  buildWordBoundarySlug,
  extractFiveWordShingles,
  computeJaccardSimilarity,
  validateListingSeo,
  buildListingStructuredData,
} from "../../src/modules/seo/seo.engine.js";

function generateUniqueWords(prefix, count = 130) {
  const words = [];
  for (let i = 1; i <= count; i += 1) {
    words.push(`${prefix}${i}space`);
  }
  return words.join(" ");
}

describe("Phase 3: Listing SEO Engine, Revision Tiers, Dynamic Contact Resolver & Chunked Sitemap", () => {
  let superAdmin;
  let adminToken;
  let opsStaff;
  let opsToken;
  let consultantA;
  let tokenA;
  let consultantB;
  let tokenB;
  let category;
  let mediaIds = [];
  let propertyA;
  let propertyUnassigned;

  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();

    superAdmin = await Auth.create({
      fullName: "Super Admin P3",
      email: "admin-p3@i-vantage.in",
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

    opsStaff = await Auth.create({
      fullName: "Ops Staff",
      email: "ops-p3@i-vantage.in",
      password: "Password@123!",
      role: "user",
      permissions: ["listing:review", "property:assign"],
      status: "active",
      isActive: true,
    });
    opsToken = generateAccessToken({
      id: opsStaff._id.toString(),
      email: opsStaff.email,
      role: "user",
      tokenVersion: 0,
    });

    consultantA = await User.create({
      name: "Consultant Alpha",
      email: "alpha-personal@gmail.com",
      phone: "9999000011",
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

    await ConsultantProfile.create({
      userId: consultantA._id,
      slug: "consultant-alpha",
      fullName: "Consultant Alpha Official",
      headline: "Senior Gurugram Workspace Advisor",
      city: "gurugram",
      status: "PUBLISHED",
      publicVisible: true,
      officialPhone: "+91 98111 22334",
      officialEmail: "alpha@i-vantage.in",
      contactPublicApproved: true,
    });

    consultantB = await User.create({
      name: "Consultant Beta",
      email: "beta-personal@gmail.com",
      phone: "9999000022",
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

    await ConsultantProfile.create({
      userId: consultantB._id,
      slug: "consultant-beta",
      fullName: "Consultant Beta Official",
      headline: "Golf Course Road Specialist",
      city: "gurugram",
      status: "PUBLISHED",
      publicVisible: true,
      officialPhone: "+91 98222 33445",
      officialEmail: "beta@i-vantage.in",
      contactPublicApproved: true,
    });

    category = await MarketplaceCategory.create({
      name: "Coworking Space",
      slug: "coworking-spaces",
    });

    const createdMedia = await Promise.all([
      Media.create({
        uploadedBy: superAdmin._id,
        cloudinaryPublicId: "p3/m1",
        secureUrl: "https://cdn.example.com/1.webp",
      }),
      Media.create({
        uploadedBy: superAdmin._id,
        cloudinaryPublicId: "p3/m2",
        secureUrl: "https://cdn.example.com/2.webp",
      }),
      Media.create({
        uploadedBy: superAdmin._id,
        cloudinaryPublicId: "p3/m3",
        secureUrl: "https://cdn.example.com/3.webp",
      }),
    ]);
    mediaIds = createdMedia.map((m) => String(m._id));

    propertyA = await Property.create({
      name: "Horizon Business Center",
      address: "Tower A, Golf Course Road, Gurugram",
      city: "gurugram",
      area: "Golf Course Road",
      consultantId: consultantA._id,
      status: "assigned",
    });

    propertyUnassigned = await Property.create({
      name: "Unassigned Tech Park",
      address: "Sector 48, Gurugram",
      city: "gurugram",
      area: "Sohna Road",
      consultantId: null,
      status: "unassigned",
    });
  });

  it("Unit SEO Engine: enforces <=60 word-boundary slug, all R8 blockers, calibrated Jaccard thresholds, and zero fake ratings in JSON-LD", () => {
    const slug = buildWordBoundarySlug(
      "Executive Managed Coworking Suites and Private Office Floor Near Rapid Metro Cyber City Gurugram"
    );
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);

    const siblingDesc = generateUniqueWords("cyber", 140);
    const sibling = {
      _id: "sib1",
      title: "Existing Cyber Hub",
      slug: "existing-cyber-hub",
      description: siblingDesc,
      seo: {
        title: "Existing Coworking Space in Cyber City Gurugram",
        meta: "X".repeat(135),
      },
    };

    // Identical description + short title/meta + missing media + overlong slug
    const badReport = validateListingSeo(
      {
        title: "Bad Draft",
        slug: "this-slug-is-intentionally-far-too-long-beyond-sixty-characters-limit-check",
        description: siblingDesc,
        categoryName: "Coworking Space",
        location: { city: "gurugram", area: "", address: "" },
        pricing: { basePrice: 0 },
        media: [{ mediaId: "m1" }],
        seo: {
          title: "Existing Coworking Space in Cyber City Gurugram",
          meta: "X".repeat(135),
          altTexts: ["Only one alt"],
        },
      },
      [sibling]
    );

    expect(badReport.passed).toBe(false);
    const blockerCodes = badReport.blockers.map((b) => b.code);
    expect(blockerCodes).toContain("SLUG_INVALID");
    expect(blockerCodes).toContain("CONTENT_TOO_SIMILAR");
    expect(blockerCodes).toContain("SEO_TITLE_DUPLICATE");
    expect(blockerCodes).toContain("SEO_META_DUPLICATE");
    expect(blockerCodes).toContain("LOCATION_INCOMPLETE");
    expect(blockerCodes).toContain("MEDIA_MINIMUM");
    expect(blockerCodes).toContain("ALT_TEXT_MISSING");
    expect(blockerCodes).toContain("PRICE_INVALID");

    // Verify 5-word Jaccard math directly
    const sA = extractFiveWordShingles("alpha beta gamma delta epsilon zeta eta");
    const sB = extractFiveWordShingles("alpha beta gamma delta epsilon zeta eta");
    expect(computeJaccardSimilarity(sA, sB)).toBe(1);

    // Structured data has zero fake aggregateRating/review
    const schema = buildListingStructuredData({
      listing: {
        title: "Horizon Suites",
        slug: "horizon-suites-gurugram",
        description: "Managed workspace in Golf Course Road.",
        location: { city: "gurugram", area: "Golf Course Road", address: "Tower A" },
        pricing: { basePrice: 12000, currency: "INR" },
        availability: "available",
        media: [{ url: "https://cdn.example.com/1.webp" }],
        seo: { h1: "Horizon Suites Coworking", meta: "M".repeat(130) },
      },
      contact: { phone: "+91 98111 22334", email: "alpha@i-vantage.in" },
      canonicalUrl: "https://i-vantage.in/gurugram/coworking-spaces/horizon-suites-gurugram",
    });
    expect(schema["@type"]).toBe("LocalBusiness");
    expect(schema.offers["@type"]).toBe("Offer");
    expect(schema.aggregateRating).toBeUndefined();
    expect(schema.review).toBeUndefined();
  });

  it("Calibration: warns on shared copy above 0.10 and blocks duplicate copy at 0.20", () => {
    const sharedLead = "flexible private office suites gurugram";
    const candidateDescription = `${sharedLead} alphaone alphatwo alphathree alphafour`;
    const siblingDescription = `${sharedLead} betaone betatwo betathree betafour`;
    const partialReport = validateListingSeo(
      { description: candidateDescription },
      [{ title: "Existing workspace", description: siblingDescription }]
    );

    expect(partialReport.maxSimilarity).toBeCloseTo(0.1111, 4);
    expect(partialReport.thresholds.warn).toBe(0.1);
    expect(partialReport.thresholds.block).toBe(0.2);
    expect(partialReport.warnings.map((warning) => warning.code)).toContain(
      "CONTENT_SIMILARITY_WARNING"
    );
    expect(partialReport.blockers.map((blocker) => blocker.code)).not.toContain(
      "CONTENT_TOO_SIMILAR"
    );

    const duplicateReport = validateListingSeo(
      { description: candidateDescription },
      [{ title: "Duplicate workspace", description: candidateDescription }]
    );
    expect(duplicateReport.maxSimilarity).toBe(1);
    expect(duplicateReport.blockers.map((blocker) => blocker.code)).toContain(
      "CONTENT_TOO_SIMILAR"
    );
  });

  it("Criteria 8 & 9: Consultant creates isolated draft, SEO blockers gate submission, and valid SEO submits cleanly", async () => {
    // Consultant A cannot attach unassigned property owned by no one / B
    const forbiddenPropRes = await request(app)
      .post("/api/v1/consultants/me/listings")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        title: "Unauthorized Property Space",
        description: "Short",
        categoryId: String(category._id),
        propertyId: String(propertyUnassigned._id),
        location: { city: "gurugram", area: "Sohna Road", address: "Sector 48" },
        pricing: { basePrice: 9000, unit: "per-seat" },
      });
    expect(forbiddenPropRes.status).toBe(403);

    // Consultant A creates valid draft on propertyA with initial short description
    const draftRes = await request(app)
      .post("/api/v1/consultants/me/listings")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        title: "Horizon Coworking Suites on Golf Course Road",
        description: "Initial short draft copy under 100 words.",
        categoryId: String(category._id),
        propertyId: String(propertyA._id),
        location: { city: "gurugram", area: "Golf Course Road", address: "Tower A, DLF Phase 5" },
        pricing: { basePrice: 11500, currency: "INR", unit: "per-seat" },
        capacity: 40,
      });
    expect(draftRes.status).toBe(201);
    const listingId = draftRes.body.data._id;
    expect(draftRes.body.data.status).toBe("draft");
    expect(draftRes.body.data.isLive).toBe(false);
    expect(draftRes.body.data.slug.length).toBeLessThanOrEqual(60);

    // Consultant B isolation check
    const crossRead = await request(app)
      .get(`/api/v1/consultants/me/listings/${listingId}`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenB}`);
    expect(crossRead.status).toBe(404);

    // Submitting blocked while description < 100 words, <3 images, and missing SEO fields
    const blockedSubmit = await request(app)
      .post(`/api/v1/consultants/me/listings/${listingId}/submit`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`);
    expect(blockedSubmit.status).toBe(400);
    expect(blockedSubmit.body.code).toBe("SEO_VALIDATION_FAILED");
    expect(blockedSubmit.body.blockers.length).toBeGreaterThan(0);

    // Update draft with full compliant SEO, 3 images, 3 alt texts, and >= 120 unique words
    const patchRes = await request(app)
      .patch(`/api/v1/consultants/me/listings/${listingId}/draft`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        description: generateUniqueWords("horizon", 130),
        media: mediaIds.map((id, i) => ({ mediaId: id, order: i })),
        seo: {
          title: "Horizon Coworking Space Golf Course Road Gurugram",
          meta: "Book verified coworking seats and managed executive cabins at Horizon Business Center on Golf Course Road in Gurugram with zero brokerage.",
          h1: "Horizon Coworking Space in Golf Course Road, Gurugram",
          keywords: ["coworking golf course road", "gurugram coworking"],
          altTexts: [
            "Horizon Coworking open workstation zone",
            "Soundproof 8-seater meeting room",
            "Executive private office suite lounge",
          ],
          internalLinks: ["/gurugram/coworking-spaces"],
        },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.seoReport.passed).toBe(true);

    // Submit now succeeds -> pending_review
    const submitRes = await request(app)
      .post(`/api/v1/consultants/me/listings/${listingId}/submit`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe("pending_review");
    expect(submitRes.body.data.isLive).toBe(false);
  });

  it("Criteria 10 & 11: Tier A/B/C live revisions stay online during review; Contact Resolver switches dynamically and blocks personal info", async () => {
    const liveListing = await Listing.create({
      title: "DLF Horizon Managed Office",
      slug: "dlf-horizon-managed-office-gurugram",
      legacySlugs: ["legacy-horizon-office"],
      description: generateUniqueWords("dlfhorizon", 135),
      categoryId: category._id,
      propertyId: propertyA._id,
      effectiveConsultantId: consultantA._id,
      createdByConsultantId: consultantA._id,
      vendorId: null,
      location: { city: "gurugram", area: "Golf Course Road", address: "One Horizon Center" },
      pricing: { basePrice: 14000, currency: "INR", unit: "per-seat" },
      capacity: 60,
      media: mediaIds.map((id, order) => ({ mediaId: id, order })),
      seo: {
        title: "DLF Horizon Coworking Space Golf Course Road Gurugram",
        meta: "Verified managed coworking desks and private offices in Golf Course Road Gurugram with instant tour scheduling and concierge advisory.",
        h1: "DLF Horizon Managed Office Golf Course Road",
        altTexts: ["Reception lobby", "Executive desk floor", "Glass boardroom"],
      },
      status: "approved",
      isLive: true,
    });

    // Tier A availability instant toggle keeps isLive: true
    const tierARes = await request(app)
      .patch(`/api/v1/consultants/me/listings/${liveListing._id}/availability`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({ availability: "temporarily_unavailable" });
    expect(tierARes.status).toBe(200);
    expect(tierARes.body.data.availability).toBe("temporarily_unavailable");

    const afterTierA = await Listing.findById(liveListing._id).lean();
    expect(afterTierA.status).toBe("approved");
    expect(afterTierA.isLive).toBe(true);

    // Tier B copy edits queue for Ops review without changing the live page.
    const tierBDescription = generateUniqueWords("dlfhorizonrevision", 135);
    const tierBRes = await request(app)
      .post(`/api/v1/consultants/me/listings/${liveListing._id}/revisions`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        description: tierBDescription,
        changeSummary: "Refresh workspace description",
      });
    expect(tierBRes.status).toBe(201);
    expect(tierBRes.body.data.tier).toBe("B");

    const publicBeforeTierBApproval = await request(app).get(
      `/api/v1/listings/${liveListing.slug}`
    );
    expect(publicBeforeTierBApproval.body.data.description).toBe(liveListing.description);
    expect(publicBeforeTierBApproval.body.data.isLive).toBe(true);

    const opsApproveTierB = await request(app)
      .patch(`/api/v1/admin/listings/revisions/${tierBRes.body.data._id}/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${opsToken}`)
      .send({});
    expect(opsApproveTierB.status).toBe(200);
    expect(opsApproveTierB.body.data.listing.description).toBe(tierBDescription);
    expect(opsApproveTierB.body.data.listing.publishedRevision).toBe(1);
    expect(opsApproveTierB.body.data.listing.isLive).toBe(true);

    // Tier C pricing revision queued while public listing stays live at 14000
    const tierCRes = await request(app)
      .post(`/api/v1/consultants/me/listings/${liveListing._id}/revisions`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${tokenA}`)
      .send({
        pricing: { basePrice: 16500 },
        changeSummary: "Q4 price update",
      });
    expect(tierCRes.status).toBe(201);
    expect(tierCRes.body.data.tier).toBe("C");

    // Verify public listing is STILL live online with old price while pending!
    const publicBeforeApprove = await request(app).get(
      `/api/v1/listings/${liveListing.slug}`
    );
    expect(publicBeforeApprove.status).toBe(200);
    expect(publicBeforeApprove.body.data.pricing.basePrice).toBe(14000);
    expect(publicBeforeApprove.body.data.isLive).toBe(true);

    // Staff without listing:price cannot approve Tier C (403)
    const staffTryApprove = await request(app)
      .patch(`/api/v1/admin/listings/revisions/${tierCRes.body.data._id}/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${opsToken}`)
      .send({});
    expect(staffTryApprove.status).toBe(403);

    // Super Admin approves Tier C revision -> merged atomically after Tier B, revision=2
    const adminApprove = await request(app)
      .patch(`/api/v1/admin/listings/revisions/${tierCRes.body.data._id}/approve`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({});
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.data.listing.pricing.basePrice).toBe(16500);
    expect(adminApprove.body.data.listing.publishedRevision).toBe(2);
    expect(adminApprove.body.data.listing.isLive).toBe(true);

    const revDoc = await ListingRevision.findById(tierCRes.body.data._id).lean();
    expect(revDoc.status).toBe("approved");

    // Contact resolver: propertyA -> consultantA official contact ONLY (no personal gmail!)
    const contactResA = await request(app).get(`/api/v1/listings/${liveListing.slug}/contact`);
    expect(contactResA.status).toBe(200);
    expect(contactResA.body.data.contact.source).toBe("consultant");
    expect(contactResA.body.data.contact.phone).toBe("+91 98111 22334");
    expect(contactResA.body.data.contact.email).toBe("alpha@i-vantage.in");
    expect(JSON.stringify(contactResA.body)).not.toContain("alpha-personal@gmail.com");
    expect(JSON.stringify(contactResA.body)).not.toContain("9999000011");

    // Admin overrides listing consultant -> switches dynamically to consultantB
    const overrideRes = await request(app)
      .patch(`/api/v1/admin/listings/${liveListing._id}/consultant-override`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ consultantOverrideId: String(consultantB._id), reason: "Cover assignment" });
    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.data.contact.email).toBe("beta@i-vantage.in");

    // Record contact beacon event
    const eventRes = await request(app).post("/api/v1/contact-events").send({
      listingId: String(liveListing._id),
      eventType: "email_click",
      pageUrl: `/gurugram/coworking-spaces/${liveListing.slug}`,
    });
    expect(eventRes.status).toBe(201);
    const savedEvent = await ContactEvent.findById(eventRes.body.data.id).lean();
    expect(String(savedEvent.consultantId)).toBe(String(consultantB._id));
    expect(savedEvent.ipHash).toBeTruthy();

    const draftListing = await Listing.create({
      title: "Non-live Contact Target",
      slug: "non-live-contact-target",
      description: "Draft listing that must not accept public contact events.",
      categoryId: category._id,
      location: { city: "gurugram", area: "Golf Course Road", address: "Draft address" },
      pricing: { basePrice: 10000 },
      propertyId: propertyA._id,
      status: "draft",
      isLive: false,
    });
    const draftEvent = await request(app).post("/api/v1/contact-events").send({
      listingId: String(draftListing._id),
      eventType: "call_click",
    });
    expect(draftEvent.status).toBe(404);

    const invalidOverride = await request(app)
      .patch(`/api/v1/admin/listings/${liveListing._id}/consultant-override`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ consultantOverrideId: String(superAdmin._id), reason: "Invalid user role" });
    expect(invalidOverride.status).toBe(400);

    const missingOverride = await request(app)
      .patch(`/api/v1/admin/listings/${liveListing._id}/consultant-override`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ reason: "Must explicitly choose an override" });
    expect(missingOverride.status).toBe(400);

    const vendorAccount = await User.create({
      name: "Vendor Account",
      email: "vendor-p3@example.com",
      passwordHash: "hash",
      role: "vendor",
      status: "active",
    });
    await ConsultantProfile.create({
      userId: vendorAccount._id,
      slug: "vendor-as-consultant",
      fullName: "Vendor Contact",
      status: "PUBLISHED",
      publicVisible: true,
      officialPhone: "+91 98765 43210",
      officialEmail: "vendor-contact@i-vantage.in",
      contactPublicApproved: true,
    });
    const corruptedOverrideListing = await Listing.create({
      title: "Invalid Consultant Override Listing",
      slug: "invalid-consultant-override-listing",
      description: generateUniqueWords("invalidoverride", 110),
      categoryId: category._id,
      location: { city: "gurugram", area: "Golf Course Road", address: "Test address" },
      pricing: { basePrice: 10000 },
      consultantOverrideId: vendorAccount._id,
      status: "approved",
      isLive: true,
    });
    const nonConsultantContact = await request(app).get(
      `/api/v1/listings/${corruptedOverrideListing.slug}/contact`
    );
    expect(nonConsultantContact.status).toBe(200);
    expect(nonConsultantContact.body.data.contact.source).toBe("company_default");
    expect(nonConsultantContact.body.data.contact.email).toBe(env.ivc.companyDefaultEmail);

    // Suspend consultant B -> immediate fallback to COMPANY_DEFAULT
    await User.updateOne({ _id: consultantB._id }, { $set: { status: "suspended" } });
    const contactFallback = await request(app).get(
      `/api/v1/listings/${liveListing.slug}/contact`
    );
    expect(contactFallback.status).toBe(200);
    expect(contactFallback.body.data.contact.source).toBe("company_default");
    expect(contactFallback.body.data.contact.email).toBe(env.ivc.companyDefaultEmail);

    // Verify legacySlug resolution still works cleanly
    const legacyLookup = await request(app).get("/api/v1/listings/legacy-horizon-office");
    expect(legacyLookup.status).toBe(200);
    expect(legacyLookup.body.data.slug).toBe("dlf-horizon-managed-office-gurugram");

    const auditCount = await AuditLog.countDocuments({
      action: { $in: ["listing_availability_toggled", "listing_revision_submitted", "listing_revision_approved"] },
    });
    expect(auditCount).toBeGreaterThanOrEqual(3);
  });

  it("Criteria 18: Chunked Sitemap returns >50 live listings with real updatedAt and filters out non-live drafts", async () => {
    const bulkDocs = [];
    for (let i = 1; i <= 55; i += 1) {
      bulkDocs.push({
        title: `Sitemap Workspace ${i}`,
        slug: `sitemap-workspace-${i}-gurugram`,
        description: `Sitemap description entry ${i}`,
        categoryId: category._id,
        location: { city: "gurugram", area: "Cyber City", address: `Plot ${i}` },
        pricing: { basePrice: 7000 + i, currency: "INR", unit: "per-seat" },
        status: "approved",
        isLive: true,
      });
    }
    bulkDocs.push({
      title: "Hidden Draft Not In Sitemap",
      slug: "hidden-draft-not-in-sitemap",
      description: "Draft description",
      categoryId: category._id,
      location: { city: "gurugram", area: "Cyber City", address: "Plot 999" },
      pricing: { basePrice: 8000, currency: "INR", unit: "per-seat" },
      status: "draft",
      isLive: false,
    });
    const insertedListings = await Listing.insertMany(bulkDocs);

    const chunk1Full = await request(app).get("/api/v1/listings/sitemap?chunk=1&limit=5000");
    expect(chunk1Full.status).toBe(200);
    expect(chunk1Full.body.data.length).toBe(55);
    expect(chunk1Full.body.pagination.total).toBe(55);
    expect(chunk1Full.body.data[0].url).toMatch(/^\/gurugram\/coworking-spaces\/sitemap-workspace-/);
    const firstListing = insertedListings[0];
    const firstSitemapEntry = chunk1Full.body.data.find(
      (entry) => entry.slug === firstListing.slug
    );
    expect(firstSitemapEntry).toBeTruthy();
    expect(Date.parse(firstSitemapEntry.updatedAt)).toBe(firstListing.updatedAt.getTime());

    const page1 = await request(app).get("/api/v1/listings/sitemap?chunk=1&limit=30");
    const page2 = await request(app).get("/api/v1/listings/sitemap?chunk=2&limit=30");
    expect(page1.body.data.length).toBe(30);
    expect(page2.body.data.length).toBe(25);
    expect(page1.body.pagination.chunks).toBe(2);
  });

  it("returns an entire suspended consultant assignment to the company pool atomically", async () => {
    propertyA.assignmentHistory.push({
      consultantId: consultantA._id,
      from: new Date("2026-10-01T00:00:00.000Z"),
      assignedBy: superAdmin._id,
    });
    await propertyA.save();

    const listing = await Listing.create({
      title: "Suspension Reallocation Workspace",
      slug: "suspension-reallocation-workspace",
      description: generateUniqueWords("suspension", 110),
      categoryId: category._id,
      location: { city: "gurugram", area: "Golf Course Road", address: "Tower A" },
      pricing: { basePrice: 10000 },
      propertyId: propertyA._id,
      status: "approved",
      isLive: true,
      publishedAt: new Date("2026-10-01T00:00:00.000Z"),
      consultantOverrideId: consultantA._id,
      effectiveConsultantId: consultantA._id,
    });
    const openLead = await MarketplaceLead.create({
      listingId: listing._id,
      propertyId: propertyA._id,
      name: "Open Workspace Lead",
      phone: "9811100009",
      source: "marketplace_enquiry",
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "contacted",
    });
    const closedLead = await MarketplaceLead.create({
      listingId: listing._id,
      propertyId: propertyA._id,
      name: "Closed Workspace Lead",
      phone: "9811100010",
      source: "marketplace_enquiry",
      assignedConsultantId: consultantA._id,
      originalConsultantId: consultantA._id,
      status: "booking_confirmed",
    });

    const suspension = await request(app)
      .patch(`/api/v1/admin/consultants/${consultantA._id}/suspend`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .send({ reason: "Compliance hold" });

    expect(suspension.status).toBe(200);
    const property = await Property.findById(propertyA._id).lean();
    expect(property.consultantId).toBeNull();
    expect(property.status).toBe("unassigned");
    expect(property.assignmentHistory[0].to).toBeTruthy();

    const updatedListing = await Listing.findById(listing._id).lean();
    expect(updatedListing.consultantOverrideId).toBeNull();
    expect(updatedListing.effectiveConsultantId).toBeNull();

    const updatedOpenLead = await MarketplaceLead.findById(openLead._id).lean();
    expect(updatedOpenLead.assignedConsultantId).toBeNull();
    expect(String(updatedOpenLead.originalConsultantId)).toBe(String(consultantA._id));
    expect(updatedOpenLead.assignmentHistory).toHaveLength(1);

    const updatedClosedLead = await MarketplaceLead.findById(closedLead._id).lean();
    expect(String(updatedClosedLead.assignedConsultantId)).toBe(String(consultantA._id));
    expect(updatedClosedLead.assignmentHistory).toHaveLength(0);

    const fallback = await request(app).get(`/api/v1/listings/${listing.slug}/contact`);
    expect(fallback.status).toBe(200);
    expect(fallback.body.data.contact.source).toBe("company_default");
    expect(JSON.stringify(fallback.body)).not.toContain(consultantA.email);
    expect(await AuditLog.countDocuments({ action: "consultant_suspended" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "property_unassigned" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "lead_unassigned" })).toBe(1);
  });
});
