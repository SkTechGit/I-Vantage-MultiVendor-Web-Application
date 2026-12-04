"use client";

import React, { useEffect, useState, useCallback } from "react";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import { Phone, Mail, ShieldCheck, Loader2, History } from "lucide-react";

export default function AdminConsultantContactsPage() {
  const [profiles, setProfiles] = useState<ConsultantProfilePrivate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ConsultantProfilePrivate | null>(null);
  const [officialPhone, setOfficialPhone] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [contactPublicApproved, setContactPublicApproved] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadProfiles = useCallback(async () => {
    try {
      const list = await consultantsApi.adminListProfiles({});
      setProfiles(list || []);
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    consultantsApi
      .adminListProfiles({})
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
  }, []);

  const openEditor = (p: ConsultantProfilePrivate) => {
    setEditing(p);
    setOfficialPhone(p.officialPhone || "");
    setOfficialEmail(p.officialEmail || "");
    setContactPublicApproved(Boolean(p.contactPublicApproved));
    setReason("");
    setMessage(null);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setMessage(null);
    try {
      await consultantsApi.adminUpdateOfficialContact(editing._id, {
        officialPhone: officialPhone.trim() || null,
        officialEmail: officialEmail.trim() || null,
        contactPublicApproved,
        reason,
      });
      setMessage({
        ok: true,
        text: `Updated official contact registry for ${editing.fullName}.`,
      });
      setEditing(null);
      await loadProfiles();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } }; message?: string };
      setMessage({
        ok: false,
        text:
          e2?.response?.data?.message ||
          "Could not update contact. Check uniqueness across active consultants.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[#0A1F66]">Official Contact Registry</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Assign unique company-owned phones and emails to active consultants, toggle public
          display approval, and audit full change history.
        </p>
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

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#1E5BFF]" />
            <span>Loading official contact registry...</span>
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No consultants found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Consultant</th>
                  <th className="px-4 py-3 font-bold">Official Phone</th>
                  <th className="px-4 py-3 font-bold">Official Email</th>
                  <th className="px-4 py-3 font-bold">Public Display</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{p.fullName}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.city} · {p.status}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-800">
                      {p.officialPhone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-[#1E5BFF]" />
                          {p.officialPhone}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800">
                      {p.officialEmail ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-[#1E5BFF]" />
                          {p.officialEmail}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          p.contactPublicApproved
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.contactPublicApproved ? "Approved" : "Company Default"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditor(p)}
                        className="px-3 py-1.5 rounded-lg bg-[#0A1F66] text-white text-xs font-bold hover:bg-[#1E5BFF] cursor-pointer"
                      >
                        Assign / Update Contact
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Contact Assignment + History Modal */}
      {editing && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl max-h-[90dvh] flex flex-col overflow-hidden animate-modal-in">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 sm:px-6 py-4 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#1E5BFF]" />
                <h2 className="text-base sm:text-lg font-black text-[#0A1F66] truncate">
                  Official Contact — {editing.fullName}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditing(null)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">

            <form onSubmit={handleSaveContact} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Phone (10 digits, unique across active consultants)
                </label>
                <input
                  type="text"
                  value={officialPhone}
                  onChange={(e) => setOfficialPhone(e.target.value)}
                  placeholder="9811001122"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Email (unique across active consultants)
                </label>
                <input
                  type="email"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  placeholder="advisor@i-vantage.in"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactPublicApproved}
                  onChange={(e) => setContactPublicApproved(e.target.checked)}
                />
                Approve official phone/email for public directory &amp; listing display
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Audit Reason *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Assigned dedicated i-VC helpline number"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#0A1F66] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Official Contact"}
                </button>
              </div>
            </form>

            {Array.isArray(editing.contactHistory) && editing.contactHistory.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#1E5BFF]" />
                  Contact Assignment History
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px] text-slate-600">
                  {editing.contactHistory.map((h, i) => (
                    <div key={i} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-semibold">
                        {h.phone || "—"} / {h.email || "—"}
                      </span>{" "}
                      — {h.reason || "Updated"} ({new Date(h.from).toLocaleDateString("en-IN")})
                    </div>
                  ))}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
