import axiosInstance from "@/lib/axios";

export interface ConsultantExperience {
  _id?: string;
  title: string;
  organization?: string;
  startYear: number;
  endYear?: number | null;
  description?: string;
}

export interface ConsultantPublicItem {
  _id: string;
  id: string;
  slug: string;
  fullName: string;
  headline: string;
  bio: string;
  photoUrl?: string;
  city: string;
  state?: string;
  operatingAreas: string[];
  secondaryCities: string[];
  skills: string[];
  primarySkill: string;
  languages: string[];
  yearsExperience: number;
  experience: ConsultantExperience[];
  linkedinUrl?: string;
  websiteUrl?: string;
  workPreference: "full_time" | "part_time" | "flexible";
  contactPublicApproved: boolean;
  officialPhone?: string;
  officialEmail?: string;
  updatedAt?: string;
}

export interface ConsultantProfilePrivate extends ConsultantPublicItem {
  userId: string;
  status: string;
  publicVisible: boolean;
  capacityTarget: number;
  version: number;
  contactHistory?: {
    phone?: string;
    email?: string;
    from: string;
    to?: string | null;
    reason?: string;
  }[];
  revision?: {
    pending: boolean;
    changes?: Record<string, unknown>;
    requestedAt?: string;
    rejectionReason?: string;
  };
}

export interface ConsultantApplicationItem {
  _id: string;
  refNo?: string | null;
  emailNorm: string;
  phoneNorm: string;
  emailVerified: boolean;
  currentStep: number;
  applicationSource?: string;
  steps: {
    step1?: Record<string, unknown>;
    step2?: Record<string, unknown>;
    step3?: Record<string, unknown>;
  };
  utm?: {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
    term?: string;
    landing_page?: string;
  };
  status: string;
  reviewReason?: string;
  reviewerNotes?: string;
  submittedAt?: string;
  createdAt?: string;
}

