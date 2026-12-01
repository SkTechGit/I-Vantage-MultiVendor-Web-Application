import { z } from "zod";

/**
 * Escapes all RegExp metacharacters in user-supplied search/filter strings (F-05).
 * @param {string} value
 * @param {number} maxLength
 * @returns {string}
 */
export function escapeRegex(value, maxLength = 100) {
  return String(value || "")
    .trim()
    .slice(0, maxLength)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid identifier format.");
const optionalObjectId = objectIdString.nullable().optional();

const locationSchema = z
  .object({
    city: z.string().trim().min(1).max(120),
    area: z.string().trim().min(1).max(160),
    address: z.string().trim().min(1).max(300),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .passthrough();

const pricingSchema = z
  .object({
    basePrice: z.coerce.number().min(0),
    currency: z.string().trim().max(10).optional(),
    unit: z.enum(["per-day", "per-hour", "per-month", "per-seat", "per-year"]).optional(),
  })
  .passthrough();

const mediaItemSchema = z.object({
  mediaId: objectIdString,
  order: z.coerce.number().int().min(0).optional(),
});

const seoSchema = z
  .object({
    title: z.string().trim().max(120).optional().default(""),
    meta: z.string().trim().max(240).optional().default(""),
    h1: z.string().trim().max(180).optional().default(""),
    keywords: z.array(z.string().trim().min(1).max(80)).max(25).optional().default([]),
    altTexts: z.array(z.string().trim().max(180)).max(30).optional().default([]),
    internalLinks: z.array(z.string().trim().max(260)).max(20).optional().default([]),
  })
  .strip();

const basePublicListingFields = {
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(10000),
  categoryId: objectIdString,
  location: locationSchema,
  pricing: pricingSchema,
  capacity: z.coerce.number().int().min(1).optional(),
  serviceIds: z.array(objectIdString).max(50).optional(),
  amenityIds: z.array(objectIdString).max(60).optional(),
  customAmenities: z.array(z.string().trim().min(1).max(100)).max(40).optional(),
  media: z.array(mediaItemSchema).max(30).optional(),
  availability: z.enum(["available", "temporarily_unavailable", "sold_out"]).optional(),
  seo: seoSchema.optional(),
};

/**
 * Vendor & Consultant self-service listing schemas (F-02):
 * strips workflow status, isLive, slug, legacySlugs, approvedBy, and consultant overrides.
 */
export const createListingSchema = z.object(basePublicListingFields).strip();

export const updateListingSchema = z
  .object({
    ...basePublicListingFields,
    location: locationSchema.partial().optional(),
    pricing: pricingSchema.partial().optional(),
  })
  .partial()
  .strip();

/**
 * Consultant self-service schemas (F-02 strict whitelist):
 * propertyId allowed on create only (verified for consultant assignment in service);
 * slug allowed on draft/SEO preview so consultants can tune word-boundary slug <= 60c.
 */
export const consultantCreateListingSchema = z
  .object({
    ...basePublicListingFields,
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(10000).optional().default(""),
    propertyId: optionalObjectId,
    slug: z.string().trim().max(120).optional(),
  })
  .strip();

export const consultantUpdateDraftSchema = z
  .object({
    ...basePublicListingFields,
    description: z.string().trim().max(10000).optional(),
    location: locationSchema.partial().optional(),
    pricing: pricingSchema.partial().optional(),
    propertyId: optionalObjectId,
    slug: z.string().trim().max(120).optional(),
  })
  .partial()
  .strip();

export const consultantAvailabilitySchema = z
  .object({
    availability: z.enum(["available", "temporarily_unavailable", "sold_out"]),
  })
  .strip();

export const consultantRevisionSubmitSchema = z
  .object({
    ...basePublicListingFields,
    location: locationSchema.partial().optional(),
    pricing: pricingSchema.partial().optional(),
    slug: z.string().trim().max(120).optional(),
    changeSummary: z.string().trim().max(500).optional(),
  })
  .partial()
  .strip();

export const contactEventSchema = z
  .object({
    listingId: objectIdString.optional(),
    slug: z.string().trim().min(1).max(140).optional(),
    eventType: z.enum(["call_click", "email_click"]),
    pageUrl: z.string().trim().max(512).optional(),
  })
  .strip()
  .refine((d) => Boolean(d.listingId || d.slug), {
    message: "Either listingId or slug is required.",
  });

export const adminConsultantOverrideSchema = z
  .object({
    consultantOverrideId: optionalObjectId,
    reason: z.string().trim().max(500).optional(),
  })
  .strip()
  .refine((data) => data.consultantOverrideId !== undefined, {
    message: "Consultant override must be provided (use null to clear it).",
  });

export const adminRejectRevisionSchema = z
  .object({
    reason: z.string().trim().min(3, "Rejection reason is required.").max(1000),
  })
  .strip();

/**
 * Super Admin explicit listing schemas (F-02):
 * explicit field whitelist without arbitrary Object.assign / req.body spreading.
 */
export const adminCreateListingSchema = z
  .object({
    ...basePublicListingFields,
    vendorId: optionalObjectId,
    propertyId: optionalObjectId,
    consultantOverrideId: optionalObjectId,
    effectiveConsultantId: optionalObjectId,
    createdByConsultantId: optionalObjectId,
    status: z.enum(["draft", "pending_review", "approved", "rejected", "update_required", "deleted"]).optional(),
    isLive: z.boolean().optional(),
    rejectionReason: z.string().trim().max(1000).optional(),
  })
  .strip();

export const adminUpdateListingSchema = z
  .object({
    ...basePublicListingFields,
    location: locationSchema.partial().optional(),
    pricing: pricingSchema.partial().optional(),
    vendorId: optionalObjectId,
    propertyId: optionalObjectId,
    consultantOverrideId: optionalObjectId,
    effectiveConsultantId: optionalObjectId,
    status: z.enum(["draft", "pending_review", "approved", "rejected", "update_required", "deleted"]).optional(),
    isLive: z.boolean().optional(),
    rejectionReason: z.string().trim().max(1000).optional(),
  })
  .partial()
  .strip();
