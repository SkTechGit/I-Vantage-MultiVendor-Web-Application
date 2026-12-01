import mongoose from "mongoose";
import ApiError from "../../utils/ApiError.js";
import { scopedToConsultant } from "../../utils/scopedQuery.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import { createNotification } from "../notifications/notification.service.js";
import realtimeHub from "../realtime/realtime.hub.js";
import Property from "../properties/property.model.js";
import MarketplaceCategory from "../marketplace-categories/category.model.js";
import User from "../users/user.model.js";
import Listing from "./listing.model.js";
import ListingRevision from "./listingRevision.model.js";
import {
  buildWordBoundarySlug,
  generateSeoListingSlug,
  SEO_MAX_SLUG_LENGTH,
  validateListingSeo,
} from "../seo/seo.engine.js";
import {
  consultantCreateListingSchema,
  consultantUpdateDraftSchema,
  consultantAvailabilitySchema,
  consultantRevisionSubmitSchema,
  adminConsultantOverrideSchema,
  adminRejectRevisionSchema,
} from "./listing.validation.js";
import {
  resolveEffectiveConsultantId,
  resolvePublicContact,
} from "./listingContact.service.js";

const TIER_C_FIELDS = new Set([
  "pricing",
  "location",
  "categoryId",
  "capacity",
  "consultantOverrideId",
  "propertyId",
  "slug",
]);

const REVISION_UPDATABLE_FIELDS = [
  "title",
  "description",
  "categoryId",
  "location",
  "pricing",
  "capacity",
  "serviceIds",
  "amenityIds",
  "customAmenities",
  "media",
  "availability",
  "seo",
  "slug",
];

/**
 * Classifies live edit fields into Tier A (instant), B (Ops review), or C (Admin review).
 */
export function classifyRevisionTier(changedKeys = []) {
  if (changedKeys.some((key) => TIER_C_FIELDS.has(key))) {
    return "C";
  }
  if (changedKeys.length > 0 && changedKeys.every((key) => key === "availability")) {
    return "A";
  }
  return "B";
}

function stableClone(val) {
  if (val === undefined) return undefined;
  return JSON.parse(JSON.stringify(val));
}

function buildDiff(existingDoc, updates) {
  const plain = existingDoc.toObject ? existingDoc.toObject() : existingDoc;
  const diff = {};
  for (const [key, nextVal] of Object.entries(updates)) {
    if (nextVal === undefined) continue;
    let currentVal = plain[key];
    if (key === "location" && currentVal && typeof nextVal === "object") {
      currentVal = { ...currentVal };
    } else if (key === "pricing" && currentVal && typeof nextVal === "object") {
      currentVal = { ...currentVal };
    } else if (key === "seo" && currentVal && typeof nextVal === "object") {
      currentVal = { ...currentVal };
    }

    const fromJson = JSON.stringify(currentVal ?? null);
    const toJson = JSON.stringify(nextVal ?? null);
    if (fromJson !== toJson) {
      diff[key] = {
        from: stableClone(currentVal ?? null),
        to: stableClone(nextVal ?? null),
      };
    }
  }
  return diff;
}

function mergeNestedListingField(listing, key, val) {
  if (key === "location") {
    const base = listing.location?.toObject ? listing.location.toObject() : listing.location || {};
    return { ...base, ...val };
  }
  if (key === "pricing") {
    const base = listing.pricing?.toObject ? listing.pricing.toObject() : listing.pricing || {};
    return { ...base, ...val };
  }
  if (key === "seo") {
    const base = listing.seo?.toObject ? listing.seo.toObject() : listing.seo || {};
    return { ...base, ...val };
  }
  return val;
}

