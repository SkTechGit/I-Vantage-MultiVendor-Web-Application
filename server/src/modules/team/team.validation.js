import { z } from "zod";

export const TEAM_STATUSES = ["draft", "published", "archived"];
export const TEAM_CARD_STYLES = ["hanging-3d", "circular", "arch", "minimal"];
export const TEAM_ACCENT_THEMES = ["blue", "navy", "gold", "sky"];
export const TEAM_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TEAM_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const httpsUrl = z
  .string()
  .trim()
  .url("Enter a valid URL.")
  .refine((value) => {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "URLs must use HTTPS.");

const optionalHttpsUrl = z.union([z.literal(""), httpsUrl]).optional();

const text = (max) => z.string().trim().max(max);
const stringList = (itemMax, maxItems) =>
  z.array(z.string().trim().min(1).max(itemMax)).max(maxItems);

const profileFields = {
  name: text(120).optional(),
  designation: text(120).optional(),
  department: text(100).optional(),
  shortBio: text(420).optional(),
  about: text(8000).optional(),
  professionalIntroduction: text(1200).optional(),
  experienceSummary: text(500).optional(),
  achievements: text(1200).optional(),
  skills: stringList(60, 20).optional(),
  responsibilities: stringList(100, 20).optional(),
  memberNumber: text(30).optional(),
  recognitionLabel: text(90).optional(),
  professionalEmail: z.union([
    z.literal(""),
    z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  ]).optional(),
  socialLinks: z
    .object({
      linkedin: optionalHttpsUrl,
      instagram: optionalHttpsUrl,
      github: optionalHttpsUrl,
      portfolio: optionalHttpsUrl,
    })
    .optional(),
  profileImage: z
    .object({
      altText: text(180).optional(),
      focalPosition: z
        .object({
          x: z.number().min(0).max(100).optional(),
          y: z.number().min(0).max(100).optional(),
        })
        .optional(),
    })
    .optional(),
  isFeatured: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(10000).optional(),
  cardStyle: z.enum(TEAM_CARD_STYLES).optional(),
  cardAccentTheme: z.enum(TEAM_ACCENT_THEMES).optional(),
};

export const createTeamMemberSchema = z.object({
  ...profileFields,
  name: text(120).optional().default(""),
});

export const updateTeamMemberSchema = z.object(profileFields);

export const adminTeamListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(TEAM_STATUSES).or(z.literal("all")).optional().default("all"),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const reorderTeamMembersSchema = z.object({
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i, "Invalid team profile ID.")).min(1).max(500),
}).superRefine(({ ids }, context) => {
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: "custom",
      path: ["ids"],
      message: "Profile IDs must not be repeated.",
    });
  }
});

export function hasValidTeamImageSignature(buffer, mimetype) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimetype === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimetype === "image/png") {
    return (
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    );
  }

  if (mimetype === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}
