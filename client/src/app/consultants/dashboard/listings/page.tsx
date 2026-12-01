"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { consultantsApi, ConsultantListingItem } from "@/lib/consultants.api";
import {
  Building2,
  Plus,
  Search,
  ExternalLink,
  Edit3,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
} from "lucide-react";

const AVAILABILITY_OPTIONS: Array<{
  value: "available" | "temporarily_unavailable" | "sold_out";
  label: string;
}> = [
  { value: "available", label: "Available" },
  { value: "temporarily_unavailable", label: "Limited / Hold" },
  { value: "sold_out", label: "Sold Out" },
];

export default function ConsultantListingsPage() {
  const [listings, setListings] = useState<ConsultantListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingAvailId, setUpdatingAvailId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadListings = useCallback(async (currentStatus = statusFilter, currentSearch = search) => {
    setLoading(true);
    try {
      const res = await consultantsApi.getMyListings({
        status: currentStatus !== "all" ? currentStatus : undefined,
        search: currentSearch.trim() || undefined,
      });
      setListings(res.data || []);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    let active = true;
    consultantsApi
      .getMyListings({
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: search.trim() || undefined,
      })
      .then((res) => {
        if (active) setListings(res.data || []);
      })
      .catch(() => {
        if (active) setListings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, search]);

  const handleAvailabilityChange = async (
    id: string,
    availability: "available" | "temporarily_unavailable" | "sold_out"
  ) => {
    setUpdatingAvailId(id);
    setToast(null);
    try {
      const updated = await consultantsApi.toggleMyListingAvailability(id, availability);
      setListings((prev) =>
        prev.map((item) =>
          item._id === id ? { ...item, availability: updated.availability } : item
        )
      );
      setToast("Tier A availability updated live immediately.");
    } catch {
      setToast("Could not update availability right now.");
    } finally {
      setUpdatingAvailId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#0A1F66] tracking-tight">My Workspace Listings</h1>
          <p className="text-sm text-slate-600 mt-1">
            Create SEO-verified drafts, toggle live availability (Tier A), or submit live revisions without taking pages offline.
          </p>
        </div>

        <Link
          href="/consultants/dashboard/listings/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs font-bold shadow-xs transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Listing Draft</span>
        </Link>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-emerald-700 hover:underline font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, slug, city, or micro-market..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#1E5BFF]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: "all", label: "All" },
            { id: "draft", label: "Drafts" },
            { id: "pending_review", label: "Pending Review" },
            { id: "approved", label: "Approved" },
            { id: "rejected", label: "Needs Changes" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                statusFilter === tab.id
                  ? "bg-[#0A1F66] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Listings Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" />
          <span className="text-sm font-semibold">Loading your listings...</span>
        </div>
      ) : listings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No workspace listings yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Start a new listing draft, complete the SEO &amp; anti-cannibalization checklist, and submit it for review.
          </p>
          <div className="pt-2">
            <Link
              href="/consultants/dashboard/listings/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A1F66] text-white text-xs font-bold hover:bg-[#1E5BFF]"
            >
              <Plus className="w-4 h-4" /> Create First Listing
            </Link>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b">
                <tr>
                  <th className="p-4">Workspace</th>
                  <th className="p-4">Location &amp; Price</th>
                  <th className="p-4">Workflow &amp; Revisions</th>
                  <th className="p-4">Availability (Tier A Instant)</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listings.map((item) => {
                  const catObj = typeof item.categoryId === "object" ? item.categoryId : null;
                  const publicHref = `/${String(item.location?.city || "gurugram").toLowerCase()}/${
                    catObj?.slug || "coworking-spaces"
                  }/${item.slug}`;
                  const hasSeo = Boolean(item.seo?.title && item.seo?.meta);

                  return (
                    <tr key={item._id} className="hover:bg-slate-50/70">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 text-sm">{item.title}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#1E5BFF]">
                            {catObj?.name || "Workspace"}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">/{item.slug}</span>
                          {hasSeo && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                              <Sparkles className="w-3 h-3" /> SEO Ready
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-4">
                        <div className="font-semibold text-slate-800">
                          {item.location?.area}, {item.location?.city}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          ₹{Number(item.pricing?.basePrice || 0).toLocaleString("en-IN")} /{" "}
                          {item.pricing?.unit?.replace("per-", "") || "month"}
                        </div>
                      </td>

                      <td className="p-4 space-y-1">
                        <div className="flex items-center gap-2">
                          {item.status === "approved" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Approved
                            </span>
                          ) : item.status === "pending_review" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800">
                              <Clock className="w-3 h-3" /> Pending Review
                            </span>
                          ) : item.status === "rejected" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700">
                              <XCircle className="w-3 h-3" /> Rejected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              Draft
                            </span>
                          )}

                          {item.isLive && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#0A1F66] text-white">
                              LIVE (Rev #{item.publishedRevision || 0})
                            </span>
                          )}
                        </div>

                        {Boolean(item.pendingRevisionsCount && item.pendingRevisionsCount > 0) && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            {item.pendingRevisionsCount} live edit revision queued
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        <select
                          aria-label={`Availability for ${item.title}`}
                          disabled={updatingAvailId === item._id}
                          value={item.availability || "available"}
                          onChange={(e) =>
                            handleAvailabilityChange(
                              item._id,
                              e.target.value as "available" | "temporarily_unavailable" | "sold_out"
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#1E5BFF]"
                        >
                          {AVAILABILITY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {item.isLive && (
                            <Link
                              href={publicHref}
                              target="_blank"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                              title="View Live Page"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </Link>
                          )}
                          <Link
                            href={`/consultants/dashboard/listings/${item._id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-[#1E5BFF] font-bold transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{item.isLive ? "Revise" : "Edit & SEO"}</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