export interface ConsultantNotificationItem {
  _id: string;
  title: string;
  message: string;
  category: string;
  priority: "high" | "normal" | "low";
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export const consultantsApi = {
  // Public directory & profile
  listPublic: async (params?: { city?: string; page?: number; limit?: number }) => {
    const { data } = await axiosInstance.get("/consultants", { params });
    return data as {
      success: boolean;
      data: ConsultantPublicItem[];
      pagination: { total: number; page: number; pages: number; limit: number };
    };
  },

  getPublicBySlug: async (slug: string) => {
    const { data } = await axiosInstance.get(`/consultants/${encodeURIComponent(slug)}`);
    return data.data as ConsultantPublicItem;
  },

  submitProfileEnquiry: async (payload: {
    name: string;
    phone: string;
    email?: string;
    message?: string;
    spaceLocation?: string;
    city?: string;
    sourceForm?: string;
    channel?: string;
    metadata?: Record<string, string | undefined>;
  }) => {
    const { data } = await axiosInstance.post("/marketplace-leads", {
      ...payload,
      source: "general_enquiry",
    });
    return data;
  },

  // 3-step Application & Email Verification (NO OTP)
  startApplication: async (payload: {
    fullName: string;
    email: string;
    phone: string;
    city: string;
    honeypot?: string;
    utm?: Record<string, string>;
    metadata?: Record<string, string | undefined>;
    qualification?: {
      education?: string;
      graduationYear?: string;
      currentStatus?: string;
      experience?: string;
      commissionComfortable?: "yes" | "no" | "";
      openToTravel?: "yes" | "no" | "";
      motivation?: string;
      consentAccepted?: boolean;
    };
    sourceForm?: string;
    channel?: string;
  }) => {
    const { data } = await axiosInstance.post("/consultants/applications/start", payload);
    return data as {
      status?: string;
      emailSent?: boolean;
      emailVerified?: boolean;
      applicationId?: string;
      refNo?: string | null;
      message?: string;
    };
  },

  verifyEmail: async (token: string) => {
    const { data } = await axiosInstance.post("/consultants/applications/verify-email", { token });
    return data.data as { application: ConsultantApplicationItem; resumeToken: string };
  },

  getMyApplication: async (resumeToken: string) => {
    const { data } = await axiosInstance.get("/consultants/applications/me", {
      headers: { "x-resume-token": resumeToken },
    });
    return data.data as ConsultantApplicationItem;
  },

  saveApplicationDraft: async (
    resumeToken: string,
    payload: {
      currentStep?: number;
      steps?: ConsultantApplicationItem["steps"];
    }
  ) => {
    const { data } = await axiosInstance.patch("/consultants/applications/me", payload, {
      headers: { "x-resume-token": resumeToken },
    });
    return data.data as ConsultantApplicationItem;
  },

  submitApplication: async (resumeToken: string, consentAccepted: boolean) => {
    const { data } = await axiosInstance.post(
      "/consultants/applications/me/submit",
      { consentAccepted },
      { headers: { "x-resume-token": resumeToken } }
    );
    return data.data as ConsultantApplicationItem;
  },

  setPassword: async (payload: { token: string; password: string }) => {
    const { data } = await axiosInstance.post("/auth/consultant/set-password", payload);
    return data;
  },

  loginConsultant: async (payload: { email: string; password: string }) => {
    const { data } = await axiosInstance.post("/auth/consultant/login", payload, {
      headers: { "x-portal": "consultant" },
    });
    return data;
  },

  // Consultant Scoped Console (/me)
  getMyOverview: async () => {
    const { data } = await axiosInstance.get("/consultants/me/overview", {
      headers: { "x-portal": "consultant" },
    });
    return data.data as {
      profile: ConsultantProfilePrivate;
      unreadNotifications: number;
      recentNotifications: ConsultantNotificationItem[];
      metrics: {
        assignedProperties: number;
        liveListings: number;
        openLeads: number;
        capacityTarget: number;
      };
    };
  },

  getMyProfile: async () => {
    const { data } = await axiosInstance.get("/consultants/me/profile", {
      headers: { "x-portal": "consultant" },
    });
    return data.data as ConsultantProfilePrivate;
  },

  updateMyProfile: async (payload: Partial<ConsultantProfilePrivate>) => {
    const { data } = await axiosInstance.patch("/consultants/me/profile", payload, {
      headers: { "x-portal": "consultant" },
    });
    return data;
  },

  submitMyProfileForReview: async () => {
    const { data } = await axiosInstance.post(
      "/consultants/me/profile/submit",
      {},
      { headers: { "x-portal": "consultant" } }
    );
    return data.data as ConsultantProfilePrivate;
  },

  uploadMyPhoto: async (file: File) => {
    const formData = new FormData();
    formData.append("photo", file);
    const { data } = await axiosInstance.post("/consultants/me/profile/photo", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
        "x-portal": "consultant",
      },
    });
    return data.data as ConsultantProfilePrivate;
  },

  getMyNotifications: async (params?: { limit?: number; unreadOnly?: boolean }) => {
    const { data } = await axiosInstance.get("/consultants/me/notifications", {
      params,
      headers: { "x-portal": "consultant" },
    });
    return data.data as {
      notifications: ConsultantNotificationItem[];
      unreadCount: number;
      total: number;
    };
  },

  markMyNotificationRead: async (id: string) => {
    const { data } = await axiosInstance.patch(
      `/consultants/me/notifications/${id}/read`,
      {},
      { headers: { "x-portal": "consultant" } }
    );
    return data.data;
  },

  markAllMyNotificationsRead: async () => {
    const { data } = await axiosInstance.patch(
      "/consultants/me/notifications/read-all",
      {},
      { headers: { "x-portal": "consultant" } }
    );
    return data.data;
  },

  // Admin Ops
  adminListApplications: async (params?: { status?: string; search?: string }) => {
    const { data } = await axiosInstance.get("/admin/consultants/applications", { params });
    return data;
  },

  adminApproveApplication: async (
    id: string,
    payload?: { reviewerNotes?: string; publishImmediately?: boolean }
  ) => {
    const { data } = await axiosInstance.patch(
      `/admin/consultants/applications/${id}/approve`,
      payload || {}
    );
    return data;
  },

  adminRejectApplication: async (id: string, reason: string) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/applications/${id}/reject`, {
      reason,
    });
    return data;
  },

  adminRequestApplicationInfo: async (id: string, reason: string) => {
    const { data } = await axiosInstance.patch(
      `/admin/consultants/applications/${id}/request-info`,
      { reason }
    );
    return data;
  },

  adminListProfiles: async (params?: {
    status?: string;
    search?: string;
    pendingRevisionsOnly?: boolean;
  }) => {
    const { data } = await axiosInstance.get("/admin/consultants/profiles", { params });
    return data.data as ConsultantProfilePrivate[];
  },

  adminUpdateProfileDecision: async (
    id: string,
    payload: { status?: string; publicVisible?: boolean; capacityTarget?: number }
  ) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/profile`, payload);
    return data;
  },

  adminUpdateOfficialContact: async (
    id: string,
    payload: {
      officialPhone?: string | null;
      officialEmail?: string | null;
      contactPublicApproved?: boolean;
      reason: string;
    }
  ) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/contact`, payload);
    return data;
  },

  adminSuspendConsultant: async (id: string, reason: string) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/suspend`, { reason });
    return data;
  },

  adminActivateConsultant: async (id: string) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/activate`, {});
    return data;
  },

  adminApproveRevision: async (id: string) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/revision/approve`, {});
    return data;
  },

  adminRejectRevision: async (id: string, reason: string) => {
    const { data } = await axiosInstance.patch(`/admin/consultants/${id}/revision/reject`, {
      reason,
    });
    return data;
  },

  // Consultant Scoped Listings & SEO Console (Phase 3)
  getMyListings: async (params?: { status?: string; availability?: string; search?: string; page?: number }) => {
    const { data } = await axiosInstance.get("/consultants/me/listings", {
      params,
      headers: { "x-portal": "consultant" },
    });
    return data as {
      data: ConsultantListingItem[];
      pagination: { total: number; page: number; pages: number; limit: number };
    };
  },

  getMyListingById: async (id: string) => {
    const { data } = await axiosInstance.get(`/consultants/me/listings/${id}`, {
      headers: { "x-portal": "consultant" },
    });
    return data.data as ConsultantListingDetail;
  },

  createMyListingDraft: async (payload: Record<string, unknown>) => {
    const { data } = await axiosInstance.post("/consultants/me/listings", payload, {
      headers: { "x-portal": "consultant" },
    });
    return data as { data: ConsultantListingItem; seoReport: SeoValidationReport };
  },

  updateMyListingDraft: async (id: string, payload: Record<string, unknown>) => {
    const { data } = await axiosInstance.patch(`/consultants/me/listings/${id}/draft`, payload, {
      headers: { "x-portal": "consultant" },
    });
    return data as { data: ConsultantListingItem; seoReport: SeoValidationReport };
  },

  runMyListingSeoCheck: async (idOrPreview: string, payload?: Record<string, unknown>) => {
    const { data } = await axiosInstance.post(
      `/consultants/me/listings/${idOrPreview}/seo-check`,
      payload || {},
      { headers: { "x-portal": "consultant" } }
    );
    return data.data as SeoValidationReport;
  },

  submitMyListingForReview: async (id: string) => {
    const { data } = await axiosInstance.post(
      `/consultants/me/listings/${id}/submit`,
      {},
      { headers: { "x-portal": "consultant" } }
    );
    return data as { data: ConsultantListingItem; seoReport: SeoValidationReport };
  },

  toggleMyListingAvailability: async (
    id: string,
    availability: "available" | "temporarily_unavailable" | "sold_out"
  ) => {
    const { data } = await axiosInstance.patch(
      `/consultants/me/listings/${id}/availability`,
      { availability },
      { headers: { "x-portal": "consultant" } }
    );
    return data.data as ConsultantListingItem;
  },

  submitMyListingRevision: async (id: string, payload: Record<string, unknown>) => {
    const { data } = await axiosInstance.post(`/consultants/me/listings/${id}/revisions`, payload, {
      headers: { "x-portal": "consultant" },
    });
    return data as { data: ListingRevisionItem | ConsultantListingItem; appliedInstantly: boolean };
  },
};

