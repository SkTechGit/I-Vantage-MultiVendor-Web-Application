import axiosInstance from "@/lib/axios";
import {
  clearPortalTabSession,
  getPortalFromContext,
  getPortalStorageKey,
} from "@/lib/portal-config";

const api = axiosInstance;


export const marketplaceApi = {
  // Auth
  login: async (payload: {
    email: string;
    password: string;
    requiredRole?: "vendor" | "super_admin" | "professional" | "user";
  }) => {
    const { data } = await api.post("/auth/login", payload);
    return data.data;
  },
  register: async (payload: any) => {
    const { data } = await api.post("/auth/register", payload);
    return data.data;
  },
  me: async (portal?: string) => {
    let resolvedPortal = portal;
    if (!resolvedPortal && typeof window !== "undefined") {
      const ctx = getPortalFromContext(window.location.pathname);
      if (ctx !== "all") resolvedPortal = ctx;
    }
    const query = resolvedPortal ? `?portal=${encodeURIComponent(resolvedPortal)}` : "";
    const { data } = await api.get(`/auth/me${query}`, {
      headers: resolvedPortal ? { "x-portal": resolvedPortal } : undefined,
    });
    return data.data;
  },
  logout: async (portal?: string) => {
    let resolvedPortal = portal;
    if (!resolvedPortal && typeof window !== "undefined") {
      const ctx = getPortalFromContext(window.location.pathname);
      if (ctx !== "all") resolvedPortal = ctx;
    }
    const query = resolvedPortal ? `?portal=${encodeURIComponent(resolvedPortal)}` : "";
    const scope = (resolvedPortal || "all") as "admin" | "vendor" | "professional" | "consultant" | "all";
    clearPortalTabSession(scope);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(getPortalStorageKey(scope));
      } catch {}
    }
    const { data } = await api.post(`/auth/logout${query}`, { portal: resolvedPortal });
    return data;
  },

  // Media
  getSignSignature: async (folder?: string) => {
    const { data } = await api.post("/media/sign", { folder });
    return data.data;
  },
  getMediaGallery: async (uploadedByMe = true) => {
    const { data } = await api.get(`/media${uploadedByMe ? "?uploadedBy=me" : ""}`);
    return data.data;
  },
  registerMedia: async (payload: {
    cloudinaryPublicId: string;
    secureUrl: string;
    width?: number;
    height?: number;
    format?: string;
  }) => {
    const { data } = await api.post("/media", payload);
    return data.data;
  },

  // Taxonomy (Public)
  getCategories: async () => {
    const { data } = await api.get("/marketplace-categories");
    return data.data;
  },
  getAmenities: async () => {
    const { data } = await api.get("/amenities");
    return data.data;
  },

  // Admin Amenities CRUD
  getAdminAmenities: async () => {
    const { data } = await api.get("/admin/amenities");
    return data.data;
  },
  createAdminAmenity: async (payload: { name: string; icon?: string; isActive?: boolean }) => {
    const { data } = await api.post("/admin/amenities", payload);
    return data.data;
  },
  updateAdminAmenity: async (
    id: string,
    payload: { name?: string; icon?: string; isActive?: boolean }
  ) => {
    const { data } = await api.patch(`/admin/amenities/${id}`, payload);
    return data.data;
  },
  deleteAdminAmenity: async (id: string) => {
    const { data } = await api.delete(`/admin/amenities/${id}`);
    return data;
  },

  // Vendor Listings
  getVendorListings: async (params?: { page?: number; limit?: number; status?: string; search?: string }) => {
    const { data } = await api.get("/vendor/listings", {
      params: {
        limit: 100,
        ...params,
      },
    });
    return data.data;
  },
  getVendorListingById: async (id: string) => {
    const { data } = await api.get(`/vendor/listings/${id}`);
    return data.data;
  },
  createVendorListing: async (payload: any) => {
    const { data } = await api.post("/vendor/listings", payload);
    return data.data;
  },
  updateVendorListing: async (id: string, payload: any) => {
    const { data } = await api.patch(`/vendor/listings/${id}`, payload);
    return data.data;
  },

  // Vendor Services
  getVendorServices: async () => {
    const { data } = await api.get("/vendor/services");
    return data.data;
  },
  createVendorService: async (payload: {
    name: string;
    size: string;
    price: number;
    unit?: string;
    description?: string;
  }) => {
    const { data } = await api.post("/vendor/services", payload);
    return data.data;
  },
  updateVendorService: async (id: string, payload: any) => {
    const { data } = await api.patch(`/vendor/services/${id}`, payload);
    return data.data;
  },
  deleteVendorService: async (id: string) => {
    const { data } = await api.delete(`/vendor/services/${id}`);
    return data;
  },

  // Vendor Analytics (Leads are managed exclusively by SuperAdmin)
  getVendorLeads: async () => {
    return [];
  },
  updateVendorLead: async () => {
    return null;
  },
  getVendorAnalytics: async () => {
    const { data } = await api.get("/vendor/analytics");
    return data.data;
  },

  // SuperAdmin Listings & Approvals
  getAdminListings: async (params?: {
    status?: string;
    isLive?: boolean;
    limit?: number;
    page?: number;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.isLive !== undefined) query.set("isLive", String(params.isLive));
    query.set("limit", String(params?.limit || 100));
    if (params?.page) query.set("page", String(params.page));
    if (params?.search) query.set("search", params.search);
    const { data } = await api.get(`/admin/listings?${query.toString()}`);
    return data.data;
  },
  getAdminListingsWithMeta: async (params?: {
    status?: string;
    isLive?: boolean;
    limit?: number;
    page?: number;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.isLive !== undefined) query.set("isLive", String(params.isLive));
    query.set("limit", String(params?.limit || 100));
    if (params?.page) query.set("page", String(params.page));
    if (params?.search) query.set("search", params.search);
    const { data } = await api.get(`/admin/listings?${query.toString()}`);
    return {
      listings: data.data || [],
      pagination: data.pagination as
        | { total: number; page: number; pages: number; limit: number }
        | undefined,
    };
  },
  approveListing: async (
    id: string,
    payload: { status: "approved" | "rejected" | "pending_review"; rejectionReason?: string }
  ) => {
    const { data } = await api.patch(`/admin/listings/${id}/approve`, payload);
    return data.data;
  },
  toggleLiveListing: async (id: string, isLive: boolean) => {
    const { data } = await api.patch(`/admin/listings/${id}/live`, { isLive });
    return data.data;
  },
  updateAdminListing: async (id: string, payload: any) => {
    const { data } = await api.patch(`/admin/listings/${id}`, payload);
    return data.data;
  },
  deleteAdminListing: async (id: string) => {
    const { data } = await api.delete(`/admin/listings/${id}`);
    return data;
  },
  createAdminListing: async (payload: any) => {
    const { data } = await api.post("/admin/listings", payload);
    return data.data;
  },

  // SuperAdmin Services
  getAdminServices: async () => {
    const { data } = await api.get("/admin/services");
    return data.data;
  },
  createAdminService: async (payload: any) => {
    const { data } = await api.post("/admin/services", payload);
    return data.data;
  },
  updateAdminService: async (id: string, payload: any) => {
    const { data } = await api.patch(`/admin/services/${id}`, payload);
    return data.data;
  },
  deleteAdminService: async (id: string) => {
    const { data } = await api.delete(`/admin/services/${id}`);
    return data;
  },

  // SuperAdmin Vendors, Leads & Analytics
  getAdminVendors: async () => {
    const { data } = await api.get("/admin/vendors");
    return data.data;
  },
  updateVendorStatus: async (id: string, status: "active" | "suspended") => {
    const { data } = await api.patch(`/admin/vendors/${id}/status`, { status });
    return data.data;
  },
  getAdminLeads: async (params?: { vendorId?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.vendorId) query.set("vendorId", params.vendorId);
    if (params?.status) query.set("status", params.status);
    const { data } = await api.get(`/admin/leads?${query.toString()}`);
    return data.data;
  },
  updateAdminLead: async (id: string, payload: { status?: string; note?: string }) => {
    const { data } = await api.patch(`/admin/leads/${id}`, payload);
    return data.data;
  },
  deleteAdminLead: async (id: string) => {
    const { data } = await api.delete(`/admin/leads/${id}`);
    return data;
  },
  getAdminAnalytics: async () => {
    const { data } = await api.get("/admin/analytics");
    return data.data;
  },

  // Public Marketplace Browse
  getPublicListings: async (params?: Record<string, string>) => {
    const query = new URLSearchParams(params || {});
    const { data } = await api.get(`/listings?${query.toString()}`);
    return data.data;
  },
  getPublicListingBySlug: async (slug: string) => {
    const { data } = await api.get(`/listings/${slug}`);
    return data.data;
  },
  getPublicListingContact: async (slug: string) => {
    const { data } = await api.get(`/listings/${encodeURIComponent(slug)}/contact`);
    return data.data;
  },
  trackContactEvent: async (payload: {
    listingId?: string;
    slug?: string;
    eventType: "call_click" | "email_click";
    pageUrl?: string;
  }) => {
    const { data } = await api.post("/contact-events", payload);
    return data.data;
  },
  getAdminListingRevisions: async (params?: { status?: string; tier?: string; page?: number }) => {
    const { data } = await api.get("/admin/listings/revisions", { params });
    return data;
  },
  approveAdminListingRevision: async (id: string) => {
    const { data } = await api.patch(`/admin/listings/revisions/${id}/approve`, {});
    return data;
  },
  rejectAdminListingRevision: async (id: string, reason: string) => {
    const { data } = await api.patch(`/admin/listings/revisions/${id}/reject`, { reason });
    return data;
  },
  setAdminListingConsultantOverride: async (
    id: string,
    payload: { consultantOverrideId?: string | null; reason?: string }
  ) => {
    const { data } = await api.patch(`/admin/listings/${id}/consultant-override`, payload);
    return data.data;
  },
  submitLead: async (payload: {
    listingId?: string;
    spaceLocation?: string;
    city?: string;
    name: string;
    phone: string;
    email?: string;
    message?: string;
    sourceForm?: string;
    channel?: string;
    metadata?: Record<string, string | undefined>;
    pageUrl?: string;
  }) => {
    const { data } = await api.post("/marketplace-leads", payload);
    return data.data;
  },
};