async function ensureUniqueSeoSlug({ desiredSlug, title, area, city, categoryName, excludeId = null }) {
  let base = generateSeoListingSlug({ slug: desiredSlug, title, area, city, categoryName });
  if (!base) {
    base = "workspace";
  }

  let candidate = base;
  let counter = 1;
  while (
    await Listing.exists({
      slug: candidate,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    const suffix = `-${counter++}`;
    const maxBase = SEO_MAX_SLUG_LENGTH - suffix.length;
    const trimmed = buildWordBoundarySlug(base, maxBase) || base.slice(0, maxBase);
    candidate = `${trimmed}${suffix}`;
  }
  return candidate;
}

async function loadSiblingsAndCategory(candidate, excludeId = null) {
  const catId = candidate?.categoryId?._id || candidate?.categoryId;
  const [catDoc, siblings] = await Promise.all([
    catId && mongoose.Types.ObjectId.isValid(catId)
      ? MarketplaceCategory.findById(catId).select("name slug").lean()
      : null,
    Listing.find({
      status: { $ne: "deleted" },
      ...(excludeId && mongoose.Types.ObjectId.isValid(excludeId)
        ? { _id: { $ne: excludeId } }
        : {}),
    })
      .select("_id title slug description seo")
      .lean(),
  ]);

  return {
    categoryName: catDoc?.name || candidate?.categoryName || "",
    siblings,
  };
}

export async function runListingSeoEvaluation(candidate, excludeId = null) {
  const { categoryName, siblings } = await loadSiblingsAndCategory(candidate, excludeId);
  return validateListingSeo(
    {
      ...candidate,
      categoryName,
    },
    siblings
  );
}

async function getConsultantOwnedFilter(req, extra = {}) {
  const normalizedRole = req.user?.role === "superadmin" ? "super_admin" : req.user?.role;
  if (normalizedRole === "super_admin") {
    return { status: { $ne: "deleted" }, ...extra };
  }

  const assignedPropertyIds = await Property.find(scopedToConsultant(req, "consultantId")).distinct(
    "_id"
  );

  return {
    status: { $ne: "deleted" },
    ...extra,
    $or: [
      scopedToConsultant(req, "effectiveConsultantId"),
      scopedToConsultant(req, "consultantOverrideId"),
      scopedToConsultant(req, "createdByConsultantId"),
      ...(assignedPropertyIds.length > 0 ? [{ propertyId: { $in: assignedPropertyIds } }] : []),
    ],
  };
}

function toConsultantListingView(listingDoc, pendingRevisions = []) {
  const l = listingDoc.toObject ? listingDoc.toObject() : listingDoc;
  return {
    ...l,
    _id: String(l._id),
    id: String(l._id),
    availability: l.availability || "available",
    seo: l.seo || { title: "", meta: "", h1: "", keywords: [], altTexts: [], internalLinks: [] },
    publishedRevision: l.publishedRevision || 0,
    pendingRevisionsCount: pendingRevisions.length,
    pendingRevisions,
  };
}

/**
 * Shared live-edit revision helper used by both Consultants and Vendors (F-10).
 * Keeps live listing online while pending revision sits in Admin/Ops queue.
 */
export async function createLiveEditRevision({
  listing,
  rawUpdates,
  requestedBy,
  requestedByModel = "MarketplaceUser",
  changeSummary = "",
  actorEmail = "",
  portal = "consultant_portal",
}) {
  const mergedUpdates = {};
  for (const field of REVISION_UPDATABLE_FIELDS) {
    if (rawUpdates[field] !== undefined) {
      mergedUpdates[field] = mergeNestedListingField(listing, field, rawUpdates[field]);
    }
  }

  if (mergedUpdates.slug !== undefined) {
    mergedUpdates.slug = await ensureUniqueSeoSlug({
      desiredSlug: mergedUpdates.slug,
      title: mergedUpdates.title || listing.title,
      area: mergedUpdates.location?.area || listing.location?.area,
      city: mergedUpdates.location?.city || listing.location?.city,
      excludeId: listing._id,
    });
  }

  const diff = buildDiff(listing, mergedUpdates);
  const changedKeys = Object.keys(diff);

  if (changedKeys.length === 0) {
    throw new ApiError(400, "No effective field changes detected for revision.");
  }

  const tier = classifyRevisionTier(changedKeys);
  if (tier === "A") {
    listing.availability = mergedUpdates.availability;
    listing.lastEditedBy = requestedBy;
    await listing.save();

    await recordAuditLog({
      action: "listing_availability_toggled",
      portal,
      performedBy: requestedBy,
      targetEmail: actorEmail,
      metadata: {
        listingId: listing._id,
        availability: listing.availability,
      },
    });

    return { appliedInstantly: true, listing, revision: null };
  }

  const listingPlain = listing.toObject ? listing.toObject() : listing;
  const candidate = {
    ...listingPlain,
    ...mergedUpdates,
    location: mergedUpdates.location || listingPlain.location,
    pricing: mergedUpdates.pricing || listingPlain.pricing,
    seo: mergedUpdates.seo || listingPlain.seo,
  };
  const seoReport = await runListingSeoEvaluation(candidate, listing._id);

  // Enforce strict blockers for anti-cannibalization & modified SEO fields
  const blockingCodes = new Set(["CONTENT_TOO_SIMILAR", "SEO_TITLE_DUPLICATE", "SEO_META_DUPLICATE", "SLUG_DUPLICATE", "SLUG_INVALID", "PRICE_INVALID"]);
  if (changedKeys.includes("description")) blockingCodes.add("DESCRIPTION_TOO_SHORT");
  if (changedKeys.includes("location")) blockingCodes.add("LOCATION_INCOMPLETE");
  if (changedKeys.includes("media")) blockingCodes.add("MEDIA_MINIMUM");
  if (changedKeys.includes("seo")) {
    blockingCodes.add("SEO_TITLE_LENGTH");
    blockingCodes.add("SEO_TITLE_CONTEXT");
    blockingCodes.add("SEO_META_LENGTH");
    if (mergedUpdates.seo?.altTexts?.length) blockingCodes.add("ALT_TEXT_MISSING");
  }

  const relevantBlockers = seoReport.blockers.filter((b) => blockingCodes.has(b.code));
  if (relevantBlockers.length > 0) {
    throw new ApiError(
      400,
      relevantBlockers[0].message || "Live revision failed SEO/quality checks.",
      "SEO_REVISION_BLOCKED",
      { ...seoReport, relevantBlockers }
    );
  }

  const revision = await ListingRevision.create({
    listingId: listing._id,
    propertyId: listing.propertyId || null,
    tier,
    status: "pending",
    payload: mergedUpdates,
    diff,
    seoReport,
    changeSummary: String(changeSummary || "").trim(),
    requestedBy,
    requestedByModel,
  });

  await recordAuditLog({
    action: "listing_revision_submitted",
    portal,
    performedBy: requestedBy,
    targetEmail: actorEmail,
    metadata: {
      listingId: listing._id,
      revisionId: revision._id,
      tier,
      changedFields: changedKeys,
    },
  });

  try {
    await createNotification({
      audience: "admin",
      title: `Tier ${tier} Listing Revision Queued`,
      message: `${listing.title} has a live revision awaiting review (${changedKeys.join(", ")}). Live listing remains online.`,
      category: "listing",
      priority: tier === "C" ? "high" : "normal",
      actionUrl: "/admin/listings/revisions",
      metadata: {
        listingId: String(listing._id),
        revisionId: String(revision._id),
        tier,
      },
    });
  } catch {}

  try {
    realtimeHub.broadcastToRoles(["super_admin"], "listings", "LISTING_REVISION_SUBMITTED", {
      listingId: String(listing._id),
      revisionId: String(revision._id),
      tier,
      title: listing.title,
      timestamp: Date.now(),
    });
  } catch {}

  return { appliedInstantly: false, listing, revision };
}

/* -------------------------------------------------------------------------- */
/*                      Consultant Scoped Listing Console                     */
/* -------------------------------------------------------------------------- */

export async function getConsultantListings(req, query = {}) {
  const { status, availability, search, page = 1, limit = 50 } = query;
  const baseFilter = await getConsultantOwnedFilter(req);

  const filter = { ...baseFilter };
  if (status && status !== "all") {
    filter.status = status;
  }
  if (availability && availability !== "all") {
    filter.availability = availability;
  }
  if (search && String(search).trim()) {
    const escaped = String(search)
      .trim()
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { title: { $regex: escaped, $options: "i" } },
          { slug: { $regex: escaped, $options: "i" } },
          { "location.city": { $regex: escaped, $options: "i" } },
          { "location.area": { $regex: escaped, $options: "i" } },
        ],
      },
    ];
  }

  const numericPage = Math.max(1, Number(page) || 1);
  const numericLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const skip = (numericPage - 1) * numericLimit;

  const [listings, total] = await Promise.all([
    Listing.find(filter)
      .populate("categoryId", "name slug icon")
      .populate("propertyId", "name city area consultantId")
      .populate("media.mediaId", "secureUrl")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(numericLimit),
    Listing.countDocuments(filter),
  ]);

  const listingIds = listings.map((l) => l._id);
  const pendingRevisions = listingIds.length
    ? await ListingRevision.find({ listingId: { $in: listingIds }, status: "pending" })
        .sort({ createdAt: -1 })
        .lean()
    : [];

  const revByListing = new Map();
  for (const rev of pendingRevisions) {
    const key = String(rev.listingId);
    if (!revByListing.has(key)) revByListing.set(key, []);
    revByListing.get(key).push(rev);
  }

  return {
    listings: listings.map((l) => toConsultantListingView(l, revByListing.get(String(l._id)) || [])),
    pagination: {
      total,
      page: numericPage,
      pages: Math.ceil(total / numericLimit) || 1,
      limit: numericLimit,
    },
  };
}

