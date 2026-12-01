import * as listingService from "./listing.service.js";
import * as listingContactService from "./listingContact.service.js";
import * as listingRevisionService from "./listingRevision.service.js";
import { contactEventSchema } from "./listing.validation.js";

/**
 * Public: GET /api/v1/listings/sitemap?chunk=1&limit=5000
 */
export const getSitemapListings = async (req, res, next) => {
  try {
    const result = await listingService.getSitemapListings(req.query);
    res.status(200).json({
      success: true,
      data: result.urls,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Public: GET /api/v1/listings/:slug/contact
 */
export const getPublicListingContact = async (req, res, next) => {
  try {
    const result = await listingContactService.getPublicListingContactBySlug(req.params.slug);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Public: POST /api/v1/contact-events
 */
export const recordPublicContactEvent = async (req, res, next) => {
  try {
    const parsed = contactEventSchema.parse(req.body);
    const result = await listingContactService.recordContactEvent({
      ...parsed,
      ip: req.ip || "",
    });
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Public: GET /api/v1/listings
 */
export const getPublicListings = async (req, res, next) => {
  try {
    const result = await listingService.getPublicListings(req.query);
    res.status(200).json({
      success: true,
      data: result.listings,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Public: GET /api/v1/listings/:slug
 */
export const getPublicListingBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const listing = await listingService.getPublicListingBySlug(slug);

    if (!listing) {
      return res.status(404).json({
        success: false,
        message: "Listing not found or is currently not available.",
      });
    }

    res.status(200).json({
      success: true,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: GET /api/v1/vendor/listings
 */
export const getVendorListings = async (req, res, next) => {
  try {
    const result = await listingService.getVendorListings(
      req.user._id,
      req.query,
      req.user
    );
    res.status(200).json({
      success: true,
      data: result.listings,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: POST /api/v1/vendor/listings
 */
export const createVendorListing = async (req, res, next) => {
  try {
    const listing = await listingService.createVendorListing(
      req.user._id,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      message: "Listing submitted successfully. Awaiting administrator review.",
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: PATCH /api/v1/vendor/listings/:id
 */
export const updateVendorListing = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await listingService.updateVendorListing(
      id,
      req.user._id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      message: "Listing updated successfully.",
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: GET /api/v1/admin/listings
 */
export const getAdminListings = async (req, res, next) => {
  try {
    const result = await listingService.getAdminListings(req.query);
    res.status(200).json({
      success: true,
      data: result.listings,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: PATCH /api/v1/admin/listings/:id
 */
export const updateAdminListing = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await listingService.updateAdminListing(
      id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      message: "Listing updated successfully by administrator.",
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: PATCH /api/v1/admin/listings/:id/approve
 */
export const reviewListingStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await listingService.reviewListingStatus(
      id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      message: `Listing status updated to ${listing.status}.`,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: PATCH /api/v1/admin/listings/:id/live
 */
export const toggleListingLive = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isLive } = req.body;
    const listing = await listingService.toggleListingLive(
      id,
      isLive,
      req.user
    );
    res.status(200).json({
      success: true,
      message: `Listing is now ${listing.isLive ? "LIVE on marketplace" : "OFFLINE"}.`,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: DELETE /api/v1/admin/listings/:id
 */
export const deleteListingByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await listingService.deleteListingByAdmin(id, req.user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: GET /api/v1/vendor/listings/:id
 */
export const getVendorListingById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await listingService.getVendorListingById(id, req.user._id, req.user);
    res.status(200).json({
      success: true,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: GET /api/v1/admin/listings/:id
 */
export const getAdminListingById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const listing = await listingService.getAdminListingById(id);
    res.status(200).json({
      success: true,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: POST /api/v1/admin/listings
 */
export const createAdminListing = async (req, res, next) => {
  try {
    const listing = await listingService.createAdminListing(req.body, req.user);
    res.status(201).json({
      success: true,
      message: "Listing created successfully.",
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Vendor: GET /api/v1/vendor/analytics
 */
export const getVendorAnalytics = async (req, res, next) => {
  try {
    const data = await listingService.getVendorAnalytics(req.user._id, req.user);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                       Consultant Listing Console (i-VC)                    */
/* -------------------------------------------------------------------------- */

export const getConsultantListings = async (req, res, next) => {
  try {
    const result = await listingRevisionService.getConsultantListings(req, req.query);
    res.status(200).json({
      success: true,
      data: result.listings,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getConsultantListingById = async (req, res, next) => {
  try {
    const data = await listingRevisionService.getConsultantListingById(req, req.params.id);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const createConsultantListingDraft = async (req, res, next) => {
  try {
    const result = await listingRevisionService.createConsultantListingDraft(req, req.body);
    res.status(201).json({
      success: true,
      message: "Listing draft created successfully.",
      data: result.listing,
      seoReport: result.seoReport,
    });
  } catch (error) {
    next(error);
  }
};

export const updateConsultantListingDraft = async (req, res, next) => {
  try {
    const result = await listingRevisionService.updateConsultantListingDraft(
      req,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      message: "Listing draft updated.",
      data: result.listing,
      seoReport: result.seoReport,
    });
  } catch (error) {
    next(error);
  }
};

export const runConsultantListingSeoCheck = async (req, res, next) => {
  try {
    const seoReport = await listingRevisionService.runConsultantListingSeoCheck(
      req,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      data: seoReport,
    });
  } catch (error) {
    next(error);
  }
};

export const submitConsultantListingForReview = async (req, res, next) => {
  try {
    const result = await listingRevisionService.submitConsultantListingForReview(
      req,
      req.params.id
    );
    res.status(200).json({
      success: true,
      message: "Listing submitted for Ops/Admin review.",
      data: result.listing,
      seoReport: result.seoReport,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleConsultantListingAvailability = async (req, res, next) => {
  try {
    const listing = await listingRevisionService.toggleConsultantListingAvailability(
      req,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      message: `Listing availability updated to ${listing.availability}.`,
      data: listing,
    });
  } catch (error) {
    next(error);
  }
};

export const submitConsultantListingRevision = async (req, res, next) => {
  try {
    const result = await listingRevisionService.submitConsultantListingRevision(
      req,
      req.params.id,
      req.body
    );
    res.status(result.appliedInstantly ? 200 : 201).json({
      success: true,
      message: result.appliedInstantly
        ? "Availability updated live immediately."
        : "Revision queued for approval. Live listing remains online.",
      data: result.revision || result.listing,
      appliedInstantly: result.appliedInstantly,
    });
  } catch (error) {
    next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                       Admin Revision Queue & Overrides                     */
/* -------------------------------------------------------------------------- */

export const getAdminListingRevisions = async (req, res, next) => {
  try {
    const result = await listingRevisionService.getAdminListingRevisions(req.query);
    res.status(200).json({
      success: true,
      data: result.revisions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const approveAdminListingRevision = async (req, res, next) => {
  try {
    const result = await listingRevisionService.approveListingRevision(req.params.id, req.user);
    res.status(200).json({
      success: true,
      message: "Listing revision approved and published seamlessly.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectAdminListingRevision = async (req, res, next) => {
  try {
    const revision = await listingRevisionService.rejectListingRevision(
      req.params.id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      message: "Listing revision rejected. Live listing remains unchanged.",
      data: revision,
    });
  } catch (error) {
    next(error);
  }
};

export const setAdminListingConsultantOverride = async (req, res, next) => {
  try {
    const result = await listingRevisionService.setAdminListingConsultantOverride(
      req.params.id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      message: "Listing consultant override updated.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
