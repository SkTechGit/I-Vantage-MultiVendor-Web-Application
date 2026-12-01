import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

function normalizePhone(val) {
  if (!val) return "";
  const digits = String(val).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

const emptyStringToUndefined = (val) => {
  if (typeof val === "string" && val.trim() === "") return undefined;
  return val;
};

const optionalMetadataSchema = z
  .object({
    utm_source: z.string().trim().max(255).optional().nullable(),
    utm_medium: z.string().trim().max(255).optional().nullable(),
    utm_campaign: z.string().trim().max(255).optional().nullable(),
    utm_term: z.string().trim().max(255).optional().nullable(),
    utm_content: z.string().trim().max(255).optional().nullable(),
    landing_page: z.string().trim().max(2048).optional().nullable(),
  })
  .optional()
  .nullable();

const firmTypes = [
  "proprietorship",
  "partnership",
  "llp",
  "private_limited",
  "pvt_ltd",
  "public_limited",
  "public_limited_company",
  "huf",
  "opc",
  "trust",
  "ngo",
  "other",
];

const optionalDetailText = z.preprocess(
  emptyStringToUndefined,
  z.string().trim().optional().nullable()
);

const optionalDate = z.preprocess(
  emptyStringToUndefined,
  z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.").optional().nullable()
);

const serviceDetailsSchema = z.object({
  arn: optionalDetailText,
  firm_type: z.preprocess(emptyStringToUndefined, z.enum(firmTypes).optional().nullable()),
  firmType: z.preprocess(emptyStringToUndefined, z.enum(firmTypes).optional().nullable()),
  gst_no: optionalDetailText,
  gstNo: optionalDetailText,
  pan_card_no: optionalDetailText,
  panCardNo: optionalDetailText,
  company_pan_card_no: optionalDetailText,
  companyPanCardNo: optionalDetailText,
  entity_1_name: optionalDetailText,
  entity1Name: optionalDetailText,
  entity_1_phone: optionalDetailText,
  entity1Phone: optionalDetailText,
  entity_2_name: optionalDetailText,
  entity2Name: optionalDetailText,
  entity_2_phone: optionalDetailText,
  entity2Phone: optionalDetailText,
  renewal_id: optionalDetailText,
  renewalId: optionalDetailText,
  renewal_remark: optionalDetailText,
  renewalRemark: optionalDetailText,
  renewal_start_date: optionalDate,
  renewalStartDate: optionalDate,
  renewal_end_date: optionalDate,
  renewalEndDate: optionalDate,
}).strict().optional().nullable();

const leadFieldsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name is required."),

  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
      "Invalid email address."
    ),

  mobile: z
    .string()
    .trim()
    .transform(normalizePhone)
    .refine((val) => /^[6-9]\d{9}$/.test(val), {
      message: "Invalid mobile number. Please provide a valid 10-digit Indian mobile number.",
    }),

  companyName: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  companyWebsite: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  role: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  industry: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  businessSize: z.preprocess(
    emptyStringToUndefined,
    z
      .enum([
        "JUST_STARTING",
        "ONE_TO_TEN",
        "TEN_TO_TWENTY",
        "MORE_THAN_TWENTY",
      ])
      .nullable()
      .optional()
  ),

  hearAboutUs: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  location: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  services: z
    .array(z.string().regex(objectIdRegex, "Invalid service id."))
    .optional()
    .default([]),

  message: z
    .string()
    .trim()
    .min(5, "Message is required.")
    .max(2000),

  /* Optional structured CRM enrichment fields (not stored if unneeded in Lead doc) */
  sourceForm: z.preprocess(emptyStringToUndefined, z.string().trim().max(255).optional()),
  city: z.preprocess(emptyStringToUndefined, z.string().trim().max(255).optional()),
  propertyLocation: z.preprocess(emptyStringToUndefined, z.string().trim().max(255).optional()),
  propertyDetails: z.preprocess(emptyStringToUndefined, z.string().trim().max(2000).optional()),
  preferredContactMethod: z.preprocess(emptyStringToUndefined, z.string().trim().max(255).optional()),
  interestedIn: z.preprocess(emptyStringToUndefined, z.string().trim().max(255).optional()),
  interestedServiceNames: z.array(z.string().trim().max(255)).max(20).optional(),
  serviceType: z.preprocess(emptyStringToUndefined, z.enum(["general", "virtual_office"]).optional()),
  serviceDetails: serviceDetailsSchema,
  channel: z.preprocess(emptyStringToUndefined, z.string().trim().max(64).optional()),
  metadata: optionalMetadataSchema,
});

function validateServiceDetails(data, context) {
  if (data.serviceType !== "virtual_office" && data.serviceDetails != null) {
    context.addIssue({
      code: "custom",
      path: ["serviceDetails"],
      message: "Virtual Office details can only be sent for a virtual_office service.",
    });
  }
}

export const createLeadSchema = leadFieldsSchema.superRefine(validateServiceDetails);

export const updateLeadSchema = leadFieldsSchema.partial().superRefine(validateServiceDetails);