export async function getConsultantListingById(req, listingId) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const filter = await getConsultantOwnedFilter(req, { _id: listingId });
  const listing = await Listing.findOne(filter)
    .populate("categoryId", "name slug icon")
    .populate("propertyId", "name city area address consultantId status")
    .populate("serviceIds", "name size price unit")
    .populate("amenityIds", "name icon")
    .populate("media.mediaId", "secureUrl width height format");

  if (!listing) {
    throw new ApiError(404, "Listing not found or outside your assigned portfolio.");
  }

  const [revisions, seoReport, contact] = await Promise.all([
    ListingRevision.find({ listingId: listing._id }).sort({ createdAt: -1 }).limit(20).lean(),
    runListingSeoEvaluation(listing.toObject(), listing._id),
    resolvePublicContact(listing),
  ]);

  return {
    ...toConsultantListingView(
      listing,
      revisions.filter((r) => r.status === "pending")
    ),
    revisions,
    seoReport,
    resolvedContact: contact,
  };
}

export async function createConsultantListingDraft(req, payload) {
  const parsed = consultantCreateListingSchema.parse(payload);
  let verifiedProperty = null;

  if (parsed.propertyId) {
    const propFilter =
      req.user.role === "super_admin"
        ? { _id: parsed.propertyId }
        : scopedToConsultant(req, "consultantId", { _id: parsed.propertyId });
    verifiedProperty = await Property.findOne(propFilter).select("consultantId city area").lean();
    if (!verifiedProperty) {
      throw new ApiError(403, "You can only link listings to properties assigned to you.");
    }
  }

  const catDoc = await MarketplaceCategory.findById(parsed.categoryId).select("name").lean();
  const slug = await ensureUniqueSeoSlug({
    desiredSlug: parsed.slug,
    title: parsed.title,
    area: parsed.location?.area || verifiedProperty?.area,
    city: parsed.location?.city || verifiedProperty?.city,
    categoryName: catDoc?.name,
  });

  const effectiveConsultantId = verifiedProperty?.consultantId || req.user._id;

  const listing = await Listing.create({
    title: parsed.title,
    description: parsed.description || "",
    categoryId: parsed.categoryId,
    location: parsed.location,
    pricing: parsed.pricing,
    ...(parsed.capacity !== undefined ? { capacity: parsed.capacity } : {}),
    ...(parsed.serviceIds !== undefined ? { serviceIds: parsed.serviceIds } : {}),
    ...(parsed.amenityIds !== undefined ? { amenityIds: parsed.amenityIds } : {}),
    ...(parsed.customAmenities !== undefined ? { customAmenities: parsed.customAmenities } : {}),
    ...(parsed.media !== undefined ? { media: parsed.media } : {}),
    availability: parsed.availability || "available",
    seo: parsed.seo || {},
    propertyId: verifiedProperty?._id || null,
    createdByConsultantId: req.user._id,
    effectiveConsultantId,
    vendorId: null,
    slug,
    status: "draft",
    isLive: false,
    lastEditedBy: req.user._id,
  });

  await recordAuditLog({
    action: "listing_created",
    portal: "consultant_portal",
    performedBy: req.user._id,
    targetEmail: req.user.email,
    metadata: {
      listingId: listing._id,
      propertyId: listing.propertyId,
      slug: listing.slug,
      status: "draft",
    },
  });

  const seoReport = await runListingSeoEvaluation(listing.toObject(), listing._id);
  return {
    listing: toConsultantListingView(listing, []),
    seoReport,
  };
}

