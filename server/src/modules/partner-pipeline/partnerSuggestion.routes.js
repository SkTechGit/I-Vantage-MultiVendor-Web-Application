import { Router } from "express";
import { authenticate, authorize, requirePermission } from "../auth/auth.middleware.js";
import * as controller from "./partnerSuggestion.controller.js";
import { uploadDocument } from "../../middlewares/upload.middleware.js";
import { requireIvcEnabled } from "../../middlewares/ivcFeature.middleware.js";

const router = Router();
router.use(requireIvcEnabled);
const consultantAuth = [authenticate, authorize(["consultant"])];
const partnerOnboardingAdmin = [
  authenticate,
  authorize(["super_admin", "user"]),
  requirePermission("partner:onboard"),
];

router.get("/me", consultantAuth, controller.listMine);
router.post("/me", consultantAuth, controller.createMine);
router.get("/admin", partnerOnboardingAdmin, controller.listAdmin);
router.patch("/admin/:id", partnerOnboardingAdmin, controller.updateAdminStatus);
router.post("/admin/:id/documents", partnerOnboardingAdmin, uploadDocument.single("file"), controller.uploadAdminDocument);
router.get("/admin/:id/documents/:documentId/url", partnerOnboardingAdmin, controller.getAdminDocumentUrl);

export default router;
