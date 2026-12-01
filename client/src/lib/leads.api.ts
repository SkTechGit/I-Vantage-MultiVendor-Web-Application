// client/src/lib/leads.api.ts
// Typed API client for Consultant Lead endpoints (Phase 4)

export type LeadStatus =
  | "new"
  | "contacted"
  | "requirement_understood"
  | "details_shared"
  | "site_visit_scheduled"
  | "site_visit_completed"
  | "negotiation"
  | "booking_confirmed"
  | "lost"
  | "on_hold";

export type SlaStage = "ok" | "warning" | "breached" | "critical";

export interface FollowUp {
  _id: string;
  scheduledAt: string;
  outcome: "pending" | "completed" | "no_answer" | "rescheduled" | "cancelled";
  notes?: string;
  conductedBy?: string;
  completedAt?: string | null;
}

export interface Visit {
  _id: string;
  scheduledAt: string;
  location?: string;
  outcome: "pending" | "visited" | "no_show" | "cancelled" | "converted";
  notes?: string;
  conductedBy?: string;
  completedAt?: string | null;
}

export interface LeadNote {
  _id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface Lead {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  message?: string;
  spaceTitle?: string;
  spaceLocation?: string;
  source: string;
  channel?: string;
  status: LeadStatus;
  slaStage: SlaStage;
  slaDueAt?: string | null;
  firstResponseAt?: string | null;
  nextFollowUpAt?: string | null;
  assignedConsultantId?: string | { _id: string; name?: string; email?: string } | null;
  originalConsultantId?: string | null;
  assignmentHistory?: Array<{
    _id: string;
    fromConsultantId?: string | null;
    toConsultantId?: string | null;
    changedAt: string;
    reason?: string;
  }>;
  listingId?: { _id: string; title: string; slug: string } | null;
  propertyId?: { _id: string; name: string } | null;
  notes?: LeadNote[];
  followUps?: FollowUp[];
  visits?: Visit[];
  createdAt: string;
  updatedAt: string;
}

export interface LeadListResponse {
  success: boolean;
  data: Lead[];
  pagination: { total: number; page: number; pages: number; limit: number };
}

const BASE = "/api/v1";

// ---- Consultant ----

export async function getMyLeads(params?: {
  status?: string;
  page?: number;
  limit?: number;
  search?: string;
}): Promise<LeadListResponse> {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.search) q.set("search", params.search);
  const res = await fetch(`${BASE}/consultants/me/leads?${q}`);
  if (!res.ok) throw new Error("Failed to fetch leads");
  return res.json();
}

export async function getMyLeadById(id: string): Promise<{ success: boolean; data: Lead }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}`);
  if (!res.ok) throw new Error("Failed to fetch lead");
  return res.json();
}

export async function updateMyLead(
  id: string,
  body: { status?: LeadStatus; note?: string; nextFollowUpAt?: string }
): Promise<{ success: boolean; data: Lead }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || "Failed to update lead");
  }
  return res.json();
}

export async function addFollowUp(
  id: string,
  body: { scheduledAt: string; notes?: string }
): Promise<{ success: boolean; data: FollowUp[] }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}/followups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to add follow-up");
  return res.json();
}

export async function updateFollowUp(
  id: string,
  fid: string,
  body: { outcome?: string; notes?: string; scheduledAt?: string }
): Promise<{ success: boolean; data: FollowUp[] }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}/followups/${fid}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to update follow-up");
  return res.json();
}

export async function addVisit(
  id: string,
  body: { scheduledAt: string; location?: string; notes?: string }
): Promise<{ success: boolean; data: Visit[] }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}/visits`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to schedule visit");
  return res.json();
}

export async function updateVisit(
  id: string,
  vid: string,
  body: { outcome?: string; notes?: string }
): Promise<{ success: boolean; data: Visit[] }> {
  const res = await fetch(`${BASE}/consultants/me/leads/${id}/visits/${vid}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to update visit");
  return res.json();
}

// ---- Admin ----

export async function getAdminLeads(params?: {
  status?: string;
  consultantId?: string;
  page?: number;
  limit?: number;
}): Promise<LeadListResponse> {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.consultantId) q.set("consultantId", params.consultantId);
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  const res = await fetch(`${BASE}/marketplace-leads/admin?${q}`);
  if (!res.ok) throw new Error("Failed to fetch admin leads");
  return res.json();
}

export async function adminAssignLead(
  id: string,
  consultantId: string | null
): Promise<{ success: boolean; data: Lead }> {
  const res = await fetch(`${BASE}/marketplace-leads/admin/${id}/assign`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ consultantId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || "Failed to assign lead");
  }
  return res.json();
}