export async function updateConsultantListingDraft(req, listingId, payload) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const parsed = consultantUpdateDraftSchema.parse(payload);
  const filter = await getConsultantOwnedFilter(req, { _id: listingId });
  const listing = await Listing.findOne(filter);

  if (!listing) {
    throw new ApiError(404, "Listing not found or access denied.");
  }

  if (listing.status === "approved" && listing.isLive) {
    throw new ApiError(
      400,
      "Live listings cannot be edited directly. Use the Tier B/C revision flow or Tier A availability toggle so the live page stays online."
    );
  }

  if (parsed.propertyId !== undefined) {
    if (parsed.propertyId === null) {
      listing.propertyId = null;
    } else {
      const propFilter =
        req.user.role === "super_admin"
          ? { _id: parsed.propertyId }
          : scopedToConsultant(req, "consultantId", { _id: parsed.propertyId });
      const prop = await Property.findOne(propFilter).select("consultantId").lean();
      if (!prop) {
        throw new ApiError(403, "Selected property is not assigned to you.");
      }
      listing.propertyId = prop._id;
    }
  }

  const editableFields = [
    "title",
    "description",
    "categoryId",
    "location",
    "pricing",
    "capacity",
    "serviceIds",
    "amenityIds",
    "customAmenities",
    "media",
    "availability",
    "seo",
  ];
  for (const field of editableFields) {
    if (parsed[field] !== undefined) {
      listing[field] = mergeNestedListingField(listing, field, parsed[field]);
    }
  }

  if (parsed.slug !== undefined && parsed.slug !== listing.slug) {
    listing.slug = await ensureUniqueSeoSlug({
      desiredSlug: parsed.slug,
      title: listing.title,
      area: listing.location?.area,
      city: listing.location?.city,
      excludeId: listing._id,
    });
  }

  listing.effectiveConsultantId =
    (await resolveEffectiveConsultantId(listing)) || listing.effectiveConsultantId || req.user._id;
  listing.lastEditedBy = req.user._id;

  await listing.save();

  await recordAuditLog({
    action: "listing_updated",
    portal: "consultant_portal",
    performedBy: req.user._id,
    targetEmail: req.user.email,
    metadata: {
      listingId: listing._id,
      status: listing.status,
    },
  });

  const seoReport = await runListingSeoEvaluation(listing.toObject(), listing._id);
  return {
    listing: toConsultantListingView(listing, []),
    seoReport,
  };
}

