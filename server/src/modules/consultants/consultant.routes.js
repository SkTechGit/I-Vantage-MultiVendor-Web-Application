import { Router } from "express";
import { authenticate, authorize, requirePermission } from "../auth/auth.middleware.js";
import { authRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import { requireIvcEnabled } from "../../middlewares/ivcFeature.middleware.js";
import upload, { uploadDocument } from "../../middlewares/upload.middleware.js";
import * as controller from "./consultant.controller.js";
import * as listingController from "../listings/listing.controller.js";
import * as propertyController from "../properties/property.controller.js";
import * as leadConsultantController from "../marketplace-leads/leadConsultant.controller.js";

const router = Router();
router.use(requireIvcEnabled);

const applicationStartLimiter = authRateLimiter(12, 15 * 60 * 1000, "ivc_app_start");
const verifyLimiter = authRateLimiter(20, 15 * 60 * 1000, "ivc_app_verify");
const consultantAuth = [authenticate, authorize(["consultant", "super_admin"])];
const resourceAdminAuth = [
  authenticate,
  authorize(["super_admin", "user"]),
  requirePermission("consultant:review"),
];

/* -------------------------------------------------------------------------- */
/*                     Public Registration & Verification                     */
/* -------------------------------------------------------------------------- */

router.post("/applications/start", applicationStartLimiter, controller.startApplication);
router.post("/applications/verify-email", verifyLimiter, controller.verifyEmail);
router.get("/applications/me", controller.getMyApplication);
router.patch("/applications/me", controller.updateMyApplication);
router.post("/applications/me/submit", controller.submitMyApplication);
router.post("/auth/set-password", verifyLimiter, controller.setConsultantPassword);
router.get("/me/resources", consultantAuth, controller.listMyResources);
router.get("/me/resources/:id/url", consultantAuth, controller.getMyResourceUrl);
router.post(
  "/admin/resources",
  resourceAdminAuth,
  uploadDocument.single("file"),
  controller.createAdminResource
);
router.delete("/admin/resources/:id", resourceAdminAuth, controller.deactivateAdminResource);

/* -------------------------------------------------------------------------- */
/*                       Consultant Scoped Self-Service                       */
/* -------------------------------------------------------------------------- */

router.get("/me/overview", consultantAuth, controller.getMyOverview);
router.get("/me/profile", consultantAuth, controller.getMyProfile);
router.patch("/me/profile", consultantAuth, controller.updateMyProfile);
router.post("/me/profile/submit", consultantAuth, controller.submitMyProfileForReview);
router.post("/me/profile/photo", consultantAuth, upload.single("photo"), controller.uploadMyPhoto);
router.get("/me/notifications", consultantAuth, controller.getMyNotifications);
router.patch("/me/notifications/read", consultantAuth, controller.markAllMyNotificationsRead);
router.patch("/me/notifications/read-all", consultantAuth, controller.markAllMyNotificationsRead);
router.patch("/me/notifications/:id/read", consultantAuth, controller.markMyNotificationRead);

router.get("/me/listings", consultantAuth, listingController.getConsultantListings);
router.post("/me/listings", consultantAuth, listingController.createConsultantListingDraft);
router.get("/me/listings/:id", consultantAuth, listingController.getConsultantListingById);
router.patch("/me/listings/:id/draft", consultantAuth, listingController.updateConsultantListingDraft);
router.post("/me/listings/:id/seo-check", consultantAuth, listingController.runConsultantListingSeoCheck);
router.post("/me/listings/:id/submit", consultantAuth, listingController.submitConsultantListingForReview);
router.patch("/me/listings/:id/availability", consultantAuth, listingController.toggleConsultantListingAvailability);
router.post("/me/listings/:id/revisions", consultantAuth, listingController.submitConsultantListingRevision);

router.get("/me/properties", consultantAuth, propertyController.getConsultantProperties);
router.get("/me/properties/:id", consultantAuth, propertyController.getConsultantPropertyById);
router.patch("/me/properties/:id", consultantAuth, propertyController.updateConsultantProperty);

/* Consultant Leads (Phase 4 — scoped, NO delete) */
router.get("/me/leads", consultantAuth, leadConsultantController.getMyLeads);
router.get("/me/leads/:id", consultantAuth, leadConsultantController.getMyLeadById);
router.patch("/me/leads/:id", consultantAuth, leadConsultantController.updateMyLead);
router.post("/me/leads/:id/followups", consultantAuth, leadConsultantController.addFollowUp);
router.patch("/me/leads/:id/followups/:fid", consultantAuth, leadConsultantController.updateFollowUp);
router.post("/me/leads/:id/visits", consultantAuth, leadConsultantController.addVisit);
router.patch("/me/leads/:id/visits/:vid", consultantAuth, leadConsultantController.updateVisit);

/* -------------------------------------------------------------------------- */
/*                         Public Directory & Profile                         */
/* -------------------------------------------------------------------------- */

router.get("/", controller.listPublic);
router.get("/:slug", controller.getPublicBySlug);

export default router;
