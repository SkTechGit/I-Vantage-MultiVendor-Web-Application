import { Router } from "express";
import * as leadController from "./lead.controller.js";
import { authenticate, authorize } from "../auth/auth.middleware.js";
import { authRateLimiter } from "../../middlewares/rateLimit.middleware.js";

const router = Router();
const adminAuth = [authenticate, authorize(["super_admin"])];

/* Public enquiry */
router.post("/", authRateLimiter(10, 15 * 60 * 1000, "marketplace_lead"), leadController.createLead);

/* Vendor Leads (Exclusively SuperAdmin Access) */
router.get("/vendor", adminAuth, leadController.getVendorLeads);
router.patch("/vendor/:id", adminAuth, leadController.updateVendorLead);

/* Admin — enhanced with consultant filter + assign */
router.get("/admin", adminAuth, leadController.getAdminLeadsV2);
router.patch("/admin/:id", adminAuth, leadController.updateAdminLead);
router.patch("/admin/:id/assign", adminAuth, leadController.adminAssignLead);
router.delete("/admin/:id", adminAuth, leadController.deleteAdminLead);

export default router;
