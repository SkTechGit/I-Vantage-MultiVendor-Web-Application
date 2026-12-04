"use client";

import React, { useEffect, useState, useCallback } from "react";
import { consultantsApi, ConsultantApplicationItem } from "@/lib/consultants.api";
import {
  CheckCircle2,
  XCircle,
  MessageSquare,
  Search,
  Loader2,
  Eye,
  ShieldCheck,
} from "lucide-react";

export default function AdminConsultantApplicationsPage() {
  const [applications, setApplications] = useState<ConsultantApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ConsultantApplicationItem | null>(null);
  const [actionMode, setActionMode] = useState<"approve" | "reject" | "needs_info" | null>(null);
  const [reason, setReason] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const fetchApps = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await consultantsApi.adminListApplications({
        status: statusFilter,
        search: search || undefined,
      });
      if (!Array.isArray(res?.data)) {
        throw new Error("The applications response was not in the expected format.");
      }
      setApplications(res.data);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      setLoadError(
        error.response?.data?.message ||
          (err instanceof Error ? err.message : "Could not load consultant applications.")
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    let active = true;
    consultantsApi
      .adminListApplications({
        status: statusFilter,
        search: search || undefined,
      })
      .then((res: { data?: ConsultantApplicationItem[] }) => {
        if (!Array.isArray(res?.data)) {
          throw new Error("The applications response was not in the expected format.");
        }
        if (active) {
          setApplications(res.data);
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        const error = err as { response?: { data?: { message?: string } } };
        if (active) {
          setLoadError(
            error.response?.data?.message ||
              (err instanceof Error ? err.message : "Could not load consultant applications.")
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, search]);

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !actionMode) return;
    setSubmitting(true);
    setMessage(null);
    try {
      if (actionMode === "approve") {
        await consultantsApi.adminApproveApplication(selected._id, {
          publishImmediately,
        });
        setMessage({
          ok: true,
          text: `Approved ${selected.refNo || selected.emailNorm}. Set-password email queued.`,
        });
      } else if (actionMode === "reject") {
        await consultantsApi.adminRejectApplication(selected._id, reason);
        setMessage({ ok: true, text: `Rejected application.` });
      } else if (actionMode === "needs_info") {
        await consultantsApi.adminRequestApplicationInfo(selected._id, reason);
        setMessage({ ok: true, text: `Requested additional info from applicant.` });
      }
      setActionMode(null);
      setReason("");
      setSelected(null);
      await fetchApps();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } }; message?: string };
      setMessage({ ok: false, text: e2?.response?.data?.message || "Action failed." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#0A1F66]">i-VC Applications Queue</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Review applications, manually verify applicant mobile numbers, and approve consultant onboarding.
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

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {["all", "submitted", "needs_info", "draft", "approved", "rejected"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setLoading(true);
                setLoadError(null);
                setStatusFilter(st);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase cursor-pointer border transition ${
                statusFilter === st
                  ? "bg-[#0A1F66] text-white border-[#0A1F66]"
                  : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setLoading(true);
              setLoadError(null);
              setSearch(e.target.value);
            }}
            placeholder="Search name, refNo, email, phone..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#1E5BFF]" />
            <span>Loading applications...</span>
          </div>
        ) : loadError ? (
          <div className="p-10 text-center">
            <p className="text-sm text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchApps()}
              className="mt-3 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        ) : applications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No applications found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 font-bold">Ref / Applicant</th>
                  <th className="px-4 py-3 font-bold">City &amp; Email</th>
                  <th className="px-4 py-3 font-bold">Phone (Manual Check)</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((app) => {
                  const fullName = String(app.steps?.step1?.fullName || "Unnamed");
                  const city = String(app.steps?.step1?.city || "—");
                  const canReview = ["submitted", "under_review", "needs_info"].includes(app.status);
                  return (
                    <tr key={app._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{fullName}</p>
                        <p className="text-[11px] font-mono text-[#1E5BFF]">
                          {app.refNo || "Draft (No Ref)"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-700 font-medium">{city}</p>
                        <p className="text-xs text-slate-500">
                          {app.emailNorm}{" "}
                          {app.emailVerified ? (
                            <span className="text-emerald-700 font-semibold">(Verified)</span>
                          ) : (
                            <span className="text-amber-700">(Unverified)</span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {app.phoneNorm}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
                          {app.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(app);
                            setActionMode(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        {canReview && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(app);
                                setActionMode("approve");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(app);
                                setActionMode("needs_info");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Need Info
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(app);
                                setActionMode("reject");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect / Action Modal */}
      {selected && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl max-h-[90dvh] flex flex-col overflow-hidden animate-modal-in">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 sm:px-6 py-4 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#1E5BFF]" />
                <h2 className="text-base sm:text-lg font-black text-[#0A1F66] truncate">
                  {actionMode === "approve"
                    ? "Approve Consultant Application"
                    : actionMode === "reject"
                    ? "Reject Application"
                    : actionMode === "needs_info"
                    ? "Request Additional Information"
                    : "Application Details"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => {
                  setSelected(null);
                  setActionMode(null);
                }}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1.5">
              <p>
                <strong>Applicant:</strong> {String(selected.steps?.step1?.fullName || "—")}
              </p>
              <p>
                <strong>Ref No:</strong> {selected.refNo || "Draft"}
              </p>
              <p>
                <strong>Source:</strong>{" "}
                {selected.applicationSource === "join_as_consultant"
                  ? "Join as Consultant Form (/join-as-consultant)"
                  : "Consultant Portal Wizard"}
              </p>
              <p>
                <strong>City:</strong> {String(selected.steps?.step1?.city || "—")}
              </p>
              <p>
                <strong>Email:</strong> {selected.emailNorm} ({selected.emailVerified ? "Verified" : "Pending"})
              </p>
              <p>
                <strong>Phone:</strong> {selected.phoneNorm}
              </p>
              {Boolean(selected.steps?.step1?.education) && (
                <p>
                  <strong>Highest Education:</strong> {String(selected.steps?.step1?.education)}
                  {selected.steps?.step1?.graduationYear
                    ? ` (Class of ${String(selected.steps.step1.graduationYear)})`
                    : ""}
                </p>
              )}
              {Boolean(selected.steps?.step1?.currentStatus) && (
                <p>
                  <strong>Current Status:</strong> {String(selected.steps?.step1?.currentStatus)}
                </p>
              )}
              {Boolean(selected.steps?.step2?.experienceBand) && (
                <p>
                  <strong>Work Experience:</strong> {String(selected.steps?.step2?.experienceBand)}
                </p>
              )}
              {Boolean(selected.steps?.step3?.commissionComfortable) && (
                <p>
                  <strong>Commission Comfortable:</strong>{" "}
                  <span className="uppercase">{String(selected.steps?.step3?.commissionComfortable)}</span>
                </p>
              )}
              {Boolean(selected.steps?.step3?.openToTravel) && (
                <p>
                  <strong>Open to Travel / Expand:</strong>{" "}
                  <span className="uppercase">{String(selected.steps?.step3?.openToTravel)}</span>
                </p>
              )}
              {Boolean(selected.steps?.step2?.motivation) && (
                <p>
                  <strong>Why i-VC (Motivation):</strong> {String(selected.steps?.step2?.motivation)}
                </p>
              )}
              <p>
                <strong>Primary Skill:</strong> {String(selected.steps?.step2?.primarySkill || "—")}
              </p>
              <p>
                <strong>Headline:</strong> {String(selected.steps?.step2?.headline || "—")}
              </p>
              <p>
                <strong>Areas:</strong>{" "}
                {Array.isArray(selected.steps?.step1?.operatingAreas)
                  ? (selected.steps.step1.operatingAreas as string[]).join(", ")
                  : "—"}
              </p>
            </div>

            {actionMode && (
              <form onSubmit={handleAction} className="space-y-4">
                {actionMode === "approve" ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishImmediately}
                      onChange={(e) => setPublishImmediately(e.target.checked)}
                    />
                    Publish profile to public /consultants directory immediately
                  </label>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reason / Feedback (min 5 chars) *
                    </label>
                    <textarea
                      required
                      minLength={5}
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActionMode(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-[#0A1F66] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? "Processing..." : "Confirm"}
                  </button>
                </div>
              </form>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