export async function runConsultantListingSeoCheck(req, listingIdOrPreview, overridePayload = {}) {
  const parsed = consultantUpdateDraftSchema.parse(overridePayload || {});

  if (listingIdOrPreview === "preview") {
    return runListingSeoEvaluation(parsed, null);
  }

  if (!mongoose.Types.ObjectId.isValid(listingIdOrPreview)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const filter = await getConsultantOwnedFilter(req, { _id: listingIdOrPreview });
  const listing = await Listing.findOne(filter).lean();
  if (!listing) {
    throw new ApiError(404, "Listing not found or access denied.");
  }

  const mergedCandidate = {
    ...listing,
    ...parsed,
    location: parsed.location ? { ...listing.location, ...parsed.location } : listing.location,
    pricing: parsed.pricing ? { ...listing.pricing, ...parsed.pricing } : listing.pricing,
    seo: parsed.seo ? { ...listing.seo, ...parsed.seo } : listing.seo,
  };

  return runListingSeoEvaluation(mergedCandidate, listing._id);
}

export async function submitConsultantListingForReview(req, listingId) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const filter = await getConsultantOwnedFilter(req, { _id: listingId });
  const listing = await Listing.findOne(filter);

  if (!listing) {
    throw new ApiError(404, "Listing not found or access denied.");
  }

  if (listing.status === "approved" && listing.isLive) {
    throw new ApiError(400, "Listing is already approved and live. Submit a revision for changes.");
  }

  const seoReport = await runListingSeoEvaluation(listing.toObject(), listing._id);
  if (!seoReport.passed) {
    throw new ApiError(
      400,
      "SEO checklist blockers must be resolved before submitting for review.",
      "SEO_VALIDATION_FAILED",
      seoReport
    );
  }

  listing.status = "pending_review";
  listing.rejectionReason = "";
  listing.lastEditedBy = req.user._id;
  await listing.save();

  await recordAuditLog({
    action: "listing_submitted_for_review",
    portal: "consultant_portal",
    performedBy: req.user._id,
    targetEmail: req.user.email,
    metadata: {
      listingId: listing._id,
      slug: listing.slug,
      seoScore: seoReport.score,
    },
  });

  try {
    await createNotification({
      audience: "admin",
      title: "New Consultant Listing Awaiting Review",
      message: `${listing.title} (${listing.location?.city || "India"}) passed SEO checks (${seoReport.score}/100) and is ready for approval.`,
      category: "listing",
      priority: "high",
      actionUrl: "/admin/approvals",
      metadata: {
        listingId: String(listing._id),
        consultantId: String(req.user._id),
        seoScore: seoReport.score,
      },
    });
  } catch {}

  try {
    realtimeHub.broadcastToRoles(["super_admin"], "listings", "LISTING_SUBMITTED_FOR_REVIEW", {
      listingId: String(listing._id),
      title: listing.title,
      consultantId: String(req.user._id),
      timestamp: Date.now(),
    });
  } catch {}

  return {
    listing: toConsultantListingView(listing, []),
    seoReport,
  };
}

