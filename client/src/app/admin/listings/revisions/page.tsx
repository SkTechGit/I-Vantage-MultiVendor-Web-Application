"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { marketplaceApi } from "@/lib/marketplace.api";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

interface RevisionQueueItem {
  _id: string;
  tier: "A" | "B" | "C";
  status: "pending" | "approved" | "rejected" | "superseded";
  changeSummary?: string;
  rejectionReason?: string;
  createdAt: string;
  diff: Record<string, { from: unknown; to: unknown }>;
  seoReport?: {
    passed: boolean;
    score: number;
    maxSimilarity: number;
    blockers: Array<{ code: string; message: string }>;
    warnings: Array<{ code: string; message: string }>;
  } | null;
  listingId?: {
    _id: string;
    title: string;
    slug: string;
    status: string;
    isLive: boolean;
    publishedRevision?: number;
    location?: { city?: string; area?: string };
  } | null;
  requester?: {
    name?: string;
    fullName?: string;
    email?: string;
  } | null;
}

export default function AdminListingRevisionsPage() {
  const [revisions, setRevisions] = useState<RevisionQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [tierFilter, setTierFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadQueue = async (status = statusFilter, tier = tierFilter) => {
    setLoading(true);
    try {
      const res = await marketplaceApi.getAdminListingRevisions({
        status,
        tier: tier !== "all" ? tier : undefined,
      });
      setRevisions(res.data || []);
    } catch {
      setRevisions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    marketplaceApi
      .getAdminListingRevisions({
        status: statusFilter,
        tier: tierFilter !== "all" ? tierFilter : undefined,
      })
      .then((res) => {
        if (active) setRevisions(res.data || []);
      })
      .catch(() => {
        if (active) setRevisions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, tierFilter]);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    setMessage(null);
    try {
      await marketplaceApi.approveAdminListingRevision(id);
      setMessage({
        type: "ok",
        text: "Revision approved and merged seamlessly without downtime.",
      });
      await loadQueue();
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err?.response?.data?.message || "Could not approve revision.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = String(rejectDrafts[id] || "").trim();
    if (reason.length < 3) {
      setMessage({ type: "err", text: "Enter a short rejection reason (min 3 characters)." });
      return;
    }
    setBusyId(id);
    setMessage(null);
    try {
      await marketplaceApi.rejectAdminListingRevision(id, reason);
      setMessage({ type: "ok", text: "Revision declined; live listing remains unchanged." });
      await loadQueue();
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err?.response?.data?.message || "Could not reject revision.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const formatDiffVal = (val: unknown) => {
    if (val === null || val === undefined || val === "") return "—";
    if (typeof val === "string") return val;
    return JSON.stringify(val, null, 2);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#0A1F66] tracking-tight">
            Listing Revisions Review Queue
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review Tier B (content/SEO/media) and Tier C (price/location/slug) live revisions while public listings stay online.
          </p>
        </div>

        <Link
          href="/admin/listings"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
        >
          Back to All Properties
        </Link>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            message.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {["pending", "approved", "rejected", "superseded", "all"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                statusFilter === st
                  ? "bg-[#0A1F66] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">Tier:</span>
          {["all", "B", "C"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`px-2.5 py-1 rounded-lg font-bold ${
                tierFilter === t
                  ? "bg-[#1E5BFF] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {t === "all" ? "All Tiers" : `Tier ${t}`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading revision queue...
        </div>
      ) : revisions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-sm text-slate-500">
          No {statusFilter === "all" ? "" : statusFilter} listing revisions found.
        </div>
      ) : (
        <div className="space-y-4">
          {revisions.map((rev) => (
            <div
              key={rev._id}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        rev.tier === "C"
                          ? "bg-purple-100 text-purple-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      Tier {rev.tier} {rev.tier === "C" ? "(Admin / Price)" : "(Ops / SEO)"}
                    </span>
                    <span className="text-sm font-black text-[#0A1F66]">
                      {rev.listingId?.title || "Listing"}
                    </span>
                    {rev.listingId?.isLive && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                        Currently LIVE
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Requested by{" "}
                    <strong className="text-slate-700">
                      {rev.requester?.fullName || rev.requester?.name || rev.requester?.email || "Partner"}
                    </strong>{" "}
                    • {new Date(rev.createdAt).toLocaleString()}
                    {rev.changeSummary ? ` • "${rev.changeSummary}"` : ""}
                  </p>
                </div>

                {rev.seoReport && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 font-bold text-slate-700">
                      <Sparkles className="w-3.5 h-3.5 text-[#1E5BFF]" />
                      SEO {rev.seoReport.score}/100
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold text-slate-600">
                      Similarity {(Number(rev.seoReport.maxSimilarity || 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>

              {/* Field Diffs */}
              <div className="space-y-2">
                {Object.entries(rev.diff || {}).map(([field, change]) => (
                  <div
                    key={field}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs"
                  >
                    <div className="md:col-span-2 font-mono font-bold text-[#0A1F66]">{field}</div>
                    <div className="md:col-span-5 bg-white rounded-lg border border-red-100 p-2 text-slate-600 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                      <span className="block text-[10px] font-bold uppercase text-red-500 mb-1">
                        Before (Live)
                      </span>
                      {formatDiffVal(change?.from)}
                    </div>
                    <div className="md:col-span-5 bg-white rounded-lg border border-emerald-100 p-2 text-slate-800 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                      <span className="block text-[10px] font-bold uppercase text-emerald-600 mb-1">
                        Proposed Revision
                      </span>
                      {formatDiffVal(change?.to)}
                    </div>
                  </div>
                ))}
              </div>

              {rev.seoReport && rev.seoReport.warnings?.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>SEO Warnings:</strong>{" "}
                    {rev.seoReport.warnings.map((w) => w.message).join(" • ")}
                  </div>
                </div>
              )}

              {rev.status === "pending" ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={rejectDrafts[rev._id] || ""}
                      onChange={(e) =>
                        setRejectDrafts((prev) => ({ ...prev, [rev._id]: e.target.value }))
                      }
                      placeholder="Rejection reason if declining..."
                      className="flex-1 max-w-md rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-[#1E5BFF]"
                    />
                    <button
                      type="button"
                      disabled={busyId === rev._id}
                      onClick={() => handleReject(rev._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> Decline
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {rev.listingId?.isLive && rev.listingId?.slug && (
                      <Link
                        href={`/${String(rev.listingId.location?.city || "gurugram").toLowerCase()}/coworking-spaces/${rev.listingId.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View Live
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={busyId === rev._id}
                      onClick={() => handleApprove(rev._id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {busyId === rev._id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Approve &amp; Merge Live</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                  Status: <strong className="uppercase">{rev.status}</strong>
                  {rev.rejectionReason ? ` — Reason: ${rev.rejectionReason}` : ""}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
