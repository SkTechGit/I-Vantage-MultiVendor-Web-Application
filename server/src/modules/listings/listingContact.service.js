import crypto from "crypto";
import mongoose from "mongoose";
import env from "../../config/env.config.js";
import ApiError from "../../utils/ApiError.js";
import User from "../users/user.model.js";
import ConsultantProfile from "../consultants/consultantProfile.model.js";
import Property from "../properties/property.model.js";
import Listing from "./listing.model.js";
import ContactEvent from "./contactEvent.model.js";

export function getCompanyDefaultContact() {
  return {
    source: "company_default",
    consultantId: null,
    consultantSlug: null,
    name: "i-VANTAGE Concierge Desk",
    headline: "Verified Workspace Advisory",
    photoUrl: null,
    city: null,
    phone: env.ivc.companyDefaultPhone,
    email: env.ivc.companyDefaultEmail,
  };
}

/**
 * Resolves the candidate consultant User ID for a listing:
 * listing.consultantOverrideId ?? property(listing.propertyId)?.consultantId
 *
 * @param {object} listing
 * @returns {Promise<string | null>}
 */
export async function resolveEffectiveConsultantId(listing) {
  if (!listing) return null;

  if (listing.consultantOverrideId) {
    if (typeof listing.consultantOverrideId === "object" && listing.consultantOverrideId._id) {
      return String(listing.consultantOverrideId._id);
    }
    return String(listing.consultantOverrideId);
  }

  if (listing.propertyId) {
    if (typeof listing.propertyId === "object" && "consultantId" in listing.propertyId) {
      return listing.propertyId.consultantId ? String(listing.propertyId.consultantId) : null;
    }

    if (mongoose.Types.ObjectId.isValid(listing.propertyId)) {
      const prop = await Property.findById(listing.propertyId)
        .select("consultantId")
        .lean();
      return prop?.consultantId ? String(prop.consultantId) : null;
    }
  }

  return null;
}

/**
 * Resolves safe public contact information for a marketplace listing.
 * Never returns personal mobile or login email; falls back immediately to COMPANY_DEFAULT
 * when unassigned, consultant user inactive/suspended, profile not PUBLISHED, or
 * contactPublicApproved is false.
 *
 * @param {object} listing
 * @returns {Promise<object>}
 */
export async function resolvePublicContact(listing) {
  const consultantUserId = await resolveEffectiveConsultantId(listing);
  if (!consultantUserId || !mongoose.Types.ObjectId.isValid(consultantUserId)) {
    return getCompanyDefaultContact();
  }

  const [user, profile] = await Promise.all([
    User.findById(consultantUserId).select("status role").lean(),
    ConsultantProfile.findOne({ userId: consultantUserId })
      .select(
        "userId slug fullName headline photoUrl city status officialPhone officialEmail contactPublicApproved"
      )
      .lean(),
  ]);

  if (!user || user.role !== "consultant" || user.status !== "active") {
    return getCompanyDefaultContact();
  }

  const hasOfficialPhone = Boolean(String(profile?.officialPhone || "").trim());
  const hasOfficialEmail = Boolean(String(profile?.officialEmail || "").trim());

  if (
    !profile ||
    profile.status !== "PUBLISHED" ||
    profile.contactPublicApproved !== true ||
    !hasOfficialPhone ||
    !hasOfficialEmail
  ) {
    return getCompanyDefaultContact();
  }

  const officialPhone = String(profile.officialPhone).trim();
  const officialEmail = String(profile.officialEmail).trim();

  return {
    source: "consultant",
    consultantId: String(profile.userId),
    consultantSlug: profile.slug || null,
    name: profile.fullName || "i-VANTAGE Consultant",
    headline: profile.headline || "Independent Workspace Consultant",
    photoUrl: profile.photoUrl || null,
    city: profile.city || null,
    phone: officialPhone,
    email: officialEmail,
  };
}

/**
 * Public resolver lookup by listing slug (including legacySlugs fallback).
 * @param {string} slug
 */
export async function getPublicListingContactBySlug(slug) {
  const listing = await Listing.findOne({
    status: "approved",
    isLive: true,
    $or: [{ slug }, { legacySlugs: slug }],
  })
    .select("_id slug propertyId consultantOverrideId")
    .lean();

  if (!listing) {
    throw new ApiError(404, "Live listing not found.");
  }

  const contact = await resolvePublicContact(listing);
  return {
    listingId: String(listing._id),
    slug: listing.slug,
    contact,
  };
}

/**
 * Records a public call or email click beacon.
 * Authoritatively attributes consultantId using resolvePublicContact (never client-supplied consultantId).
 */
export async function recordContactEvent({ listingId, slug, eventType, pageUrl = "", ip = "" }) {
  let listing = null;
  if (listingId && mongoose.Types.ObjectId.isValid(listingId)) {
    listing = await Listing.findOne({ _id: listingId, status: "approved", isLive: true })
      .select("_id propertyId consultantOverrideId")
      .lean();
  } else if (slug) {
    listing = await Listing.findOne({
      status: "approved",
      isLive: true,
      $or: [{ slug }, { legacySlugs: slug }],
    })
      .select("_id propertyId consultantOverrideId")
      .lean();
  }

  if (!listing) {
    throw new ApiError(404, "Listing not found for contact event.");
  }

  const resolved = await resolvePublicContact(listing);
  const ipHash = crypto
    .createHash("sha256")
    .update(`ivc-contact:${ip || "unknown"}`)
    .digest("hex")
    .slice(0, 32);

  const created = await ContactEvent.create({
    listingId: listing._id,
    propertyId: listing.propertyId || null,
    consultantId:
      resolved.source === "consultant" && resolved.consultantId ? resolved.consultantId : null,
    eventType,
    resolvedType: resolved.source,
    pageUrl: String(pageUrl || "").slice(0, 512),
    ipHash,
  });

  return {
    id: String(created._id),
    listingId: String(listing._id),
    eventType: created.eventType,
    resolvedType: created.resolvedType,
  };
}
