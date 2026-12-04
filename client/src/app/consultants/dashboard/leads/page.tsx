"use client";
// client/src/app/consultants/dashboard/leads/page.tsx
// SSE-reactive lead inbox with 10-state workflow + SLA badge

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  getMyLeads,
  updateMyLead,
  type Lead,
  type LeadStatus,
  type SlaStage,
} from "@/lib/leads.api";
import {
  Phone,
  Mail,
  Calendar,
  Clock,
  Users,
  TrendingUp,
  Search,
  Filter,
  Eye,
} from "lucide-react";
import Link from "next/link";

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  requirement_understood: "Requirement Understood",
  details_shared: "Details Shared",
  site_visit_scheduled: "Visit Scheduled",
  site_visit_completed: "Visit Completed",
  negotiation: "Negotiation",
  booking_confirmed: "Booking Confirmed",
  lost: "Lost",
  on_hold: "On Hold",
};

const STATUS_COLORS: Record<LeadStatus, string> = {
  new: "bg-blue-100 text-blue-800",
  contacted: "bg-yellow-100 text-yellow-800",
  requirement_understood: "bg-orange-100 text-orange-800",
  details_shared: "bg-indigo-100 text-indigo-800",
  site_visit_scheduled: "bg-purple-100 text-purple-800",
  site_visit_completed: "bg-teal-100 text-teal-800",
  negotiation: "bg-amber-100 text-amber-800",
  booking_confirmed: "bg-green-100 text-green-800",
  lost: "bg-red-100 text-red-800",
  on_hold: "bg-gray-100 text-gray-500",
};

const SLA_COLORS: Record<SlaStage, string> = {
  ok: "text-green-600",
  warning: "text-yellow-500",
  breached: "text-orange-500",
  critical: "text-red-600",
};

function SlaBadge({ stage }: { stage: SlaStage }) {
  if (stage === "ok") return null;
  const labels: Record<SlaStage, string> = {
    ok: "",
    warning: "⚠ SLA Warning",
    breached: "🚨 SLA Breached",
    critical: "🔴 SLA Critical",
  };
  return (
    <span className={`text-xs font-semibold ${SLA_COLORS[stage]}`}>{labels[stage]}</span>
  );
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function LeadsInboxPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [updating, setUpdating] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    getMyLeads({ status: statusFilter || undefined, page, limit: 20, search: search || undefined })
      .then((r) => {
        if (!ignore) {
          setLeads(r.data);
          setTotal(r.pagination.total);
        }
      })
      .catch(console.error)
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [statusFilter, page, search]);

  async function quickUpdate(id: string, status: LeadStatus) {
    setUpdating(id);
    try {
      const r = await updateMyLead(id, { status });
      setLeads((prev) => prev.map((l) => (l._id === id ? r.data : l)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setUpdating(null);
    }
  }

  const QUICK_STATUS_NEXT: Partial<Record<LeadStatus, LeadStatus>> = {
    new: "contacted",
    contacted: "requirement_understood",
    requirement_understood: "details_shared",
    details_shared: "site_visit_scheduled",
    site_visit_scheduled: "site_visit_completed",
    site_visit_completed: "negotiation",
    negotiation: "booking_confirmed",
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Leads</h1>
          <p className="text-sm text-gray-500 mt-1">{total} total leads in your pipeline</p>
        </div>
        <div className="flex items-center gap-3">
          <TrendingUp className="h-5 w-5 text-blue-600" />
          <span className="text-sm text-blue-600 font-medium">Live Inbox</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search name, phone..."
            value={search}
            onChange={(e) => { setLoading(true); setSearch(e.target.value); setPage(1); }}
            className="pl-9 pr-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-56"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <select
            value={statusFilter}
            onChange={(e) => { setLoading(true); setStatusFilter(e.target.value); setPage(1); }}
            className="pl-9 pr-8 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white"
          >
            <option value="">All Statuses</option>
            {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(["new", "requirement_understood", "site_visit_scheduled", "booking_confirmed"] as LeadStatus[]).map((s) => {
          const count = leads.filter((l) => l.status === s).length;
          return (
            <button
              key={s}
              onClick={() => { setLoading(true); setStatusFilter(statusFilter === s ? "" : s); }}
              className={`p-3 rounded-lg border text-left transition-all ${
                statusFilter === s ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white hover:border-gray-300"
              }`}
            >
              <p className="text-xs text-gray-500">{STATUS_LABELS[s]}</p>
              <p className="text-2xl font-bold text-gray-900">{count}</p>
            </button>
          );
        })}
      </div>

      {/* Lead list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : leads.length === 0 ? (
        <div className="text-center py-20">
          <Users className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No leads match your filters.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {leads.map((lead) => {
            const nextStatus = QUICK_STATUS_NEXT[lead.status];
            return (
              <div key={lead._id} className="flex items-start gap-4 p-4 hover:bg-gray-50 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900 truncate">{lead.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[lead.status]}`}>
                      {STATUS_LABELS[lead.status]}
                    </span>
                    <SlaBadge stage={lead.slaStage} />
                  </div>
                  <p className="text-sm text-gray-600 truncate mt-0.5">{lead.spaceTitle || "General Enquiry"}</p>
                  <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                    <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{lead.phone}</span>
                    {lead.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{lead.email}</span>}
                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatDate(lead.createdAt)}</span>
                    {lead.nextFollowUpAt && (
                      <span className="flex items-center gap-1 text-orange-500">
                        <Clock className="h-3 w-3" />Follow-up: {formatDate(lead.nextFollowUpAt)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {nextStatus && (
                    <button
                      onClick={() => quickUpdate(lead._id, nextStatus)}
                      disabled={updating === lead._id}
                      className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      {updating === lead._id ? "..." : `→ ${STATUS_LABELS[nextStatus]}`}
                    </button>
                  )}
                  <Link
                    href={`/consultants/dashboard/leads/${lead._id}`}
                    className="p-1.5 text-gray-400 hover:text-blue-600 rounded"
                  >
                    <Eye className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => { setLoading(true); setPage((p) => Math.max(1, p - 1)); }}
            disabled={page === 1}
            className="px-3 py-1 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Prev
          </button>
          <span className="text-sm text-gray-600">Page {page} of {Math.ceil(total / 20)}</span>
          <button
            onClick={() => { setLoading(true); setPage((p) => p + 1); }}
            disabled={page >= Math.ceil(total / 20)}
            className="px-3 py-1 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
