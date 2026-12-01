"use client";

import { FormEvent, useEffect, useState } from "react";
import { Handshake, Loader2, Send } from "lucide-react";
import {
  PartnerSuggestion,
  PartnerSuggestionStatus,
  PartnerType,
  partnerPipelineApi,
} from "@/lib/partner-pipeline.api";

const STATUS_STYLES: Record<PartnerSuggestionStatus, string> = {
  submitted: "bg-blue-50 text-blue-700",
  under_review: "bg-indigo-50 text-indigo-700",
  contacted: "bg-amber-50 text-amber-700",
  meeting_scheduled: "bg-violet-50 text-violet-700",
  documents_pending: "bg-orange-50 text-orange-700",
  onboarding_in_progress: "bg-cyan-50 text-cyan-700",
  onboarded: "bg-emerald-50 text-emerald-700",
  rejected: "bg-slate-100 text-slate-600",
  on_hold: "bg-slate-100 text-slate-600",
};

const PARTNER_TYPES: Array<{ value: PartnerType; label: string }> = [
  { value: "coworking_operator", label: "Coworking operator" },
  { value: "managed_office_operator", label: "Managed office operator" },
  { value: "commercial_landlord", label: "Commercial landlord" },
  { value: "other", label: "Other workspace partner" },
];

export default function ConsultantPartnersPage() {
  const [suggestions, setSuggestions] = useState<PartnerSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [state, setState] = useState("");
  const [servicesText, setServicesText] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [partnerType, setPartnerType] = useState<PartnerType>("coworking_operator");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    let active = true;
    partnerPipelineApi
      .listMine()
      .then((items) => {
        if (active) setSuggestions(items);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load your partner suggestions."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!email.trim() && !phone.trim()) {
      setError("Add at least one partner contact method: email or mobile.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await partnerPipelineApi.createMine({
        companyName,
        contactName,
        email,
        phone,
        address,
        city,
        area,
        state,
        partnerType,
        services: servicesText.split(",").map((value) => value.trim()).filter(Boolean),
        website,
        description,
        notes,
      });
      setSuggestions((current) => [created, ...current]);
      setCompanyName("");
      setContactName("");
      setEmail("");
      setPhone("");
      setAddress("");
      setCity("");
      setArea("");
      setState("");
      setServicesText("");
      setWebsite("");
      setDescription("");
      setNotes("");
      setSuccess("Partner suggestion submitted to the i-VANTAGE onboarding team.");
    } catch (cause: unknown) {
      const responseMessage = (
        cause as { response?: { data?: { message?: string } } }
      ).response?.data?.message;
      setError(responseMessage || "Could not submit the partner suggestion.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1E5BFF]">Network growth</p>
        <h1 className="mt-1 text-2xl font-black text-[#0A1F66]">Partner Pipeline</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Refer workspace operators and commercial landlords. Your referrals are private to you
          and the authorized onboarding team.
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0A1F66]">
            <Handshake className="h-5 w-5 text-[#1E5BFF]" /> Submit a partner referral
          </h2>
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-700">
              Company / workspace name *
              <input required minLength={2} maxLength={150} value={companyName} onChange={(event) => setCompanyName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Contact person *
              <input required minLength={2} maxLength={120} value={contactName} onChange={(event) => setContactName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Contact email
              <input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Contact mobile
              <input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Street address *
              <input required minLength={5} maxLength={300} value={address} onChange={(event) => setAddress(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              City *
              <input required minLength={2} maxLength={80} value={city} onChange={(event) => setCity(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Area / micro-market *
              <input required minLength={2} maxLength={100} value={area} onChange={(event) => setArea(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              State
              <input maxLength={80} value={state} onChange={(event) => setState(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Partner type *
            <select value={partnerType} onChange={(event) => setPartnerType(event.target.value as PartnerType)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              {PARTNER_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Website
            <input type="url" maxLength={300} value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://example.com" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Services / workspace types (comma separated)
            <input maxLength={1000} value={servicesText} onChange={(event) => setServicesText(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Partner description
            <textarea maxLength={2000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Context for onboarding team
            <textarea maxLength={1000} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F66] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Submit referral
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#0A1F66]">My referrals</h2>
            <span className="text-xs text-slate-500">{suggestions.length} total</span>
          </div>
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-[#1E5BFF]" /></div>
          ) : suggestions.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No partner referrals yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {suggestions.map((suggestion) => (
                <li key={suggestion._id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                  <div>
                    <p className="font-bold text-slate-900">{suggestion.companyName}</p>
                    <p className="mt-1 text-xs text-slate-500">{suggestion.contactName} · {suggestion.area}, {suggestion.city}</p>
                    {suggestion.propertyId && <p className="mt-1 text-xs font-semibold text-emerald-700">Property created</p>}
                    {suggestion.statusReason && <p className="mt-2 text-xs text-slate-600">{suggestion.statusReason}</p>}
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${STATUS_STYLES[suggestion.status]}`}>
                    {suggestion.status.replace("_", " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