export interface SeoCheckIssue {
  code: string;
  field: string;
  message: string;
}

export interface SeoValidationReport {
  passed: boolean;
  score: number;
  wordCount: number;
  slugLength: number;
  maxSimilarity: number;
  similarListing: { _id: string | null; title: string; slug: string; similarity: number } | null;
  blockers: SeoCheckIssue[];
  warnings: SeoCheckIssue[];
  thresholds: {
    warn: number;
    block: number;
    minWords: number;
    recommendedWords: number;
    maxSlugLength: number;
  };
}

export interface ListingRevisionItem {
  _id: string;
  listingId: string;
  tier: "A" | "B" | "C";
  status: "pending" | "approved" | "rejected" | "superseded";
  payload: Record<string, unknown>;
  diff: Record<string, { from: unknown; to: unknown }>;
  seoReport?: SeoValidationReport | null;
  changeSummary?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface ConsultantListingItem {
  _id: string;
  id: string;
  title: string;
  slug: string;
  description: string;
  categoryId: { _id: string; name: string; slug: string } | string;
  location: { city: string; area: string; address: string };
  pricing: { basePrice: number; currency: string; unit: string };
  capacity?: number;
  availability: "available" | "temporarily_unavailable" | "sold_out";
  seo?: {
    title?: string;
    meta?: string;
    h1?: string;
    keywords?: string[];
    altTexts?: string[];
    internalLinks?: string[];
  };
  media?: Array<{ mediaId: { _id?: string; secureUrl?: string } | string; order?: number }>;
  serviceIds?: string[];
  amenityIds?: string[];
  customAmenities?: string[];
  status: string;
  isLive: boolean;
  publishedRevision?: number;
  rejectionReason?: string;
  pendingRevisionsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConsultantListingDetail extends ConsultantListingItem {
  revisions: ListingRevisionItem[];
  seoReport: SeoValidationReport;
}
