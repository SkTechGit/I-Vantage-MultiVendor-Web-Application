import ApiError from "../../utils/ApiError.js";
import asyncHandler from "../../utils/asyncHandler.js";
import {
  toAdminTeamMemberDTO,
  toPublicTeamMemberDTO,
} from "./team.dto.js";
import {
  adminTeamListQuerySchema,
  createTeamMemberSchema,
  reorderTeamMembersSchema,
  updateTeamMemberSchema,
} from "./team.validation.js";
import * as service from "./team.service.js";

export const listPublic = asyncHandler(async (_req, res) => {
  const members = await service.listPublishedTeamMembers();
  res.status(200).json({
    success: true,
    data: members.map(toPublicTeamMemberDTO),
  });
});

export const getPublicBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").trim().toLowerCase();
  if (!slug || slug.length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ApiError(404, "Team profile not found.", "TEAM_PROFILE_NOT_FOUND");
  }

  const member = await service.getPublishedTeamMember(slug);
  res.status(200).json({ success: true, data: toPublicTeamMemberDTO(member) });
});

export const listAdmin = asyncHandler(async (req, res) => {
  const query = adminTeamListQuerySchema.parse(req.query);
  const result = await service.listAdminTeamMembers(query);
  res.status(200).json({
    success: true,
    data: {
      ...result,
      members: result.members.map(toAdminTeamMemberDTO),
    },
  });
});

export const getAdminById = asyncHandler(async (req, res) => {
  const member = await service.getAdminTeamMember(req.params.id);
  res.status(200).json({ success: true, data: toAdminTeamMemberDTO(member) });
});

export const createAdmin = asyncHandler(async (req, res) => {
  const data = createTeamMemberSchema.parse(req.body || {});
  const member = await service.createTeamMember(data, req.user._id, req);
  res.status(201).json({
    success: true,
    message: "Team profile draft created.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const updateAdmin = asyncHandler(async (req, res) => {
  const data = updateTeamMemberSchema.parse(req.body || {});
  const member = await service.updateTeamMember(req.params.id, data, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile updated.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const publishAdmin = asyncHandler(async (req, res) => {
  const member = await service.publishTeamMember(req.params.id, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile published.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const unpublishAdmin = asyncHandler(async (req, res) => {
  const member = await service.unpublishTeamMember(req.params.id, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile saved as a draft.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const archiveAdmin = asyncHandler(async (req, res) => {
  const member = await service.archiveTeamMember(req.params.id, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile archived.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const restoreAdmin = asyncHandler(async (req, res) => {
  const member = await service.restoreTeamMember(req.params.id, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile restored as a draft.",
    data: toAdminTeamMemberDTO(member),
  });
});

export const deleteAdmin = asyncHandler(async (req, res) => {
  await service.deleteTeamMember(req.params.id, req.user._id, req);
  res.status(200).json({ success: true, message: "Team profile permanently deleted." });
});

export const reorderAdmin = asyncHandler(async (req, res) => {
  const { ids } = reorderTeamMembersSchema.parse(req.body || {});
  const members = await service.reorderTeamMembers(ids, req.user._id, req);
  res.status(200).json({
    success: true,
    message: "Team profile order updated.",
    data: members.map(toAdminTeamMemberDTO),
  });
});

export const uploadImageAdmin = asyncHandler(async (req, res) => {
  const altText = req.body?.altText;
  if (altText !== undefined && (typeof altText !== "string" || altText.trim().length > 180)) {
    throw new ApiError(400, "Image alt text must be 180 characters or fewer.", "INVALID_TEAM_IMAGE_METADATA");
  }
  const member = await service.uploadTeamMemberImage(
    req.params.id,
    req.file,
    altText?.trim(),
    req.user._id,
    req
  );
  res.status(200).json({
    success: true,
    message: "Profile photograph uploaded.",
    data: toAdminTeamMemberDTO(member),
  });
});
