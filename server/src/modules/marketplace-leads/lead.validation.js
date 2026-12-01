import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID.");
const optionalText = (max) => z.string().trim().max(max).optional().default("");
const leadStatus = z.enum([
  "new",
  "contacted",
  "requirement_understood",
  "details_shared",
  "site_visit_scheduled",
  "site_visit_completed",
  "negotiation",
  "booking_confirmed",
  "lost",
  "on_hold",
]);
const channelSchema = z.preprocess((value) => {
  if (value === "website") return "web";
  if (value === "referral") return "partner_referral";
  return ["web", "whatsapp", "chatbot", "manual", "meta_ads", "google_ads", "partner_referral", "direct", "other"].includes(value)
    ? value
    : value == null || value === ""
      ? undefined
      : "other";
}, z.enum(["web", "whatsapp", "chatbot", "manual", "meta_ads", "google_ads", "partner_referral", "direct", "other"]).optional());

export const publicLeadSchema = z.object({
  listingId: objectId.optional(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  email: z.preprocess((value) => value == null ? "" : value, z.string().trim().email().max(254).or(z.literal(""))).optional(),
  city: optionalText(255),
  spaceLocation: optionalText(255),
  message: z.preprocess((value) => value == null ? "" : value, optionalText(3000)).optional(),
  channel: channelSchema,
  sourceForm: optionalText(255),
  metadata: z.object({
    utm_source: optionalText(255),
    utm_medium: optionalText(255),
    utm_campaign: optionalText(255),
    utm_term: optionalText(255),
    utm_content: optionalText(255),
    landing_page: optionalText(2048),
  }).strip().optional(),
  pageUrl: z.string().trim().max(2048).optional(),
  honeypot: optionalText(200),
}).strip();

export const leadAssignmentSchema = z.object({
  consultantId: objectId.nullable(),
  reason: optionalText(500),
}).strict();

export const adminLeadUpdateSchema = z.object({
  status: leadStatus.optional(),
  note: z.string().trim().max(2000).optional(),
}).strict();

export const consultantLeadUpdateSchema = z.object({
  status: leadStatus.optional(),
  note: z.string().trim().max(2000).optional(),
  nextFollowUpAt: z.string().datetime().optional(),
}).strict();

export const followUpCreateSchema = z.object({
  scheduledAt: z.string().datetime(),
  notes: optionalText(2000),
}).strict();

export const followUpUpdateSchema = z.object({
  outcome: z.enum(["pending", "completed", "no_answer", "rescheduled", "cancelled"]).optional(),
  notes: z.string().trim().max(2000).optional(),
  scheduledAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
}).strict();

export const visitCreateSchema = z.object({
  scheduledAt: z.string().datetime(),
  location: optionalText(500),
  notes: optionalText(2000),
}).strict();

export const visitUpdateSchema = z.object({
  outcome: z.enum(["pending", "visited", "no_show", "cancelled", "converted"]).optional(),
  notes: z.string().trim().max(2000).optional(),
  completedAt: z.string().datetime().optional(),
}).strict();