export async function toggleConsultantListingAvailability(req, listingId, payload) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const parsed = consultantAvailabilitySchema.parse(payload);
  const filter = await getConsultantOwnedFilter(req, { _id: listingId });
  const listing = await Listing.findOne(filter);

  if (!listing) {
    throw new ApiError(404, "Listing not found or access denied.");
  }

  listing.availability = parsed.availability;
  listing.lastEditedBy = req.user._id;
  await listing.save();

  await recordAuditLog({
    action: "listing_availability_toggled",
    portal: "consultant_portal",
    performedBy: req.user._id,
    targetEmail: req.user.email,
    metadata: {
      listingId: listing._id,
      availability: listing.availability,
    },
  });

  try {
    realtimeHub.broadcast("listings", "LISTING_STATUS_CHANGED", {
      listingId: String(listing._id),
      availability: listing.availability,
      isLive: listing.isLive,
      timestamp: Date.now(),
    });
  } catch {}

  return toConsultantListingView(listing, []);
}

export async function submitConsultantListingRevision(req, listingId, payload) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const parsed = consultantRevisionSubmitSchema.parse(payload);
  const { changeSummary, ...rawUpdates } = parsed;

  const filter = await getConsultantOwnedFilter(req, { _id: listingId });
  const listing = await Listing.findOne(filter);

  if (!listing) {
    throw new ApiError(404, "Listing not found or access denied.");
  }

  const result = await createLiveEditRevision({
    listing,
    rawUpdates,
    requestedBy: req.user._id,
    requestedByModel: "MarketplaceUser",
    changeSummary,
    actorEmail: req.user.email,
    portal: "consultant_portal",
  });

  return result;
}

/* -------------------------------------------------------------------------- */
/*                       Admin Revision Queue & Overrides                     */
/* -------------------------------------------------------------------------- */

