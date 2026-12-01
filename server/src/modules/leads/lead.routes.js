import { Router } from "express";
import {
  createLead,
  getAllLeads,
  getLeadById,
  updateLead,
  deleteLead,

  updateLeadStatus,
  addLeadNote,
  addFollowUp,
  completeFollowUp,
  handleInboundWebhook,
} from "./lead.controller.js";

import { authenticate, authorize } from "../auth/auth.middleware.js";
import { authRateLimiter } from "../../middlewares/rateLimit.middleware.js";

const router = Router();
const publicLeadLimiter = authRateLimiter(10, 15 * 60 * 1000, "website_lead");

/* Public */
router.post("/", publicLeadLimiter, createLead);
router.post("/webhook", handleInboundWebhook);

/* Admin & SuperAdmin Only - Strict Role Isolation */
router.get("/", authenticate, authorize(["super_admin"]), getAllLeads);
router.get("/:id", authenticate, authorize(["super_admin"]), getLeadById);
router.patch("/:id", authenticate, authorize(["super_admin"]), updateLead);
router.patch(
  "/:id/status",
  authenticate,
  authorize(["super_admin"]),
  updateLeadStatus
);

router.post(
  "/:id/notes",
  authenticate,
  authorize(["super_admin"]),
  addLeadNote
);

router.post(
  "/:id/follow-ups",
  authenticate,
  authorize(["super_admin"]),
  addFollowUp
);

router.patch(
  "/:id/follow-ups/:followUpId",
  authenticate,
  authorize(["super_admin"]),
  completeFollowUp
);
router.delete("/:id", authenticate, authorize(["super_admin"]), deleteLead);

export default router;