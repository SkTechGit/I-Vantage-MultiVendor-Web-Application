"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import {
  CheckCircle2,
  Ban,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Search,
  RefreshCw,
} from "lucide-react";

export default function AdminConsultantDirectoryPage() {
  const [profiles, setProfiles] = useState<ConsultantProfilePrivate[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [pendingRevOnly, setPendingRevOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [revisionModal, setRevisionModal] = useState<ConsultantProfilePrivate | null>(null);

  const fetchProfiles = useCallback(async () => {
    try {
      const list = await consultantsApi.adminListProfiles({
        status: statusFilter,
        search: search || undefined,
        pendingRevisionsOnly: pendingRevOnly,
      });
      setProfiles(list || []);
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, pendingRevOnly]);

  useEffect(() => {
    let active = true;
    consultantsApi
      .adminListProfiles({
        status: statusFilter,
        search: search || undefined,
        pendingRevisionsOnly: pendingRevOnly,
      })
      .then((list) => {
        if (active) setProfiles(list || []);
      })
      .catch(() => {
        if (active) setProfiles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, search, pendingRevOnly]);

  const handleTogglePublish = async (p: ConsultantProfilePrivate) => {
    try {
      const nextPublished = !(p.status === "PUBLISHED" && p.publicVisible);
      await consultantsApi.adminUpdateProfileDecision(p._id, {
        status: nextPublished ? "PUBLISHED" : "DRAFT",
        publicVisible: nextPublished,
      });
      setMessage({
        ok: true,
        text: `${p.fullName} is now ${nextPublished ? "PUBLISHED & Visible" : "hidden / DRAFT"}.`,
      });
      await fetchProfiles();
    } catch {
      setMessage({ ok: false, text: "Failed to update profile visibility." });
    }
  };

  const handleSuspend = async (p: ConsultantProfilePrivate) => {
    const reason = window.prompt(`Enter suspension reason for ${p.fullName}:`, "Compliance review hold");
    if (!reason || reason.trim().length < 5) return;
    try {
      await consultantsApi.adminSuspendConsultant(p._id, reason.trim());
      setMessage({ ok: true, text: `${p.fullName} suspended and JWT sessions revoked.` });
      await fetchProfiles();
    } catch {
      setMessage({ ok: false, text: "Failed to suspend consultant." });
    }
  };

  const handleActivate = async (p: ConsultantProfilePrivate) => {
    try {
      await consultantsApi.adminActivateConsultant(p._id);
      setMessage({ ok: true, text: `${p.fullName} reactivated.` });
      await fetchProfiles();
    } catch {
      setMessage({ ok: false, text: "Failed to reactivate consultant." });
    }
  };

  const handleApproveRevision = async (id: string) => {
    try {
      await consultantsApi.adminApproveRevision(id);
      setRevisionModal(null);
      setMessage({ ok: true, text: "Profile revision approved and applied live." });
      await fetchProfiles();
    } catch {
      setMessage({ ok: false, text: "Could not approve revision." });
    }
  };

  const handleRejectRevision = async (id: string) => {
    const reason = window.prompt("Rejection reason:", "Please clarify your operating areas.");
    if (!reason) return;
    try {
      await consultantsApi.adminRejectRevision(id, reason);
      setRevisionModal(null);
      setMessage({ ok: true, text: "Profile revision rejected." });
      await fetchProfiles();
    } catch {
      setMessage({ ok: false, text: "Could not reject revision." });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#0A1F66]">i-VC Consultant Directory</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Publish consultant profiles, review live profile revisions, and enforce suspension controls.
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            message.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {["all", "PUBLISHED", "PENDING_REVIEW", "DRAFT", "SUSPENDED"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                statusFilter === st
                  ? "bg-[#0A1F66] text-white border-[#0A1F66]"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {st}
            </button>
          ))}
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 ml-2 cursor-pointer">
            <input
              type="checkbox"
              checked={pendingRevOnly}
              onChange={(e) => setPendingRevOnly(e.target.checked)}
            />
            Pending Revisions Only
          </label>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search consultant or city..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#1E5BFF]" />
            <span>Loading consultant directory...</span>
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No consultant profiles found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Consultant</th>
                  <th className="px-4 py-3 font-bold">City &amp; Skill</th>
                  <th className="px-4 py-3 font-bold">Status / Visibility</th>
                  <th className="px-4 py-3 font-bold">Revision</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{p.fullName}</p>
                      <p className="text-[11px] text-slate-500">/{p.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-700">{p.city}</p>
                      <p className="text-xs text-slate-500">{p.primarySkill}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800">
                        {p.status}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {p.publicVisible ? "Public on /consultants" : "Hidden"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {p.revision?.pending ? (
                        <button
                          type="button"
                          onClick={() => setRevisionModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Review Diff
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      {p.status === "PUBLISHED" && p.publicVisible && (
                        <Link
                          href={`/consultants/${p.slug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Live
                        </Link>
                      )}
                      {p.status !== "SUSPENDED" && (
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0A1F66] text-white text-xs font-bold hover:bg-[#1E5BFF] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {p.status === "PUBLISHED" && p.publicVisible ? "Hide" : "Publish"}
                        </button>
                      )}
                      {p.status === "SUSPENDED" ? (
                        <button
                          type="button"
                          onClick={() => handleActivate(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Activate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSuspend(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Revision Modal */}
      {revisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-black text-[#0A1F66]">
              Pending Profile Revision — {revisionModal.fullName}
            </h2>
            <pre className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs overflow-auto max-h-64">
              {JSON.stringify(revisionModal.revision?.changes || {}, null, 2)}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevisionModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleRejectRevision(revisionModal._id)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Reject Revision
              </button>
              <button
                type="button"
                onClick={() => handleApproveRevision(revisionModal._id)}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Approve &amp; Apply Live
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
