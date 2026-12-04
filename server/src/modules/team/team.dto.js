function plain(value) {
  return value?.toObject ? value.toObject() : value;
}

function imageDeliveryUrl(url = "") {
  if (!url || !url.startsWith("https://res.cloudinary.com/")) return url;
  return url.replace("/upload/", "/upload/f_auto,q_auto,w_720,c_limit/");
}

function presentSocialLinks(links = {}) {
  return Object.fromEntries(
    Object.entries(links).filter(([, value]) => typeof value === "string" && value.length > 0)
  );
}

export function toPublicTeamMemberDTO(value) {
  const member = plain(value);
  if (!member) return null;

  return {
    _id: String(member._id),
    id: String(member._id),
    name: member.name,
    slug: member.slug,
    designation: member.designation || "",
    department: member.department || "",
    shortBio: member.shortBio || "",
    about: member.about || "",
    professionalIntroduction: member.professionalIntroduction || "",
    experienceSummary: member.experienceSummary || "",
    achievements: member.achievements || "",
    skills: member.skills || [],
    responsibilities: member.responsibilities || [],
    memberNumber: member.memberNumber || "",
    recognitionLabel: member.recognitionLabel || "",
    profileImage: {
      url: imageDeliveryUrl(member.profileImage?.url),
      altText: member.profileImage?.altText || member.name,
      width: member.profileImage?.width || null,
      height: member.profileImage?.height || null,
      focalPosition: member.profileImage?.focalPosition || { x: 50, y: 50 },
    },
    socialLinks: presentSocialLinks(member.socialLinks),
    isFeatured: member.isFeatured === true,
    displayOrder: member.displayOrder || 0,
    cardStyle: member.cardStyle || "hanging-3d",
    cardAccentTheme: member.cardAccentTheme || "blue",
  };
}

export function toAdminTeamMemberDTO(value) {
  const member = plain(value);
  if (!member) return null;

  return {
    _id: String(member._id),
    id: String(member._id),
    name: member.name || "",
    slug: member.slug || "",
    designation: member.designation || "",
    department: member.department || "",
    shortBio: member.shortBio || "",
    about: member.about || "",
    professionalIntroduction: member.professionalIntroduction || "",
    experienceSummary: member.experienceSummary || "",
    achievements: member.achievements || "",
    skills: member.skills || [],
    responsibilities: member.responsibilities || [],
    memberNumber: member.memberNumber || "",
    recognitionLabel: member.recognitionLabel || "",
    professionalEmail: member.professionalEmail || "",
    profileImage: {
      url: member.profileImage?.url || "",
      publicId: member.profileImage?.publicId || "",
      altText: member.profileImage?.altText || "",
      width: member.profileImage?.width || null,
      height: member.profileImage?.height || null,
      format: member.profileImage?.format || "",
      focalPosition: member.profileImage?.focalPosition || { x: 50, y: 50 },
    },
    socialLinks: member.socialLinks || {},
    isFeatured: member.isFeatured === true,
    displayOrder: member.displayOrder || 0,
    cardStyle: member.cardStyle || "hanging-3d",
    cardAccentTheme: member.cardAccentTheme || "blue",
    status: member.status,
    publishedAt: member.publishedAt || null,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}
