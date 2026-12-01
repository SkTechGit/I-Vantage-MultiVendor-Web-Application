import { Router } from "express";
import { authenticate, authorize, requirePermission } from "../auth/auth.middleware.js";
import * as adminController from "./admin.controller.js";
import * as listingController from "../listings/listing.controller.js";
import * as serviceController from "../marketplace-services/service.controller.js";
import * as leadController from "../marketplace-leads/lead.controller.js";
import * as amenityController from "../amenities/amenity.controller.js";
import * as categoryController from "../marketplace-categories/category.controller.js";
import * as consultantController from "../consultants/consultant.controller.js";
import * as propertyController from "../properties/property.controller.js";

const router = Router();
const adminAuth = [authenticate, authorize(["super_admin"])];
const superAdminOnly = [authenticate, authorize(["super_admin"])];
const consultantReviewPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("consultant:review")];
const consultantContactPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("consultant:contact")];
const consultantManagePerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("consultant:manage")];
const listingReviewPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("listing:review")];
const listingOverridePerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:assign")];
const propertyAssignPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:assign")];
const propertyEditPerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:edit")];
const propertyCreatePerm = [authenticate, authorize(["super_admin", "user"]), requirePermission("property:create")];

/* -------------------------------------------------------------------------- */
/*                               Dashboard & Analytics                        */
/* -------------------------------------------------------------------------- */
router.get("/dashboard", adminAuth, adminController.getDashboardStats);
router.get("/analytics", adminAuth, adminController.getAdminAnalytics);

/* -------------------------------------------------------------------------- */
/*                               Vendors Management                           */
/* -------------------------------------------------------------------------- */
router.get("/vendors", adminAuth, adminController.getVendors);
router.patch("/vendors/:id/status", superAdminOnly, adminController.updateVendorStatus);
router.patch("/vendors/:id/role", superAdminOnly, adminController.updateVendorRole);
router.delete("/vendors/:id", superAdminOnly, adminController.deleteVendor);
router.get("/users", adminAuth, adminController.getAllPlatformUsers);
router.get("/audit-logs", adminAuth, adminController.getAuditLogs);

/* -------------------------------------------------------------------------- */
/*                               Listings Management                          */
/* -------------------------------------------------------------------------- */
router.get("/listings", adminAuth, listingController.getAdminListings);
router.get("/listings/revisions", listingReviewPerm, listingController.getAdminListingRevisions);
router.patch("/listings/revisions/:id/approve", listingReviewPerm, listingController.approveAdminListingRevision);
router.patch("/listings/revisions/:id/reject", listingReviewPerm, listingController.rejectAdminListingRevision);
router.get("/listings/:id", adminAuth, listingController.getAdminListingById);
router.post("/listings", adminAuth, listingController.createAdminListing);
router.patch("/listings/:id", adminAuth, listingController.updateAdminListing);
router.patch("/listings/:id/consultant-override", listingOverridePerm, listingController.setAdminListingConsultantOverride);
router.patch("/listings/:id/approve", superAdminOnly, listingController.reviewListingStatus);
router.patch("/listings/:id/live", superAdminOnly, listingController.toggleListingLive);
router.delete("/listings/:id", superAdminOnly, listingController.deleteListingByAdmin);

/* -------------------------------------------------------------------------- */
/*                               Services Management                          */
/* -------------------------------------------------------------------------- */
router.get("/services", adminAuth, serviceController.getAdminServices);
router.post("/services", adminAuth, serviceController.createAdminService);
router.patch("/services/:id", adminAuth, serviceController.updateAdminService);
router.delete("/services/:id", superAdminOnly, serviceController.deleteAdminService);

/* -------------------------------------------------------------------------- */
/*                                Leads Management                            */
/* -------------------------------------------------------------------------- */
router.get("/leads", adminAuth, leadController.getAdminLeads);
router.patch("/leads/:id", adminAuth, leadController.updateAdminLead);
router.patch("/leads/:id/assign", superAdminOnly, leadController.adminAssignLead);
router.delete("/leads/:id", superAdminOnly, leadController.deleteAdminLead);

/* -------------------------------------------------------------------------- */
/*                               Amenities Management                         */
/* -------------------------------------------------------------------------- */
router.get("/amenities", adminAuth, amenityController.getAllAmenitiesAdmin);
router.post("/amenities", superAdminOnly, amenityController.createAmenity);
router.patch("/amenities/:id", superAdminOnly, amenityController.updateAmenity);
router.delete("/amenities/:id", superAdminOnly, amenityController.deleteAmenity);

/* -------------------------------------------------------------------------- */
/*                              Categories Management                         */
/* -------------------------------------------------------------------------- */
router.get("/categories", adminAuth, categoryController.getAllMarketplaceCategoriesAdmin);
router.post("/categories", superAdminOnly, categoryController.createMarketplaceCategory);
router.patch("/categories/:id", superAdminOnly, categoryController.updateMarketplaceCategory);
router.delete("/categories/:id", superAdminOnly, categoryController.deleteMarketplaceCategory);

/* -------------------------------------------------------------------------- */
/*                      i-VC Consultants (Admin Ops)                          */
/* -------------------------------------------------------------------------- */
router.get("/consultants/applications", consultantReviewPerm, consultantController.adminListApplications);
router.get("/consultants/applications/:id", consultantReviewPerm, consultantController.adminGetApplication);
router.patch("/consultants/applications/:id/approve", consultantReviewPerm, consultantController.adminApproveApplication);
router.patch("/consultants/applications/:id/reject", consultantReviewPerm, consultantController.adminRejectApplication);
router.patch("/consultants/applications/:id/request-info", consultantReviewPerm, consultantController.adminRequestApplicationInfo);

router.get("/consultants/profiles", consultantReviewPerm, consultantController.adminListProfiles);
router.patch("/consultants/:id/profile", consultantManagePerm, consultantController.adminReviewProfileDecision);
router.get("/consultants/:id/contact", consultantContactPerm, consultantController.adminGetOfficialContact);
router.post("/consultants/:id/contact", consultantContactPerm, consultantController.adminUpdateOfficialContact);
router.patch("/consultants/:id/contact", consultantContactPerm, consultantController.adminUpdateOfficialContact);
router.patch("/consultants/:id/suspend", consultantManagePerm, consultantController.adminSuspendConsultant);
router.patch("/consultants/:id/activate", consultantManagePerm, consultantController.adminActivateConsultant);
router.patch("/consultants/:id/revision/approve", consultantReviewPerm, consultantController.adminApproveRevision);
router.patch("/consultants/:id/revision/reject", consultantReviewPerm, consultantController.adminRejectRevision);

/* -------------------------------------------------------------------------- */
/*                        Property Operations (Admin)                         */
/* -------------------------------------------------------------------------- */
router.get("/properties", adminAuth, propertyController.getAdminProperties);
router.post("/properties", propertyCreatePerm, propertyController.createAdminProperty);
router.get("/properties/allocation-matrix", adminAuth, propertyController.getAdminAllocationMatrix);
router.get("/properties/:id", adminAuth, propertyController.getAdminPropertyById);
router.patch("/properties/:id", propertyEditPerm, propertyController.updateAdminProperty);
router.delete("/properties/:id", superAdminOnly, propertyController.deleteAdminProperty);
router.patch("/properties/:id/assign", propertyAssignPerm, propertyController.assignAdminProperty);

export default router;