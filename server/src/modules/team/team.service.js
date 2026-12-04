import mongoose from "mongoose";
import slugify from "slugify";
import ApiError from "../../utils/ApiError.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import { deleteImage, uploadImage } from "../../utils/cloudinary.js";
import { escapeRegex } from "../listings/listing.validation.js";
import TeamMember from "./team.model.js";
import { hasValidTeamImageSignature, TEAM_IMAGE_MAX_BYTES, TEAM_IMAGE_MIME_TYPES } from "./team.validation.js";

const makeSlug = (name) => slugify(String(name || ""), { lower: true, strict: true, trim: true });

function assertValidId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "The team profile ID is invalid.", "INVALID_IDENTIFIER");
  }
}

async function findMemberOrThrow(id, { session } = {}) {
  assertValidId(id);
  let query = TeamMember.findById(id);
  if (session) query = query.session(session);
  const member = await query;
  if (!member) throw new ApiError(404, "Team profile not found.", "TEAM_PROFILE_NOT_FOUND");
  return member;
}

async function mutateWithAudit({ action, actorId, req, metadata = {}, mutate }) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await mutate(session);
      const auditMetadata = typeof metadata === "function" ? metadata(result) : metadata;
      await recordAuditLog({
        action,
        portal: "admin_portal",
        performedBy: actorId,
        metadata: auditMetadata,
        req,
        session,
      });
    });
  } finally {
    await session.endSession();
  }
  return result;
}

function mapDuplicateSlugError(error) {
  if (error?.code === 11000 && error?.keyPattern?.slug) {
    throw new ApiError(409, "A published team profile already uses this name.", "DUPLICATE_TEAM_SLUG");
  }
  throw error;
}

function setProfileImageEdits(member, imageEdits) {
  if (!imageEdits) return;
  if (imageEdits.altText !== undefined) member.profileImage.altText = imageEdits.altText;
  if (imageEdits.focalPosition) {
    if (imageEdits.focalPosition.x !== undefined) {
      member.profileImage.focalPosition.x = imageEdits.focalPosition.x;
    }
    if (imageEdits.focalPosition.y !== undefined) {
      member.profileImage.focalPosition.y = imageEdits.focalPosition.y;
    }
  }
}

function setSocialLinkEdits(member, socialEdits) {
  if (!socialEdits) return;
  for (const [key, value] of Object.entries(socialEdits)) {
    if (value !== undefined) member.socialLinks[key] = value;
  }
}

function publicProfileIsComplete(member) {
  if (typeof member.name !== "string" || member.name.trim().length < 2) {
    throw new ApiError(400, "Add a full name before publishing this profile.", "TEAM_PROFILE_INCOMPLETE");
  }
  if (!member.slug) {
    member.slug = makeSlug(member.name);
  }
  if (!member.slug) {
    throw new ApiError(400, "This name cannot produce a public profile URL.", "TEAM_PROFILE_INCOMPLETE");
  }
  if (
    !member.profileImage?.url ||
    !member.profileImage?.publicId ||
    !member.profileImage.url.startsWith("https://")
  ) {
    throw new ApiError(400, "Upload a valid profile photograph before publishing.", "TEAM_PROFILE_INCOMPLETE");
  }
}

export async function listPublishedTeamMembers() {
  const members = await TeamMember.find({ status: "published" })
    .sort({ displayOrder: 1, createdAt: 1, _id: 1 })
    .lean();
  return members;
}

export async function getPublishedTeamMember(slug) {
  const member = await TeamMember.findOne({ slug, status: "published" }).lean();
  if (!member) throw new ApiError(404, "Team profile not found.", "TEAM_PROFILE_NOT_FOUND");
  return member;
}

