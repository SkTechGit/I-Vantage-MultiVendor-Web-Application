import { Router } from "express";
import { authenticate, authorize, requirePermission } from "../auth/auth.middleware.js";
import * as controller from "./property.controller.js";
import { requireIvcEnabled } from "../../middlewares/ivcFeature.middleware.js";

const router = Router();
router.use(requireIvcEnabled);

const adminAuth = [authenticate, authorize(["super_admin"])];
const propertyAssignPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:assign")];
const propertyEditPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:edit")];
const propertyCreatePerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:create")];
const consultantAuth = [authenticate, authorize(["consultant", "super_admin"])];

/* -------------------------------------------------------------------------- */
/*                                Admin Routes                                */
/* -------------------------------------------------------------------------- */

router.get("/admin", adminAuth, controller.getAdminProperties);
router.post("/admin", propertyCreatePerm, controller.createAdminProperty);
router.get("/admin/allocation-matrix", adminAuth, controller.getAdminAllocationMatrix);
router.get("/admin/:id", adminAuth, controller.getAdminPropertyById);
router.patch("/admin/:id", propertyEditPerm, controller.updateAdminProperty);
router.delete("/admin/:id", adminAuth, controller.deleteAdminProperty);
router.patch("/admin/:id/assign", propertyAssignPerm, controller.assignAdminProperty);

/* -------------------------------------------------------------------------- */
/*                          Consultant Scoped Routes                          */
/* -------------------------------------------------------------------------- */

router.get("/me", consultantAuth, controller.getConsultantProperties);
router.get("/me/:id", consultantAuth, controller.getConsultantPropertyById);
router.patch("/me/:id", consultantAuth, controller.updateConsultantProperty);

export default router;
