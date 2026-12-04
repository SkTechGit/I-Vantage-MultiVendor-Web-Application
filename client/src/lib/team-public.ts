export type TeamCardStyle = "hanging-3d" | "circular" | "arch" | "minimal";
export type TeamAccentTheme = "blue" | "navy" | "gold" | "sky";

export interface PublicTeamMember {
  id: string;
  name: string;
  slug: string;
  designation?: string;
  department?: string;
  shortBio?: string;
  about?: string;
  professionalIntroduction?: string;
  experienceSummary?: string;
  achievements?: string;
  skills: string[];
  responsibilities: string[];
  memberNumber?: string;
  recognitionLabel?: string;
  profileImage: {
    url?: string;
    altText?: string;
    width?: number;
    height?: number;
    focalPosition: { x: number; y: number };
  };
  socialLinks: {
    linkedin?: string;
    instagram?: string;
    github?: string;
    portfolio?: string;
  };
  isFeatured: boolean;
  displayOrder: number;
  cardStyle: TeamCardStyle;
  cardAccentTheme: TeamAccentTheme;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function safeHttpsUrl(value: unknown): string | undefined {
  const text = optionalText(value);
  if (!text) return undefined;

  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function boundedNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : fallback;
}

function cardStyle(value: unknown): TeamCardStyle {
  return value === "circular" || value === "arch" || value === "minimal"
    ? value
    : "hanging-3d";
}

function accentTheme(value: unknown): TeamAccentTheme {
  return value === "navy" || value === "gold" || value === "sky" ? value : "blue";
}

export function readPublicTeamMember(value: unknown): PublicTeamMember | null {
  if (!isRecord(value)) return null;

  const name = optionalText(value.name);
  const slug = optionalText(value.slug);
  if (!name || !slug) return null;

  const image = isRecord(value.profileImage) ? value.profileImage : {};
  const focalPosition = isRecord(image.focalPosition) ? image.focalPosition : {};
  const links = isRecord(value.socialLinks) ? value.socialLinks : {};
  const imageUrl = safeHttpsUrl(image.url);
  const width = typeof image.width === "number" && image.width > 0 ? image.width : undefined;
  const height = typeof image.height === "number" && image.height > 0 ? image.height : undefined;
  const rawDisplayOrder = value.displayOrder;

  return {
    id: optionalText(value._id) ?? optionalText(value.id) ?? slug,
    name,
    slug,
    designation: optionalText(value.designation),
    department: optionalText(value.department),
    shortBio: optionalText(value.shortBio),
    about: optionalText(value.about),
    professionalIntroduction: optionalText(value.professionalIntroduction),
    experienceSummary: optionalText(value.experienceSummary),
    achievements: optionalText(value.achievements),
    skills: stringList(value.skills),
    responsibilities: stringList(value.responsibilities),
    memberNumber: optionalText(value.memberNumber),
    recognitionLabel: optionalText(value.recognitionLabel),
    profileImage: {
      url: imageUrl,
      altText: optionalText(image.altText) ?? name,
      width,
      height,
      focalPosition: {
        x: boundedNumber(focalPosition.x, 50),
        y: boundedNumber(focalPosition.y, 50),
      },
    },
    socialLinks: {
      linkedin: safeHttpsUrl(links.linkedin),
      instagram: safeHttpsUrl(links.instagram),
      github: safeHttpsUrl(links.github),
      portfolio: safeHttpsUrl(links.portfolio),
    },
    isFeatured: value.isFeatured === true,
    displayOrder:
      typeof rawDisplayOrder === "number" && Number.isFinite(rawDisplayOrder)
        ? rawDisplayOrder
        : 0,
    cardStyle: cardStyle(value.cardStyle),
    cardAccentTheme: accentTheme(value.cardAccentTheme),
  };
}

export function readPublicTeamMembers(payload: unknown): PublicTeamMember[] {
  const data = isRecord(payload) ? payload.data : payload;
  const list = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.members)
      ? data.members
      : null;

  if (!list) {
    throw new Error("The team directory response was not in the expected format.");
  }

  return list
    .map(readPublicTeamMember)
    .filter((member): member is PublicTeamMember => member !== null);
}

export function readSinglePublicTeamMember(payload: unknown): PublicTeamMember | null {
  const data = isRecord(payload) ? payload.data : payload;
  return readPublicTeamMember(data);
}

function getServerTeamApiBase(): string {
  const raw =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:5000/api/v1";
  const resolved = raw.startsWith("/") ? "http://127.0.0.1:5000/api/v1" : raw;
  return resolved.replace("//localhost", "//127.0.0.1").replace(/\/+$/, "");
}

export async function getPublishedTeamMember(slug: string): Promise<PublicTeamMember | null> {
  let decodedSlug: string;
  try {
    decodedSlug = decodeURIComponent(slug);
  } catch {
    return null;
  }

  const cleanSlug = decodedSlug.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) return null;

  const apiUrl = getServerTeamApiBase();
  const response = await fetch(`${apiUrl}/team/${encodeURIComponent(cleanSlug)}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Team profile could not be loaded (HTTP ${response.status}).`);
  }

  return readSinglePublicTeamMember(await response.json());
}