export async function getAdminListingRevisions(query = {}) {
  const { status = "pending", tier, listingId, page = 1, limit = 50 } = query;
  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (tier && ["A", "B", "C"].includes(String(tier).toUpperCase())) {
    filter.tier = String(tier).toUpperCase();
  }
  if (listingId && mongoose.Types.ObjectId.isValid(listingId)) {
    filter.listingId = listingId;
  }

  const numericPage = Math.max(1, Number(page) || 1);
  const numericLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const skip = (numericPage - 1) * numericLimit;

  const [revisions, total] = await Promise.all([
    ListingRevision.find(filter)
      .populate({
        path: "listingId",
        select: "title slug status isLive availability location pricing publishedRevision",
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(numericLimit)
      .lean(),
    ListingRevision.countDocuments(filter),
  ]);

  const userIds = Array.from(
    new Set(revisions.map((r) => String(r.requestedBy)).filter((id) => mongoose.Types.ObjectId.isValid(id)))
  );
  const users = userIds.length
    ? await mongoose.model("MarketplaceUser").find({ _id: { $in: userIds } }).select("name fullName email businessName role").lean()
    : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return {
    revisions: revisions.map((r) => ({
      ...r,
      _id: String(r._id),
      requester: userMap.get(String(r.requestedBy)) || null,
    })),
    pagination: {
      total,
      page: numericPage,
      pages: Math.ceil(total / numericLimit) || 1,
      limit: numericLimit,
    },
  };
}

export async function approveListingRevision(revisionId, adminUser) {
  if (!mongoose.Types.ObjectId.isValid(revisionId)) {
    throw new ApiError(400, "Invalid revision ID.");
  }

  const session = await mongoose.startSession();
  let updatedListing = null;
  let approvedRevision = null;

  try {
    await session.withTransaction(async () => {
      const revision = await ListingRevision.findById(revisionId).session(session);
      if (!revision) {
        throw new ApiError(404, "Revision not found.");
      }
      if (revision.status !== "pending") {
        throw new ApiError(400, `Revision has already been ${revision.status}.`);
      }

      const isSuperAdmin = adminUser.role === "super_admin";
      if (revision.tier === "C" && !isSuperAdmin) {
        const perms = Array.isArray(adminUser.permissions) ? adminUser.permissions : [];
        if (!perms.includes("listing:price")) {
          throw new ApiError(
            403,
            "Tier C price/location/property revisions require 'listing:price' or Super Admin approval."
          );
        }
      }

      const listing = await Listing.findById(revision.listingId).session(session);
      if (!listing) {
        throw new ApiError(404, "Target listing no longer exists.");
      }

      const payload = revision.payload || {};
      const oldSlug = listing.slug;

      for (const field of REVISION_UPDATABLE_FIELDS) {
        if (payload[field] !== undefined) {
          listing[field] = mergeNestedListingField(listing, field, payload[field]);
        }
      }

      if (payload.slug && payload.slug !== oldSlug && oldSlug) {
        const legacy = new Set(listing.legacySlugs || []);
        legacy.add(oldSlug);
        listing.legacySlugs = Array.from(legacy);
      }

      listing.publishedRevision = Number(listing.publishedRevision || 0) + 1;
      listing.lastEditedBy = adminUser._id;
      listing.effectiveConsultantId =
        (await resolveEffectiveConsultantId(listing)) || listing.effectiveConsultantId;

      await listing.save({ session });

      revision.status = "approved";
      revision.reviewedBy = adminUser._id;
      revision.reviewedAt = new Date();
      await revision.save({ session });

      await ListingRevision.updateMany(
        {
          listingId: listing._id,
          _id: { $ne: revision._id },
          status: "pending",
        },
        {
          $set: {
            status: "superseded",
            reviewedBy: adminUser._id,
            reviewedAt: new Date(),
          },
        },
        { session }
      );

      await recordAuditLog({
        action: "listing_revision_approved",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetEmail: adminUser.email,
        session,
        metadata: {
          revisionId: revision._id,
          listingId: listing._id,
          tier: revision.tier,
          publishedRevision: listing.publishedRevision,
        },
      });

      updatedListing = listing.toObject();
      approvedRevision = revision.toObject();
    });
  } finally {
    await session.endSession();
  }

  try {
    await createNotification({
      recipientId: approvedRevision.requestedBy,
      audience: "consultant",
      title: "Listing Revision Published",
      message: `Your Tier ${approvedRevision.tier} revision for "${updatedListing.title}" is now live (Rev #${updatedListing.publishedRevision}).`,
      category: "listing",
      priority: "normal",
      actionUrl: `/consultants/dashboard/listings/${String(updatedListing._id)}`,
      metadata: {
        listingId: String(updatedListing._id),
        revisionId: String(approvedRevision._id),
      },
    });
  } catch {}

  try {
    realtimeHub.broadcast("listings", "LISTING_STATUS_CHANGED", {
      listingId: String(updatedListing._id),
      isLive: updatedListing.isLive,
      publishedRevision: updatedListing.publishedRevision,
      timestamp: Date.now(),
    });
  } catch {}

  return {
    revision: approvedRevision,
    listing: updatedListing,
  };
}

export async function rejectListingRevision(revisionId, body, adminUser) {
  if (!mongoose.Types.ObjectId.isValid(revisionId)) {
    throw new ApiError(400, "Invalid revision ID.");
  }

  const parsed = adminRejectRevisionSchema.parse(body);
  const revision = await ListingRevision.findById(revisionId);
  if (!revision) {
    throw new ApiError(404, "Revision not found.");
  }
  if (revision.status !== "pending") {
    throw new ApiError(400, `Revision has already been ${revision.status}.`);
  }

  revision.status = "rejected";
  revision.rejectionReason = parsed.reason;
  revision.reviewedBy = adminUser._id;
  revision.reviewedAt = new Date();
  await revision.save();

  const listing = await Listing.findById(revision.listingId).select("title").lean();

  await recordAuditLog({
    action: "listing_revision_rejected",
    portal: "admin_portal",
    performedBy: adminUser._id,
    targetEmail: adminUser.email,
    metadata: {
      revisionId: revision._id,
      listingId: revision.listingId,
      tier: revision.tier,
      reason: parsed.reason,
    },
  });

  try {
    await createNotification({
      recipientId: revision.requestedBy,
      audience: "consultant",
      title: "Listing Revision Needs Changes",
      message: `Revision for "${listing?.title || "Listing"}" was declined: ${parsed.reason}`,
      category: "listing",
      priority: "high",
      actionUrl: `/consultants/dashboard/listings/${String(revision.listingId)}`,
      metadata: {
        listingId: String(revision.listingId),
        revisionId: String(revision._id),
        reason: parsed.reason,
      },
    });
  } catch {}

  return revision;
}

export async function setAdminListingConsultantOverride(listingId, body, adminUser) {
  if (!mongoose.Types.ObjectId.isValid(listingId)) {
    throw new ApiError(400, "Invalid listing ID.");
  }

  const parsed = adminConsultantOverrideSchema.parse(body);
  const session = await mongoose.startSession();
  let updatedListing;
  let previousOverride = null;

  try {
    await session.withTransaction(async () => {
      const listing = await Listing.findById(listingId).session(session);
      if (!listing) {
        throw new ApiError(404, "Listing not found.");
      }

      const targetConsultantId = parsed.consultantOverrideId || null;
      if (targetConsultantId) {
        const consultant = await User.findById(targetConsultantId)
          .select("role status")
          .session(session)
          .lean();
        if (!consultant || consultant.role !== "consultant" || consultant.status !== "active") {
          throw new ApiError(400, "Listing override must target an active consultant.");
        }
      }

      previousOverride = listing.consultantOverrideId
        ? String(listing.consultantOverrideId)
        : null;
      listing.consultantOverrideId = targetConsultantId;

      if (targetConsultantId) {
        listing.effectiveConsultantId = targetConsultantId;
      } else if (listing.propertyId) {
        const property = await Property.findById(listing.propertyId)
          .select("consultantId")
          .session(session)
          .lean();
        listing.effectiveConsultantId = property?.consultantId || null;
      } else {
        listing.effectiveConsultantId = null;
      }

      listing.lastEditedBy = adminUser._id;
      await listing.save({ session });

      await recordAuditLog({
        action: "listing_updated",
        portal: "admin_portal",
        performedBy: adminUser._id,
        targetEmail: adminUser.email,
        session,
        metadata: {
          listingId: listing._id,
          previousOverride,
          consultantOverrideId: listing.consultantOverrideId,
          effectiveConsultantId: listing.effectiveConsultantId,
          reason: parsed.reason || "",
        },
      });

      updatedListing = listing.toObject();
    });
  } finally {
    await session.endSession();
  }

  const contact = await resolvePublicContact(updatedListing);

  try {
    realtimeHub.broadcast("listings", "LISTING_STATUS_CHANGED", {
      listingId: String(updatedListing._id),
      isLive: updatedListing.isLive,
      timestamp: Date.now(),
    });
  } catch {}

  return {
    listingId: String(updatedListing._id),
    consultantOverrideId: updatedListing.consultantOverrideId,
    effectiveConsultantId: updatedListing.effectiveConsultantId,
    contact,
  };
}
