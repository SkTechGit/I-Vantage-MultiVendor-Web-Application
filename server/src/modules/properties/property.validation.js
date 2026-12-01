import { z } from "zod";

export const createPropertySchema = z.object({
  name: z.string().trim().min(2, "Property name must be at least 2 characters").max(150),
  address: z.string().trim().min(5, "Address must be at least 5 characters").max(300),
  city: z.string().trim().min(2, "City must be at least 2 characters").max(80),
  area: z.string().trim().min(2, "Area must be at least 2 characters").max(100),
  geo: z
    .object({
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    })
    .optional(),
  partner: z
    .object({
      name: z.string().trim().max(100).optional().default(""),
      phone: z.string().trim().max(20).optional().default(""),
      email: z.string().trim().email("Invalid partner email").or(z.literal("")).optional().default(""),
      vendorUserId: z.string().nullable().optional(),
    })
    .optional(),
  notes: z.string().trim().max(2000).optional().default(""),
  manualReviewRequired: z.boolean().optional().default(false),
}).strip();

export const updatePropertyAdminSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(2).max(100).optional(),
  geo: z
    .object({
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    })
    .optional(),
  partner: z
    .object({
      name: z.string().trim().max(100).optional(),
      phone: z.string().trim().max(20).optional(),
      email: z.string().trim().email().or(z.literal("")).optional(),
      vendorUserId: z.string().nullable().optional(),
    })
    .optional(),
  notes: z.string().trim().max(2000).optional(),
  manualReviewRequired: z.boolean().optional(),
}).strip();

export const updatePropertyConsultantSchema = z.object({
  notes: z.string().trim().max(2000).optional(),
  manualReviewRequired: z.boolean().optional(),
}).strip();

export const assignPropertySchema = z.object({
  consultantId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid consultant ID format.").nullable(),
  reason: z.string().trim().max(1000).optional().default(""),
  capacityWarningAcknowledged: z.boolean().optional().default(false),
}).strip();

export const listPropertyQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().optional(),
  city: z.string().trim().optional(),
  status: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.enum(["unassigned", "assigned", "on_hold", "archived"]).optional()
  ),
  consultantId: z.string().optional(),
  sortBy: z.enum(["createdAt", "name", "city", "status"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
