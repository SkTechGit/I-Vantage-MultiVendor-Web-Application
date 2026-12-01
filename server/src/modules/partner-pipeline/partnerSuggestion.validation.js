import { z } from "zod";
import { isValidPhoneIN, normalizePhoneIN } from "../consultants/consultant.constants.js";
import { PARTNER_SUGGESTION_STATUSES } from "./partnerSuggestion.model.js";

const contactPhoneSchema = z
  .string()
  .trim()
  .max(30)
  .optional()
  .default("")
  .refine((value) => !value || isValidPhoneIN(normalizePhoneIN(value)), {
    message: "Enter a valid Indian mobile number.",
  });

const contactEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .optional()
  .default("")
  .refine((value) => !value || z.email().safeParse(value).success, {
    message: "Enter a valid email address.",
  });

export const partnerSuggestionCreateSchema = z
  .object({
    companyName: z.string().trim().min(2).max(150),
    contactName: z.string().trim().min(2).max(120),
    email: contactEmailSchema,
    phone: contactPhoneSchema,
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(80),
    area: z.string().trim().min(2).max(100),
    state: z.string().trim().max(80).optional().default(""),
    partnerType: z.enum([
      "coworking_operator",
      "managed_office_operator",
      "commercial_landlord",
      "other",
    ]),
    services: z.array(z.string().trim().min(2).max(80)).max(12).optional().default([]),
    website: z.string().trim().max(300).optional().default("").refine((value) => {
      if (!value) return true;
      try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
    }, "Enter a valid http or https website URL."),
    description: z.string().trim().max(2000).optional().default(""),
    notes: z.string().trim().max(1000).optional().default(""),
    partnerLeadId: z.string().trim().max(100).optional().default(""),
  })
  .strip()
  .refine((value) => Boolean(value.email || value.phone), {
    message: "Provide at least one partner contact method.",
    path: ["email"],
  });

export const partnerSuggestionListSchema = z.object({
  status: z.enum(PARTNER_SUGGESTION_STATUSES).optional(),
  search: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});

export const partnerSuggestionStatusSchema = z
  .object({
    status: z.enum(PARTNER_SUGGESTION_STATUSES.filter((status) => status !== "submitted")),
    reason: z.string().trim().min(3).max(500),
    onboardingOwner: z.string().trim().optional(),
  })
  .strict();
