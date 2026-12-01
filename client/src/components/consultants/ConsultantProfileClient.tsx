"use client";

import React, { useState } from "react";
import { consultantsApi, ConsultantPublicItem } from "@/lib/consultants.api";
import { getCrmAttribution } from "@/lib/crm-attribution";
import {
  Phone,
  Mail,
  Send,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

interface Props {
  consultant: ConsultantPublicItem;
}

export default function ConsultantProfileClient({ consultant }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasApprovedOfficialContact =
    consultant.contactPublicApproved &&
    Boolean(consultant.officialPhone || consultant.officialEmail);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const { channel, metadata } = getCrmAttribution();
      await consultantsApi.submitProfileEnquiry({
        name,
        phone,
        email: email || undefined,
        message: message || `Workspace advisory enquiry via ${consultant.fullName}'s profile.`,
        spaceLocation: consultant.city,
        city: consultant.city,
        sourceForm: "consultant_profile_enquiry_form",
        channel,
        ...(metadata ? { metadata } : {}),
      });
      setSubmitted(true);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setErrorMsg(
        apiErr?.response?.data?.message ||
          apiErr?.message ||
          "Could not submit request. Please check your details."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Official Contact Block (Rendered ONLY when contactPublicApproved === true) */}
      {hasApprovedOfficialContact && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-[#0A1F66]">Verified Official Contact</h3>
          </div>

          <div className="space-y-2 text-xs font-medium">
            {consultant.officialPhone && (
              <a
                href={`tel:+91${consultant.officialPhone.replace(/\D/g, "").slice(-10)}`}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:border-[#1E5BFF] hover:text-[#1E5BFF] transition"
              >
                <Phone className="h-4 w-4 text-[#1E5BFF]" />
                <span>+91 {consultant.officialPhone}</span>
              </a>
            )}
            {consultant.officialEmail && (
              <a
                href={`mailto:${consultant.officialEmail}`}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 hover:border-[#1E5BFF] hover:text-[#1E5BFF] transition"
              >
                <Mail className="h-4 w-4 text-[#1E5BFF]" />
                <span className="truncate">{consultant.officialEmail}</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* General enquiry routes to the SuperAdmin pool; profile IDs are not assignment authority. */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <h3 className="text-base font-black text-[#0A1F66]">Request Workspace Assistance</h3>
        <p className="text-xs text-slate-500 mt-1">
          Share your office requirements with the i-VANTAGE advisory team.
        </p>

        {submitted ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-1.5">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-emerald-900">Assistance Request Received</p>
            <p className="text-xs text-emerald-800">
              Your enquiry has been logged and assigned for prompt callback.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {errorMsg && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
                {errorMsg}
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E5BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E5BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Work Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E5BFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Team Size &amp; Requirement Notes
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. 15-seat private cabin near Sohna Road..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E5BFF] focus:outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold py-2.5 px-4 transition disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{submitting ? "Submitting..." : "Request Assistance"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
