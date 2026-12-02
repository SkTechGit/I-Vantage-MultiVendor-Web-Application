import { z } from "zod";
import { WORK_PREFERENCES, isValidPhoneIN } from "./consultant.constants.js";
import { STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE } from "../auth/auth.validation.js";

const emailSchema = z
  .string({ required_error: "Email address is required." })
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address.");

const phoneSchema = z
  .string({ required_error: "Mobile number is required." })
  .trim()
  .refine((val) => isValidPhoneIN(val), {
    message: "Please enter a valid 10-digit Indian mobile number starting with 6–9.",
  });

const experienceEntrySchema = z.object({
  title: z.string().trim().min(2).max(120),
  organization: z.string().trim().max(120).optional().default(""),
  startYear: z.coerce.number().int().min(1960).max(new Date().getFullYear()),
  endYear: z.coerce.number().int().min(1960).max(new Date().getFullYear() + 1).nullable().optional(),
  description: z.string().trim().max(600).optional().default(""),
});

export const startApplicationSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required (min 2 chars).").max(100),
    email: emailSchema,
    phone: phoneSchema,
    city: z.string().trim().min(2, "Primary city is required.").max(80),
    honeypot: z.string().max(100).optional().default(""),
    utm: z
      .object({
        source: z.string().trim().max(100).optional().default(""),
        medium: z.string().trim().max(100).optional().default(""),
        campaign: z.string().trim().max(120).optional().default(""),
        content: z.string().trim().max(120).optional().default(""),
        term: z.string().trim().max(120).optional().default(""),
        utm_source: z.string().trim().max(100).optional(),
        utm_medium: z.string().trim().max(100).optional(),
        utm_campaign: z.string().trim().max(120).optional(),
        utm_content: z.string().trim().max(120).optional(),
        utm_term: z.string().trim().max(120).optional(),
        landing_page: z.string().trim().max(2048).optional().default(""),
      })
      .optional(),
    metadata: z
      .object({
        utm_source: z.string().trim().max(255).optional().nullable(),
        utm_medium: z.string().trim().max(255).optional().nullable(),
        utm_campaign: z.string().trim().max(255).optional().nullable(),
        utm_term: z.string().trim().max(255).optional().nullable(),
        utm_content: z.string().trim().max(255).optional().nullable(),
        landing_page: z.string().trim().max(2048).optional().nullable(),
      })
      .optional()
      .nullable(),
    qualification: z
      .object({
        education: z.string().trim().max(80).optional().default(""),
        graduationYear: z.string().trim().max(10).optional().default(""),
        currentStatus: z.string().trim().max(80).optional().default(""),
        experience: z.string().trim().max(80).optional().default(""),
        commissionComfortable: z.enum(["yes", "no", ""]).optional().default(""),
        openToTravel: z.enum(["yes", "no", ""]).optional().default(""),
        motivation: z.string().trim().max(600).optional().default(""),
        consentAccepted: z.boolean().optional(),
      })
      .optional(),
    sourceForm: z.string().trim().max(255).optional(),
    channel: z.string().trim().max(64).optional(),
  })
  .strip();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid verification token."),
  })
  .strip();

export const saveDraftSchema = z
  .object({
    currentStep: z.coerce.number().int().min(1).max(3).optional(),
    steps: z
      .object({
        step1: z
          .object({
            fullName: z.string().trim().min(2).max(100).optional(),
            city: z.string().trim().min(2).max(80).optional(),
            state: z.string().trim().max(80).optional(),
            operatingAreas: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
            secondaryCities: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
            languages: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
            linkedinUrl: z.string().trim().max(300).optional(),
          })
          .partial()
          .optional(),
        step2: z
          .object({
            headline: z.string().trim().max(180).optional(),
            bio: z.string().trim().max(3000).optional(),
            primarySkill: z.string().trim().max(80).optional(),
            skills: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
            yearsExperience: z.coerce.number().int().min(0).max(60).optional(),
            experience: z.array(experienceEntrySchema).max(20).optional(),
            workPreference: z.enum(WORK_PREFERENCES).optional(),
            websiteUrl: z.string().trim().max(300).optional(),
          })
          .partial()
          .optional(),
        step3: z
          .object({
            consentAccepted: z.boolean().optional(),
            declarationNote: z.string().trim().max(500).optional(),
            availabilityNotes: z.string().trim().max(500).optional(),
          })
          .partial()
          .optional(),
      })
      .partial()
      .optional(),
  })
  .strip();

export const submitApplicationSchema = z
  .object({
    consentAccepted: z.literal(true, {
      errorMap: () => ({
        message: "You must accept the i-VC Terms, Code of Conduct & Privacy Policy before submitting.",
      }),
    }),
  })
  .strip();

export const setPasswordSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid or missing password setup token."),
    password: z
      .string({ required_error: "Password is required." })
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
  })
  .strip();

export const adminApproveApplicationSchema = z
  .object({
    reviewerNotes: z.string().trim().max(1000).optional().default(""),
    publishImmediately: z.boolean().optional().default(false),
  })
  .strip();

export const adminReasonSchema = z
  .object({
    reason: z.string().trim().min(5, "Please provide a clear reason (min 5 chars).").max(1000),
    reviewerNotes: z.string().trim().max(1000).optional().default(""),
  })
  .strip();

export const officialContactSchema = z
  .object({
    officialPhone: z
      .string()
      .trim()
      .refine((v) => !v || isValidPhoneIN(v), {
        message: "Official phone must be a valid 10-digit Indian mobile number.",
      })
      .nullable()
      .optional(),
    officialEmail: z
      .string()
      .trim()
      .toLowerCase()
      .email("Official email must be a valid email address.")
      .nullable()
      .optional(),
    contactPublicApproved: z.boolean().optional(),
    reason: z.string().trim().min(3, "Audit reason is required (min 3 chars).").max(300),
  })
  .strip();

export const adminProfileDecisionSchema = z
  .object({
    status: z.enum(["DRAFT", "PENDING_REVIEW", "PUBLISHED", "REJECTED"]).optional(),
    publicVisible: z.boolean().optional(),
    capacityTarget: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strip();

export const adminRejectRevisionSchema = z
  .object({
    reason: z.string().trim().min(3, "Rejection reason is required.").max(600),
  })
  .strip();

export const consultantUpdateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    headline: z.string().trim().min(4).max(180).optional(),
    bio: z.string().trim().min(20).max(3000).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    state: z.string().trim().max(80).optional(),
    operatingAreas: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
    secondaryCities: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
    skills: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
    primarySkill: z.string().trim().min(2).max(80).optional(),
    languages: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    yearsExperience: z.coerce.number().int().min(0).max(60).optional(),
    experience: z.array(experienceEntrySchema).max(20).optional(),
    linkedinUrl: z.string().trim().max(300).optional(),
    websiteUrl: z.string().trim().max(300).optional(),
    workPreference: z.enum(WORK_PREFERENCES).optional(),
    version: z.coerce.number().int().optional(),
  })
  .partial()
  .strip();
