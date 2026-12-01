"use client";
// client/src/app/consultants/dashboard/visits/page.tsx
// Site visit calendar / list view for the consultant

import { useState, useEffect } from "react";
import { getMyLeads, type Lead } from "@/lib/leads.api";
import { Calendar, MapPin, Clock, Building2, ChevronRight } from "lucide-react";
import Link from "next/link";

interface VisitRow {
  leadId: string;
  leadName: string;
  spaceTitle: string;
  visitId: string;
  scheduledAt: string;
  location: string;
  outcome: string;
  notes: string;
}

const OUTCOME_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-700",
  visited: "bg-green-100 text-green-700",
  no_show: "bg-red-100 text-red-700",
  cancelled: "bg-gray-100 text-gray-500",
  converted: "bg-teal-100 text-teal-700",
};

export default function VisitsPage() {
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"upcoming" | "past" | "all">("upcoming");

  useEffect(() => {
    let ignore = false;
    // Fetch all leads that have visits (no status filter)
    getMyLeads({ limit: 100 })
      .then((r) => {
        if (ignore) return;
        const rows: VisitRow[] = [];
        for (const lead of r.data as Lead[]) {
          for (const v of lead.visits || []) {
            rows.push({
              leadId: lead._id,
              leadName: lead.name,
              spaceTitle: lead.spaceTitle || "General Enquiry",
              visitId: v._id,
              scheduledAt: v.scheduledAt,
              location: v.location || "",
              outcome: v.outcome,
              notes: v.notes || "",
            });
          }
        }
        rows.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
        setVisits(rows);
      })
      .catch(console.error)
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, []);

  const now = new Date();
  const filtered = visits.filter((v) => {
    const d = new Date(v.scheduledAt);
    if (filter === "upcoming") return d >= now;
    if (filter === "past") return d < now;
    return true;
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Site Visits</h1>
          <p className="text-sm text-gray-500 mt-1">{visits.length} total visits across all leads</p>
        </div>
        <Calendar className="h-6 w-6 text-purple-600" />
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-lg w-fit">
        {(["upcoming", "past", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all capitalize ${
              filter === f ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Calendar className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No {filter === "all" ? "" : filter} site visits.</p>
          <p className="text-sm text-gray-400 mt-1">Schedule visits from your lead detail pages.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {filtered.map((v) => (
            <div key={v.visitId} className="flex items-start gap-4 p-4 hover:bg-gray-50 transition-colors">
              <div className="flex-shrink-0 w-14 text-center">
                <p className="text-xs text-gray-400 uppercase">{new Date(v.scheduledAt).toLocaleString("en-IN", { month: "short" })}</p>
                <p className="text-2xl font-bold text-gray-900 leading-tight">{new Date(v.scheduledAt).getDate()}</p>
                <p className="text-xs text-gray-400">{new Date(v.scheduledAt).toLocaleString("en-IN", { weekday: "short" })}</p>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-gray-900">{v.leadName}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${OUTCOME_COLORS[v.outcome] || "bg-gray-100 text-gray-600"}`}>
                    {v.outcome}
                  </span>
                </div>
                <p className="text-sm text-gray-600 flex items-center gap-1 mt-0.5">
                  <Building2 className="h-3 w-3 shrink-0" />{v.spaceTitle}
                </p>
                <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />
                    {new Date(v.scheduledAt).toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {v.location && (
                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{v.location}</span>
                  )}
                </div>
                {v.notes && <p className="text-xs text-gray-400 mt-1 italic">{v.notes}</p>}
              </div>
              <Link
                href={`/consultants/dashboard/leads/${v.leadId}`}
                className="shrink-0 flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                View Lead <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
