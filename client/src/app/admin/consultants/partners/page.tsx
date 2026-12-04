"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import {
  PartnerSuggestion,
  PartnerSuggestionStatus,
  partnerPipelineApi,
} from "@/lib/partner-pipeline.api";

const PIPELINE_STATUSES: Array<Exclude<PartnerSuggestionStatus, "submitted">> = [
  "under_review",
  "contacted",
  "meeting_scheduled",
  "documents_pending",
  "onboarding_in_progress",
  "onboarded",
  "rejected",
  "on_hold",
];

function getErrorMessage(error: unknown) {
  const responseMessage = (
    error as { response?: { data?: { message?: string } } }
  ).response?.data?.message;
  return responseMessage || (error instanceof Error ? error.message : "Request failed.");
}

export default function AdminPartnerPipelinePage() {
  const [suggestions, setSuggestions] = useState<PartnerSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PartnerSuggestion | null>(null);
  const [status, setStatus] = useState<Exclude<PartnerSuggestionStatus, "submitted">>("contacted");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [uploadingId, setUploadingId] = useState("");
  const [documentError, setDocumentError] = useState("");

  const loadSuggestions = async (query = search) => {
    setLoadError("");
    try {
      const result = await partnerPipelineApi.listAdmin({ search: query || undefined });
      setSuggestions(result.data);
    } catch (error: unknown) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    partnerPipelineApi
      .listAdmin()
      .then((result) => {
        if (active) setSuggestions(result.data);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void loadSuggestions(search);
  };

  const handleStatusUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setActionError("");
    try {
      const updated = await partnerPipelineApi.updateAdminStatus(selected._id, {
        status,
        reason,
      });
      setSuggestions((current) =>
        current.map((item) => item._id === updated._id ? updated : item)
      );
      setSelected(null);
      setReason("");
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDocumentUpload = async (item: PartnerSuggestion, file?: File) => {
    if (!file) return;
    setUploadingId(item._id);
    setDocumentError("");
    try {
      const document = await partnerPipelineApi.uploadAdminDocument(item._id, file);
      setSuggestions((current) => current.map((entry) => entry._id === item._id
        ? { ...entry, documents: [...(entry.documents || []), document] }
        : entry));
    } catch (error: unknown) {
      setDocumentError(getErrorMessage(error));
    } finally {
      setUploadingId("");
    }
  };

  const openPartnerDocument = async (item: PartnerSuggestion, documentId: string) => {
    setDocumentError("");
    try {
      const { url } = await partnerPipelineApi.getAdminDocumentUrl(item._id, documentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error: unknown) {
      setDocumentError(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1E5BFF]">i-VC network</p>
        <h1 className="mt-1 text-2xl font-black text-[#0A1F66]">Partner Pipeline</h1>
        <p className="mt-1 text-sm text-slate-500">Review consultant referrals and record onboarding progress.</p>
      </header>

      <form onSubmit={handleSearch} className="flex max-w-lg gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company, contact, city" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </div>
        <button type="submit" className="rounded-lg bg-[#0A1F66] px-4 py-2 text-sm font-bold text-white">Search</button>
      </form>

      {loadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
      {documentError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{documentError}</p>}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-[#1E5BFF]" /></div>
        ) : suggestions.length === 0 ? (
          <p className="p-12 text-center text-sm text-slate-500">No partner suggestions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Partner</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Referred by</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Documents</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suggestions.map((item) => (
                  <tr key={item._id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{item.companyName}</p>
                      <p className="text-xs text-slate-500">{item.partnerType.replaceAll("_", " ")} · {item.city}</p>
                      <p className="mt-1 max-w-xs truncate text-xs text-slate-500" title={item.address}>{item.address}</p>
                      {item.partnerLeadId && <p className="text-xs text-slate-400">Lead: {item.partnerLeadId}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{item.contactName}</p><p>{item.email || item.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {typeof item.referredBy === "object" ? item.referredBy?.name : "Consultant"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase text-blue-700">{item.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-52 flex-col gap-1">
                        {(item.documents || []).map((document) => (
                          <button key={document._id} type="button" onClick={() => void openPartnerDocument(item, document._id)} className="truncate text-left text-xs font-semibold text-blue-700 underline" title={document.fileName}>
                            {document.fileName}
                          </button>
                        ))}
                        <label className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-[#0A1F66]">
                          {uploadingId === item._id ? "Uploading…" : "Upload private document"}
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                            disabled={uploadingId === item._id}
                            className="sr-only"
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              void handleDocumentUpload(item, file);
                            }}
                          />
                        </label>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
      {item.status === "onboarded" || item.status === "rejected" ? (
                        <span className="text-xs text-slate-400">Closed</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(item);
                            setStatus(item.status === "submitted" ? "under_review" : "contacted");
                            setActionError("");
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#0A1F66] hover:bg-slate-50"
                        >
                          Update status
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

      {selected && (
        <div className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleStatusUpdate} className="my-auto w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white shadow-xl animate-modal-in">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <h2 className="text-base sm:text-lg font-black text-[#0A1F66] truncate">Update {selected.companyName}</h2>
              <button type="button" aria-label="Close modal" onClick={() => setSelected(null)} className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 text-sm cursor-pointer">✕</button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
            {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
            <label className="block text-xs font-semibold text-slate-700">
              Pipeline status
              <select value={status} onChange={(event) => setStatus(event.target.value as Exclude<PartnerSuggestionStatus, "submitted">)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
                {PIPELINE_STATUSES.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Update note (required)
              <textarea required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#0A1F66] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{saving ? "Saving..." : "Save status"}</button>
            </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
