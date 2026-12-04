"use client";
// client/src/app/consultants/dashboard/leads/[id]/page.tsx
// Lead detail: status transitions, follow-ups, site visit scheduler + outcome recording

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  getMyLeadById,
  updateMyLead,
  addFollowUp,
  updateFollowUp,
  addVisit,
  updateVisit,
  type Lead,
  type LeadStatus,
  type FollowUp,
  type Visit,
} from "@/lib/leads.api";
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Clock,
  Calendar,
  MessageSquare,
  Plus,
  Building2,
} from "lucide-react";
import Link from "next/link";

const STATUS_TRANSITIONS: Partial<Record<LeadStatus, LeadStatus[]>> = {
  new: ["contacted", "on_hold", "lost"],
  contacted: ["requirement_understood", "details_shared", "site_visit_scheduled", "negotiation", "on_hold", "lost"],
  requirement_understood: ["details_shared", "site_visit_scheduled", "negotiation", "on_hold", "lost"],
  details_shared: ["site_visit_scheduled", "negotiation", "on_hold", "lost"],
  site_visit_scheduled: ["site_visit_completed", "on_hold", "lost"],
  site_visit_completed: ["details_shared", "negotiation", "booking_confirmed", "on_hold", "lost"],
  negotiation: ["details_shared", "booking_confirmed", "on_hold", "lost"],
  on_hold: ["contacted", "requirement_understood", "details_shared", "site_visit_scheduled", "negotiation", "lost"],
};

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

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatDateOnly(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [showFollowUpForm, setShowFollowUpForm] = useState(false);
  const [showVisitForm, setShowVisitForm] = useState(false);
  const [fuDate, setFuDate] = useState("");
  const [fuNotes, setFuNotes] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [visitLocation, setVisitLocation] = useState("");
  const [visitNotes, setVisitNotes] = useState("");

  useEffect(() => {
    let ignore = false;
    getMyLeadById(id)
      .then((r) => { if (!ignore) setLead(r.data); })
      .catch(() => router.push("/consultants/dashboard/leads"))
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id, router]);

  async function handleStatusChange(status: LeadStatus) {
    if (!lead) return;
    setStatusLoading(true);
    try {
      const r = await updateMyLead(lead._id, { status });
      setLead(r.data);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    } finally {
      setStatusLoading(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!lead || !note.trim()) return;
    setNoteLoading(true);
    try {
      const r = await updateMyLead(lead._id, { note });
      setLead(r.data);
      setNote("");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    } finally {
      setNoteLoading(false);
    }
  }

  async function handleAddFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!lead || !fuDate) return;
    try {
      const r = await addFollowUp(lead._id, { scheduledAt: new Date(fuDate).toISOString(), notes: fuNotes });
      setLead((prev) => prev ? { ...prev, followUps: r.data } : prev);
      setShowFollowUpForm(false);
      setFuDate(""); setFuNotes("");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleFollowUpDone(fu: FollowUp) {
    if (!lead) return;
    try {
      const r = await updateFollowUp(lead._id, fu._id, { outcome: "completed" });
      setLead((prev) => prev ? { ...prev, followUps: r.data } : prev);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleAddVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!lead || !visitDate) return;
    try {
      const r = await addVisit(lead._id, { scheduledAt: new Date(visitDate).toISOString(), location: visitLocation, notes: visitNotes });
      setLead((prev) => prev ? { ...prev, visits: r.data, status: "site_visit_scheduled" } : prev);
      setShowVisitForm(false);
      setVisitDate(""); setVisitLocation(""); setVisitNotes("");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleVisitOutcome(visit: Visit, outcome: Visit["outcome"]) {
    if (!lead) return;
    try {
      const r = await updateVisit(lead._id, visit._id, { outcome });
      setLead((prev) => prev ? { ...prev, visits: r.data } : prev);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!lead) return null;

  const availableTransitions = STATUS_TRANSITIONS[lead.status] || [];

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Link href="/consultants/dashboard/leads" className="text-gray-500 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{lead.name}</h1>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
          lead.slaStage === "critical" ? "bg-red-100 text-red-800" :
          lead.slaStage === "breached" ? "bg-orange-100 text-orange-800" :
          lead.slaStage === "warning" ? "bg-yellow-100 text-yellow-800" :
          "bg-green-100 text-green-800"
        }`}>
          {STATUS_LABELS[lead.status]}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Contact info */}
        <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Contact Information</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex items-center gap-2 text-gray-600">
              <Phone className="h-4 w-4 shrink-0" />
              <a href={`tel:${lead.phone}`} className="text-blue-600 hover:underline">{lead.phone}</a>
            </div>
            {lead.email && (
              <div className="flex items-center gap-2 text-gray-600">
                <Mail className="h-4 w-4 shrink-0" />
                <a href={`mailto:${lead.email}`} className="text-blue-600 hover:underline truncate">{lead.email}</a>
              </div>
            )}
            {lead.spaceTitle && (
              <div className="flex items-center gap-2 text-gray-600">
                <Building2 className="h-4 w-4 shrink-0" />
                <span>{lead.spaceTitle}</span>
              </div>
            )}
            {lead.spaceLocation && (
              <div className="flex items-center gap-2 text-gray-600">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>{lead.spaceLocation}</span>
              </div>
            )}
          </div>
          {lead.message && (
            <div className="mt-2 p-3 bg-gray-50 rounded-lg text-sm text-gray-700 italic">
              &ldquo;{lead.message}&rdquo;
            </div>
          )}
        </div>

        {/* SLA / Timeline */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3 text-sm">
          <h2 className="font-semibold text-gray-900">Timeline</h2>
          <div className="space-y-1.5 text-gray-600">
            <div className="flex justify-between"><span>Enquiry</span><span className="font-medium">{formatDateOnly(lead.createdAt)}</span></div>
            <div className="flex justify-between"><span>First Response</span><span className="font-medium">{formatDateOnly(lead.firstResponseAt)}</span></div>
            <div className={`flex justify-between ${lead.slaStage !== "ok" ? "text-orange-500 font-semibold" : ""}`}>
              <span>SLA Due</span><span>{formatDateOnly(lead.slaDueAt)}</span>
            </div>
            {lead.nextFollowUpAt && (
              <div className="flex justify-between text-blue-600">
                <span>Next Follow-up</span><span className="font-medium">{formatDateOnly(lead.nextFollowUpAt)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status transitions */}
      {availableTransitions.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-3">Move To</h2>
          <div className="flex flex-wrap gap-2">
            {availableTransitions.map((s) => (
              <button
                key={s}
                onClick={() => handleStatusChange(s)}
                disabled={statusLoading}
                className={`px-4 py-2 text-sm font-medium rounded-lg border transition-all disabled:opacity-50 ${
                  s === "booking_confirmed" ? "bg-green-600 text-white border-green-600 hover:bg-green-700" :
                  s === "lost" ? "bg-red-100 text-red-700 border-red-200 hover:bg-red-200" :
                  s === "on_hold" ? "bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200" :
                  "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                }`}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Follow-ups */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-600" /> Follow-ups ({lead.followUps?.length || 0})
          </h2>
          <button
            onClick={() => setShowFollowUpForm((v) => !v)}
            className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            <Plus className="h-4 w-4" /> Schedule
          </button>
        </div>
        {showFollowUpForm && (
          <form onSubmit={handleAddFollowUp} className="bg-blue-50 rounded-lg p-4 space-y-3">
            <input
              type="datetime-local"
              value={fuDate}
              onChange={(e) => setFuDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <textarea
              placeholder="Notes (optional)"
              value={fuNotes}
              onChange={(e) => setFuNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700">Save</button>
              <button type="button" onClick={() => setShowFollowUpForm(false)} className="px-4 py-2 text-sm font-medium border rounded-lg hover:bg-gray-50">Cancel</button>
            </div>
          </form>
        )}
        {(lead.followUps || []).length > 0 ? (
          <div className="space-y-2">
            {(lead.followUps || []).map((fu) => (
              <div key={fu._id} className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                <div>
                  <p className="text-sm font-medium text-gray-900">{formatDate(fu.scheduledAt)}</p>
                  {fu.notes && <p className="text-xs text-gray-500 mt-0.5">{fu.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    fu.outcome === "completed" ? "bg-green-100 text-green-700" :
                    fu.outcome === "pending" ? "bg-yellow-100 text-yellow-700" :
                    "bg-gray-100 text-gray-600"
                  }`}>{fu.outcome}</span>
                  {fu.outcome === "pending" && (
                    <button
                      onClick={() => handleFollowUpDone(fu)}
                      className="text-xs text-green-600 hover:text-green-800 font-medium"
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400">No follow-ups scheduled yet.</p>
        )}
      </div>

      {/* Site Visits */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-purple-600" /> Site Visits ({lead.visits?.length || 0})
          </h2>
          <button
            onClick={() => setShowVisitForm((v) => !v)}
            className="flex items-center gap-1.5 text-sm text-purple-600 hover:text-purple-800 font-medium"
          >
            <Plus className="h-4 w-4" /> Schedule Visit
          </button>
        </div>
        {showVisitForm && (
          <form onSubmit={handleAddVisit} className="bg-purple-50 rounded-lg p-4 space-y-3">
            <input
              type="datetime-local"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <input
              type="text"
              placeholder="Location (optional)"
              value={visitLocation}
              onChange={(e) => setVisitLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <textarea
              placeholder="Notes (optional)"
              value={visitNotes}
              onChange={(e) => setVisitNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 text-sm font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-700">Schedule</button>
              <button type="button" onClick={() => setShowVisitForm(false)} className="px-4 py-2 text-sm font-medium border rounded-lg hover:bg-gray-50">Cancel</button>
            </div>
          </form>
        )}
        {(lead.visits || []).length > 0 ? (
          <div className="space-y-2">
            {(lead.visits || []).map((visit) => (
              <div key={visit._id} className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                <div>
                  <p className="text-sm font-medium text-gray-900">{formatDate(visit.scheduledAt)}</p>
                  {visit.location && <p className="text-xs text-gray-500 mt-0.5"><MapPin className="h-3 w-3 inline mr-1" />{visit.location}</p>}
                  {visit.notes && <p className="text-xs text-gray-400 mt-0.5">{visit.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    visit.outcome === "visited" ? "bg-green-100 text-green-700" :
                    visit.outcome === "pending" ? "bg-yellow-100 text-yellow-700" :
                    visit.outcome === "no_show" ? "bg-red-100 text-red-700" :
                    "bg-gray-100 text-gray-600"
                  }`}>{visit.outcome}</span>
                  {visit.outcome === "pending" && (
                    <div className="flex gap-1">
                      <button onClick={() => handleVisitOutcome(visit, "visited")} className="text-xs text-green-600 hover:text-green-800 font-medium">Done</button>
                      <button onClick={() => handleVisitOutcome(visit, "no_show")} className="text-xs text-red-500 hover:text-red-700 font-medium">No-show</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400">No site visits scheduled yet.</p>
        )}
      </div>

      {/* Notes */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-gray-600" /> Activity Notes ({lead.notes?.length || 0})
        </h2>
        <form onSubmit={handleAddNote} className="flex gap-3">
          <input
            type="text"
            placeholder="Add a note..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={noteLoading || !note.trim()}
            className="px-4 py-2 text-sm font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 disabled:opacity-40"
          >
            {noteLoading ? "..." : "Add"}
          </button>
        </form>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {(lead.notes || []).slice().reverse().map((n) => (
            <div key={n._id} className="flex gap-3 text-sm">
              <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold text-xs shrink-0">
                {n.authorName.charAt(0)}
              </div>
              <div>
                <p className="text-gray-900">{n.text}</p>
                <p className="text-xs text-gray-400">{n.authorName} · {formatDate(n.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