export async function listAdminTeamMembers({ q, status = "all", page = 1, limit = 25 }) {
  const filter = {};
  if (status !== "all") filter.status = status;
  if (q) {
    const search = new RegExp(escapeRegex(q, 80), "i");
    filter.$or = [
      { name: search },
      { designation: search },
      { department: search },
    ];
  }

  const offset = (page - 1) * limit;
  const [members, total, drafts, published, archived, featured] = await Promise.all([
    TeamMember.find(filter)
      .sort({ displayOrder: 1, updatedAt: -1, _id: 1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    TeamMember.countDocuments(filter),
    TeamMember.countDocuments({ status: "draft" }),
    TeamMember.countDocuments({ status: "published" }),
    TeamMember.countDocuments({ status: "archived" }),
    TeamMember.countDocuments({ status: { $ne: "archived" }, isFeatured: true }),
  ]);

  return {
    members,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    stats: { total: drafts + published + archived, drafts, published, archived, featured },
  };
}

export async function getAdminTeamMember(id) {
  return findMemberOrThrow(id);
}

export async function createTeamMember(data, actorId, req) {
  const name = data.name?.trim() || "";
  const initial = {
    ...data,
    name,
    slug: makeSlug(name),
    status: "draft",
    publishedAt: null,
    createdBy: actorId,
    updatedBy: actorId,
  };

  return mutateWithAudit({
    action: "team_member_created",
    actorId,
    req,
    metadata: (member) => ({ teamMemberId: String(member._id) }),
    mutate: async (session) => {
      const [member] = await TeamMember.create([initial], { session });
      return member;
    },
  });
}

export async function updateTeamMember(id, data, actorId, req) {
  assertValidId(id);
  const editableFields = Object.keys(data).filter((key) => data[key] !== undefined);
  if (editableFields.length === 0) {
    throw new ApiError(400, "Provide at least one editable team profile field.", "EMPTY_TEAM_PROFILE_UPDATE");
  }

  try {
    return await mutateWithAudit({
      action: "team_member_updated",
      actorId,
      req,
      metadata: { teamMemberId: String(id), changedFields: editableFields },
      mutate: async (session) => {
        const member = await findMemberOrThrow(id, { session });
        const { profileImage, socialLinks, ...fields } = data;
        for (const [key, value] of Object.entries(fields)) {
          member.set(key, value);
        }
        setProfileImageEdits(member, profileImage);
        setSocialLinkEdits(member, socialLinks);
        if (fields.name && !member.slug) member.slug = makeSlug(fields.name);
        if (member.status === "published" && member.name.trim().length < 2) {
          throw new ApiError(400, "Unpublish this profile before clearing its name.", "TEAM_PROFILE_INCOMPLETE");
        }
        member.updatedBy = actorId;
        await member.save({ session });
        return member;
      },
    });
  } catch (error) {
    mapDuplicateSlugError(error);
  }
}

export async function publishTeamMember(id, actorId, req) {
  assertValidId(id);
  try {
    return await mutateWithAudit({
      action: "team_member_published",
      actorId,
      req,
      metadata: { teamMemberId: String(id) },
      mutate: async (session) => {
        const member = await findMemberOrThrow(id, { session });
        publicProfileIsComplete(member);
        member.status = "published";
        member.publishedAt = new Date();
        member.updatedBy = actorId;
        await member.save({ session });
        return member;
      },
    });
  } catch (error) {
    mapDuplicateSlugError(error);
  }
}

export async function unpublishTeamMember(id, actorId, req) {
  assertValidId(id);
  return mutateWithAudit({
    action: "team_member_unpublished",
    actorId,
    req,
    metadata: { teamMemberId: String(id) },
    mutate: async (session) => {
      const member = await findMemberOrThrow(id, { session });
      if (member.status === "archived") {
        throw new ApiError(409, "Restore this archived profile before unpublishing it.", "INVALID_TEAM_PROFILE_STATE");
      }
      member.status = "draft";
      member.publishedAt = null;
      member.updatedBy = actorId;
      await member.save({ session });
      return member;
    },
  });
}

export async function archiveTeamMember(id, actorId, req) {
  assertValidId(id);
  return mutateWithAudit({
    action: "team_member_archived",
    actorId,
    req,
    metadata: { teamMemberId: String(id) },
    mutate: async (session) => {
      const member = await findMemberOrThrow(id, { session });
      member.status = "archived";
      member.publishedAt = null;
      member.updatedBy = actorId;
      await member.save({ session });
      return member;
    },
  });
}

export async function restoreTeamMember(id, actorId, req) {
  assertValidId(id);
  return mutateWithAudit({
    action: "team_member_restored",
    actorId,
    req,
    metadata: { teamMemberId: String(id) },
    mutate: async (session) => {
      const member = await findMemberOrThrow(id, { session });
      if (member.status !== "archived") {
        throw new ApiError(409, "Only archived profiles can be restored.", "INVALID_TEAM_PROFILE_STATE");
      }
      member.status = "draft";
      member.updatedBy = actorId;
      await member.save({ session });
      return member;
    },
  });
}

export async function deleteTeamMember(id, actorId, req) {
  assertValidId(id);
  const deleted = await mutateWithAudit({
    action: "team_member_deleted",
    actorId,
    req,
    metadata: { teamMemberId: String(id) },
    mutate: async (session) => {
      const member = await findMemberOrThrow(id, { session });
      const deletedMember = member.toObject();
      await member.deleteOne({ session });
      return deletedMember;
    },
  });

  await deleteImageWhenUnused(deleted?.profileImage?.publicId);
  return deleted;
}

export async function reorderTeamMembers(ids, actorId, req) {
  return mutateWithAudit({
    action: "team_member_reordered",
    actorId,
    req,
    metadata: { teamMemberIds: ids },
    mutate: async (session) => {
      const members = await TeamMember.find({
        _id: { $in: ids },
        status: { $ne: "archived" },
      }).session(session);
      if (members.length !== ids.length) {
        throw new ApiError(400, "Reorder payload contains an unknown or archived profile ID.", "INVALID_TEAM_REORDER");
      }

      const operations = ids.map((id, index) => ({
        updateOne: {
          filter: { _id: id, status: { $ne: "archived" } },
          update: { $set: { displayOrder: index, updatedBy: actorId } },
        },
      }));
      await TeamMember.bulkWrite(operations, { session });
      return TeamMember.find({ _id: { $in: ids } }).sort({ displayOrder: 1, _id: 1 }).session(session);
    },
  });
}

async function deleteImageWhenUnused(publicId, exceptId = null) {
  if (!publicId) return;
  const filter = { "profileImage.publicId": publicId };
  if (exceptId) filter._id = { $ne: exceptId };
  const inUse = await TeamMember.exists(filter);
  if (inUse) return;
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error("[Team] Cloudinary cleanup failed:", error.message);
  }
}

export async function uploadTeamMemberImage(id, file, altText, actorId, req) {
  assertValidId(id);
  if (!file?.buffer) throw new ApiError(400, "Choose a profile photograph to upload.", "TEAM_IMAGE_REQUIRED");
  if (file.size > TEAM_IMAGE_MAX_BYTES) {
    throw new ApiError(413, "Profile photographs must be 5 MB or smaller.", "TEAM_IMAGE_TOO_LARGE");
  }
  if (!TEAM_IMAGE_MIME_TYPES.has(file.mimetype) || !hasValidTeamImageSignature(file.buffer, file.mimetype)) {
    throw new ApiError(400, "The uploaded file is not a valid JPG, PNG, or WebP image.", "INVALID_TEAM_IMAGE");
  }

  const existing = await findMemberOrThrow(id);
  let upload;
  try {
    upload = await uploadImage(file, "ivantage/team", {
      resource_type: "image",
      use_filename: false,
      unique_filename: true,
    });
  } catch (error) {
    console.error("[Team] Cloudinary upload failed:", error.message);
    throw new ApiError(503, "Profile photo storage is temporarily unavailable.", "TEAM_IMAGE_STORAGE_UNAVAILABLE");
  }

  if (
    !upload?.secure_url ||
    !upload?.public_id ||
    !String(upload.secure_url).startsWith("https://res.cloudinary.com/")
  ) {
    if (upload?.public_id) await deleteImageWhenUnused(upload.public_id);
    throw new ApiError(502, "Profile photo storage returned an invalid image record.", "TEAM_IMAGE_STORAGE_INVALID_RESPONSE");
  }

  const oldPublicId = existing.profileImage?.publicId || "";
  try {
    const updated = await mutateWithAudit({
      action: "team_member_image_uploaded",
      actorId,
      req,
      metadata: { teamMemberId: String(id), format: upload.format || "" },
      mutate: async (session) => {
        const member = await findMemberOrThrow(id, { session });
        member.profileImage.url = upload.secure_url;
        member.profileImage.publicId = upload.public_id;
        member.profileImage.width = Number(upload.width) || null;
        member.profileImage.height = Number(upload.height) || null;
        member.profileImage.format = String(upload.format || "").toLowerCase();
        if (typeof altText === "string") member.profileImage.altText = altText;
        member.updatedBy = actorId;
        await member.save({ session });
        return member;
      },
    });
    if (oldPublicId && oldPublicId !== upload.public_id) {
      await deleteImageWhenUnused(oldPublicId, id);
    }
    return updated;
  } catch (error) {
    await deleteImageWhenUnused(upload.public_id);
    throw error;
  }
}
