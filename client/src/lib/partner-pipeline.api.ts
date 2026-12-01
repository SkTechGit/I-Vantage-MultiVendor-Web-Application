import axiosInstance from "@/lib/axios";

export type PartnerSuggestionStatus =
  | "submitted"
  | "under_review"
  | "contacted"
  | "meeting_scheduled"
  | "documents_pending"
  | "onboarding_in_progress"
  | "onboarded"
  | "rejected"
  | "on_hold";

export type PartnerType =
  | "coworking_operator"
  | "managed_office_operator"
  | "commercial_landlord"
  | "other";

export interface PartnerDocument {
  _id: string;
  fileName: string;
  uploadedAt: string;
}

export interface PartnerSuggestion {
  _id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  area: string;
  state: string;
  partnerType: PartnerType;
  services: string[];
  website: string;
  description: string;
  notes: string;
  partnerLeadId?: string;
  propertyId?: string | null;
  documents?: PartnerDocument[];
  onboardingOwner?: string | { _id: string; fullName: string; email: string } | null;
  status: PartnerSuggestionStatus;
  statusReason?: string;
  createdAt: string;
  referredBy?: string | { _id: string; name: string; email: string };
}

export const partnerPipelineApi = {
  listMine: async () => {
    const { data } = await axiosInstance.get("/partner-pipeline/me", {
      headers: { "x-portal": "consultant" },
    });
    return data.data as PartnerSuggestion[];
  },

  createMine: async (
    payload: Omit<PartnerSuggestion, "_id" | "status" | "createdAt" | "referredBy">
  ) => {
    const { data } = await axiosInstance.post("/partner-pipeline/me", payload, {
      headers: { "x-portal": "consultant" },
    });
    return data.data as PartnerSuggestion;
  },

  listAdmin: async (params?: { status?: PartnerSuggestionStatus; search?: string }) => {
    const { data } = await axiosInstance.get("/partner-pipeline/admin", { params });
    return data as {
      data: PartnerSuggestion[];
      pagination: { total: number; page: number; limit: number; pages: number };
    };
  },

  updateAdminStatus: async (
    id: string,
    payload: { status: Exclude<PartnerSuggestionStatus, "submitted">; reason: string; onboardingOwner?: string }
  ) => {
    const { data } = await axiosInstance.patch(`/partner-pipeline/admin/${id}`, payload);
    return data.data as PartnerSuggestion;
  },

  uploadAdminDocument: async (id: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await axiosInstance.post(`/partner-pipeline/admin/${id}/documents`, formData);
    return data.data as PartnerDocument;
  },

  getAdminDocumentUrl: async (id: string, documentId: string) => {
    const { data } = await axiosInstance.get(
      `/partner-pipeline/admin/${id}/documents/${documentId}/url`
    );
    return data.data as { url: string; expiresInSeconds: number };
  },
};
