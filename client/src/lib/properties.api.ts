import api from "./axios";

export interface AssignmentHistoryEntry {
  _id: string;
  consultantId: {
    _id: string;
    fullName: string;
    email: string;
    officialPhone?: string;
  } | string;
  from: string;
  to: string | null;
  reason?: string;
  assignedBy: {
    _id: string;
    fullName: string;
    email: string;
  } | string;
}

export interface Property {
  _id: string;
  name: string;
  address: string;
  city: string;
  area: string;
  geo?: {
    lat: number | null;
    lng: number | null;
  };
  partner?: {
    name?: string;
    phone?: string;
    email?: string;
    vendorUserId?: {
      _id: string;
      fullName: string;
      email: string;
    } | string | null;
  };
  consultantId?: {
    _id: string;
    fullName: string;
    email: string;
    officialPhone?: string;
    avatar?: string;
    role?: string;
    status?: string;
  } | null;
  status: "unassigned" | "assigned" | "on_hold" | "archived";
  assignmentHistory?: AssignmentHistoryEntry[];
  manualReviewRequired?: boolean;
  notes?: string;
  linkedListingsCount?: number;
  openLeadsCount?: number;
  listings?: Array<{
    _id: string;
    title: string;
    slug: string;
    status: string;
    isLive: boolean;
    availability: string;
    pricing: { basePrice: number; unit: string; currency: string };
    effectiveConsultantId?: string;
    consultantOverrideId?: string | null;
  }>;
  openLeads?: Array<{
    _id: string;
    name: string;
    phone: string;
    email: string;
    source: string;
    status: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface AllocationConsultant {
  consultantId: string;
  fullName: string;
  email: string;
  officialPhone?: string;
  avatar?: string;
  assignedPropertyCount: number;
  capacityTarget: number;
  capacityPercentage: number;
  isAtCapacity: boolean;
  openLeadCount: number;
  cities: string[];
}

export interface AllocationMatrixData {
  summary: {
    totalProperties: number;
    assignedCount: number;
    unassignedCount: number;
    activeConsultantsCount: number;
    capacityTargetDefault: number;
  };
  consultants: AllocationConsultant[];
}

export interface PropertyQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  city?: string;
  status?: string;
  consultantId?: string;
}

export const propertiesApi = {
  /* Admin endpoints */
  getAdminProperties: async (params: PropertyQueryParams = {}) => {
    const res = await api.get("/properties/admin", { params });
    return res.data?.data || { properties: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 1 } };
  },

  getAdminPropertyById: async (id: string): Promise<Property> => {
    const res = await api.get(`/properties/admin/${id}`);
    return res.data?.data;
  },

  createProperty: async (data: Partial<Property>) => {
    const res = await api.post("/properties/admin", data);
    return res.data?.data;
  },

  updateProperty: async (id: string, data: Partial<Property>) => {
    const res = await api.patch(`/properties/admin/${id}`, data);
    return res.data?.data;
  },

  deleteProperty: async (id: string) => {
    const res = await api.delete(`/properties/admin/${id}`);
    return res.data?.data;
  },

  assignProperty: async (
    id: string,
    payload: { consultantId: string | null; reason?: string; capacityWarningAcknowledged?: boolean }
  ) => {
    const res = await api.patch(`/properties/admin/${id}/assign`, payload);
    return res.data?.data;
  },

  getAllocationMatrix: async (): Promise<AllocationMatrixData> => {
    const res = await api.get("/properties/admin/allocation-matrix");
    return res.data?.data;
  },

  /* Consultant scoped endpoints */
  getMyProperties: async (params: { page?: number; limit?: number; search?: string } = {}) => {
    const res = await api.get("/properties/me", { params });
    return res.data?.data || { properties: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 1 } };
  },

  getMyPropertyById: async (id: string): Promise<Property> => {
    const res = await api.get(`/properties/me/${id}`);
    return res.data?.data;
  },

  updateMyProperty: async (id: string, data: { notes?: string; manualReviewRequired?: boolean }) => {
    const res = await api.patch(`/properties/me/${id}`, data);
    return res.data?.data;
  },
};
