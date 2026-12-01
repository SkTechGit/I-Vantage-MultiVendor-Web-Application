import { asyncHandler } from "../../utils/asyncHandler.js";
import * as consultantService from "./consultant.service.js";
import ApiError from "../../utils/ApiError.js";
import * as consultantResourceService from "./consultantResource.service.js";

function extractResumeToken(req) {
  return (
    req.headers["x-resume-token"] ||
    req.query?.token ||
    req.body?.resumeToken ||
    ""
  );
}

/* -------------------------------------------------------------------------- */
/*                               Public Endpoints                             */
/* -------------------------------------------------------------------------- */

export const startApplication = asyncHandler(async (req, res) => {
  const result = await consultantService.startApplication(req.body, req);
  res.status(result.status === "created" ? 201 : 200).json({
    success: true,
    ...result,
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const result = await consultantService.verifyApplicationEmail(req.body, req);
  res.status(200).json({
    success: true,
    message: "Email verified successfully.",
    data: result,
  });
});

export const getMyApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.getMyApplication(extractResumeToken(req));
  res.status(200).json({
    success: true,
    data,
  });
});

export const updateMyApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.updateMyApplication(
    extractResumeToken(req),
    req.body
  );
  res.status(200).json({
    success: true,
    message: "Draft saved.",
    data,
  });
});

export const submitMyApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.submitMyApplication(
    extractResumeToken(req),
    req.body,
    req
  );
  res.status(200).json({
    success: true,
    message: `Application ${data.refNo} submitted successfully.`,
    data,
  });
});

export const setConsultantPassword = asyncHandler(async (req, res) => {
  const data = await consultantService.setConsultantPassword(req.body, req);
  res.status(200).json({
    success: true,
    message: "Password configured successfully. You can now sign in to your i-VC Console.",
    data,
  });
});

export const listPublic = asyncHandler(async (req, res) => {
  const result = await consultantService.listPublicConsultants(req.query);
  res.status(200).json({
    success: true,
    data: result.consultants,
    pagination: result.pagination,
  });
});

export const getPublicBySlug = asyncHandler(async (req, res) => {
  const profile = await consultantService.getPublicConsultantBySlug(req.params.slug);
  if (!profile) {
    throw new ApiError(404, "Consultant profile not found.");
  }
  res.status(200).json({
    success: true,
    data: profile,
  });
});

/* -------------------------------------------------------------------------- */
/*                       Consultant Scoped /me Endpoints                      */
/* -------------------------------------------------------------------------- */

export const getMyOverview = asyncHandler(async (req, res) => {
  const data = await consultantService.getMyOverview(req);
  res.status(200).json({ success: true, data });
});

export const getMyProfile = asyncHandler(async (req, res) => {
  const data = await consultantService.getMyProfile(req);
  res.status(200).json({ success: true, data });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const result = await consultantService.updateMyProfile(req, req.body);
  res.status(200).json({
    success: true,
    message: result.queuedRevision
      ? "Profile revision submitted for administrator approval."
      : "Profile updated.",
    data: result,
  });
});

export const submitMyProfileForReview = asyncHandler(async (req, res) => {
  const data = await consultantService.submitMyProfileForReview(req);
  res.status(200).json({
    success: true,
    message: "Profile submitted for review.",
    data,
  });
});

export const uploadMyPhoto = asyncHandler(async (req, res) => {
  const data = await consultantService.uploadMyPhoto(req);
  res.status(200).json({
    success: true,
    message: "Profile photo updated.",
    data,
  });
});

export const getMyNotifications = asyncHandler(async (req, res) => {
  const data = await consultantService.getMyNotifications(req, req.query);
  res.status(200).json({ success: true, data });
});

export const markMyNotificationRead = asyncHandler(async (req, res) => {
  const data = await consultantService.markMyNotificationRead(req, req.params.id);
  res.status(200).json({ success: true, data });
});

export const markAllMyNotificationsRead = asyncHandler(async (req, res) => {
  const data = await consultantService.markAllMyNotificationsRead(req);
  res.status(200).json({ success: true, data });
});

/* -------------------------------------------------------------------------- */
/*                              Admin Endpoints                               */
/* -------------------------------------------------------------------------- */

export const adminListApplications = asyncHandler(async (req, res) => {
  const result = await consultantService.listApplicationsAdmin(req.query);
  res.status(200).json({
    success: true,
    data: result.applications,
    pagination: result.pagination,
  });
});

export const adminGetApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.getApplicationAdmin(req.params.id);
  res.status(200).json({ success: true, data });
});

export const adminApproveApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.approveApplication(
    req.params.id,
    req.user,
    req.body,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant application approved.",
    data,
  });
});

export const adminRejectApplication = asyncHandler(async (req, res) => {
  const data = await consultantService.rejectApplication(
    req.params.id,
    req.user,
    req.body,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant application rejected.",
    data,
  });
});

export const adminRequestApplicationInfo = asyncHandler(async (req, res) => {
  const data = await consultantService.requestApplicationInfo(
    req.params.id,
    req.user,
    req.body,
    req
  );
  res.status(200).json({
    success: true,
    message: "Additional information requested from applicant.",
    data,
  });
});

export const adminListProfiles = asyncHandler(async (req, res) => {
  const data = await consultantService.listProfilesAdmin(req.query);
  res.status(200).json({ success: true, data });
});

export const adminReviewProfileDecision = asyncHandler(async (req, res) => {
  const data = await consultantService.adminReviewProfileDecision(
    req.params.id,
    req.body,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant profile settings updated.",
    data,
  });
});

export const adminGetOfficialContact = asyncHandler(async (req, res) => {
  const data = await consultantService.getOfficialContactAdmin(req.params.id);
  res.status(200).json({
    success: true,
    data,
  });
});

export const adminUpdateOfficialContact = asyncHandler(async (req, res) => {
  const data = await consultantService.updateOfficialContact(
    req.params.id,
    req.body,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Official contact updated and recorded in contact history.",
    data,
  });
});

export const adminSuspendConsultant = asyncHandler(async (req, res) => {
  const data = await consultantService.suspendConsultant(
    req.params.id,
    req.body,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant suspended and active sessions invalidated.",
    data,
  });
});

export const adminActivateConsultant = asyncHandler(async (req, res) => {
  const data = await consultantService.activateConsultant(
    req.params.id,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant reactivated.",
    data,
  });
});

export const adminApproveRevision = asyncHandler(async (req, res) => {
  const data = await consultantService.approveProfileRevision(
    req.params.id,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant profile revision approved.",
    data,
  });
});

export const adminRejectRevision = asyncHandler(async (req, res) => {
  const data = await consultantService.rejectProfileRevision(
    req.params.id,
    req.body,
    req.user,
    req
  );
  res.status(200).json({
    success: true,
    message: "Consultant profile revision rejected.",
    data,
  });
});

export const listMyResources = asyncHandler(async (_req, res) => {
  const data = await consultantResourceService.listConsultantResources();
  res.status(200).json({ success: true, data });
});

export const getMyResourceUrl = asyncHandler(async (req, res) => {
  const data = await consultantResourceService.getConsultantResourceUrl(req.params.id);
  res.status(200).json({ success: true, data });
});

export const createAdminResource = asyncHandler(async (req, res) => {
  const data = await consultantResourceService.createConsultantResource(req.body, req.file, req.user, req);
  res.status(201).json({ success: true, data });
});

export const deactivateAdminResource = asyncHandler(async (req, res) => {
  const data = await consultantResourceService.deactivateConsultantResource(req.params.id, req.user, req);
  res.status(200).json({ success: true, data });
});
