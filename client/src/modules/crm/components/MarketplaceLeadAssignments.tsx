"use client";

import { useEffect, useState } from "react";
import { adminAssignLead, getAdminLeads, type Lead } from "@/lib/leads.api";

interface AssignableConsultant {
  id: string;
  name: string;
}

interface ConsultantProfilesResponse {
  success: boolean;
  data: Array<{
    fullName: string;
    userId: string | { _id: string; status?: string };
  }>;
}

function getAssignedId(lead: Lead) {
  const assigned = lead.assignedConsultantId;
  return typeof assigned === "string" ? assigned : assigned?._id || "";
}

async function loadLeadAssignmentData() {
  const [leadResponse, consultantResponse] = await Promise.all([
    getAdminLeads({ page: 1, limit: 100 }),
    fetch("/api/v1/admin/consultants/profiles?status=PUBLISHED", { credentials: "same-origin" }),
  ]);
  if (!consultantResponse.ok) throw new Error("Could not load eligible consultants.");
  const profileData = await consultantResponse.json() as ConsultantProfilesResponse;
  if (!profileData.success || !Array.isArray(profileData.data)) {
    throw new Error("Consultant response was invalid.");
  }
  const consultants = profileData.data.flatMap((profile) => {
    const user = profile.userId;
    if (typeof user === "string" || user.status !== "active") return [];
    return [{ id: user._id, name: profile.fullName }];
  });
  return { leads: leadResponse.data, consultants };
}

export default function MarketplaceLeadAssignments() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [consultants, setConsultants] = useState<AssignableConsultant[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function reload() {
    try {
      const data = await loadLeadAssignmentData();
      setError("");
      setLeads(data.leads);
      setConsultants(data.consultants);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load marketplace leads.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    loadLeadAssignmentData()
      .then((data) => {
        if (cancelled) return;
        setLeads(data.leads);
        setConsultants(data.consultants);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Could not load marketplace leads.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  async function assign(lead: Lead, value: string) {
    setSavingId(lead._id);
    setError("");
    try {
      const response = await adminAssignLead(lead._id, value || null);
      setLeads((current) => current.map((item) => item._id === lead._id ? response.data : item));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Assignment failed.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
        <div>
          <h1 className="text-xl font-bold text-[#0A1F66]">i-VC Marketplace Leads</h1>
          <p className="mt-1 text-sm text-slate-500">Assign, reassign, or return enquiries to the pool.</p>
        </div>
        <button onClick={() => { setLoading(true); void reload(); }} className="rounded-lg border px-3 py-2 text-sm hover:bg-slate-50">
          Refresh
        </button>
      </header>

      {error && <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="p-6 text-sm text-slate-500">Loading leads…</p>
      ) : leads.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">No marketplace enquiries yet.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {leads.map((lead) => (
            <article key={lead._id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{lead.name} <span className="font-normal text-slate-500">· {lead.phone}</span></p>
                <p className="mt-1 truncate text-sm text-slate-600">{lead.spaceTitle || "Workspace Enquiry"}</p>
                <p className="mt-1 text-xs text-slate-500">{lead.source.replace(/_/g, " ")} · {lead.status.replace(/_/g, " ")}</p>
              </div>
              <label className="text-xs font-medium text-slate-600">
                Consultant
                <select
                  aria-label={`Assign ${lead.name}`}
                  value={getAssignedId(lead)}
                  disabled={savingId === lead._id}
                  onChange={(event) => void assign(lead, event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 disabled:opacity-60"
                >
                  <option value="">Unassigned pool</option>
                  {consultants.map((consultant) => (
                    <option key={consultant.id} value={consultant.id}>{consultant.name}</option>
                  ))}
                </select>
              </label>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
