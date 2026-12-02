"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Check,
  GraduationCap,
  Loader2,
  Lock,
  MapPin,
} from "lucide-react";
import { consultantsApi } from "@/lib/consultants.api";
import { getCrmAttribution } from "@/lib/crm-attribution";
import { trackIvcEvent } from "@/lib/ivc-analytics";

const EDUCATION_OPTIONS = [
  "Undergraduate",
  "Graduate",
  "Postgraduate",
  "Other",
] as const;

const STATUS_OPTIONS = [
  "Student",
  "Fresh Graduate",
  "Working Professional",
  "Freelancer",
  "Entrepreneur",
  "Other",
] as const;

const EXPERIENCE_OPTIONS = [
  "Fresher",
  "Less than 1 year",
  "1–3 years",
  "3–5 years",
  "More than 5 years",
] as const;

const CURRENT_YEAR = new Date().getFullYear();
const GRADUATION_YEAR_OPTIONS = Array.from({ length: 21 }, (_, idx) =>
  String(CURRENT_YEAR + 3 - idx)
);

interface ApplicationFormState {
  fullName: string;
  mobile: string;
  email: string;
  city: string;
  education: string;
  graduationYear: string;
  currentStatus: string;
  experience: string;
  commissionComfortable: "yes" | "no" | "";
  openToTravel: "yes" | "no" | "";
  motivation: string;
  consent: boolean;
  company_website: string;
}

type FieldKey = keyof ApplicationFormState;
type FieldErrors = Partial<Record<FieldKey, string>>;

const INITIAL_STATE: ApplicationFormState = {
  fullName: "",
  mobile: "",
  email: "",
  city: "",
  education: "",
  graduationYear: "",
  currentStatus: "",
  experience: "",
  commissionComfortable: "",
  openToTravel: "",
  motivation: "",
  consent: false,
  company_website: "",
};

const FIELD_ORDER: FieldKey[] = [
  "fullName",
  "mobile",
  "email",
  "city",
  "education",
  "graduationYear",
  "currentStatus",
  "experience",
  "commissionComfortable",
  "openToTravel",
  "motivation",
  "consent",
];

function validateForm(state: ApplicationFormState): {
  errors: FieldErrors;
  normalizedMobile: string;
  normalizedEmail: string;
} {
  const errors: FieldErrors = {};
  const name = state.fullName.trim();
  const normalizedMobile = state.mobile
    .replace(/\D/g, "")
    .replace(/^(91|0)(?=\d{10}$)/, "");
  const normalizedEmail = state.email.trim().toLowerCase();
  const city = state.city.trim();

  if (name.length < 2) {
    errors.fullName = "Please enter your full name";
  } else if (name.length > 100) {
    errors.fullName = "Name is too long";
  } else if (!/^[\p{L}\s.'-]+$/u.test(name)) {
    errors.fullName = "Name can only contain letters and spaces";
  }

  if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
    errors.mobile = "Enter a valid 10-digit Indian mobile number";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 200) {
    errors.email = "Enter a valid email address";
  }

  if (city.length < 2) {
    errors.city = "Please enter your current city";
  } else if (city.length > 80) {
    errors.city = "City name is too long";
  }

  if (!EDUCATION_OPTIONS.includes(state.education as (typeof EDUCATION_OPTIONS)[number])) {
    errors.education = "Select your highest education";
  }

  if (!/^(19|20)\d{2}$/.test(state.graduationYear)) {
    errors.graduationYear = "Select your graduation year";
  }

  if (!STATUS_OPTIONS.includes(state.currentStatus as (typeof STATUS_OPTIONS)[number])) {
    errors.currentStatus = "Select your current status";
  }

  if (!EXPERIENCE_OPTIONS.includes(state.experience as (typeof EXPERIENCE_OPTIONS)[number])) {
    errors.experience = "Select your work experience";
  }

  if (state.commissionComfortable !== "yes" && state.commissionComfortable !== "no") {
    errors.commissionComfortable = "Please choose Yes or No";
  }

  if (state.openToTravel !== "yes" && state.openToTravel !== "no") {
    errors.openToTravel = "Please choose Yes or No";
  }

  if (state.motivation.trim().length > 600) {
    errors.motivation = "Please keep this under 600 characters";
  }

  if (!state.consent) {
    errors.consent = "Please accept to continue";
  }

  return { errors, normalizedMobile, normalizedEmail };
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-center gap-1.5 text-xs font-medium text-red-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export default function JoinApplicationSection() {
  const uid = useId();
  const [form, setForm] = useState<ApplicationFormState>(INITIAL_STATE);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [confirmation, setConfirmation] = useState<{
    reference: string;
    duplicate: boolean;
    firstName: string;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const formStartTrackedRef = useRef(false);
  const inFlightRef = useRef(false);

  const fieldId = (name: string) => `${uid}-${name}`;

  function updateField<K extends FieldKey>(key: K, value: ApplicationFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    if (serverError) setServerError("");
  }

  function focusFirstError(nextErrors: FieldErrors) {
    const first = FIELD_ORDER.find((k) => Boolean(nextErrors[k]));
    if (!first) return;
    const targetId =
      first === "commissionComfortable" || first === "openToTravel"
        ? fieldId(`${first}-yes`)
        : fieldId(first);
    const el = document.getElementById(targetId);
    el?.focus();
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleFormFocusCapture() {
    if (!formStartTrackedRef.current) {
      formStartTrackedRef.current = true;
      trackIvcEvent("form_start", { placement: "short_form" });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;

    const { errors: validationErrors, normalizedMobile, normalizedEmail } = validateForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      focusFirstError(validationErrors);
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setServerError("");

    trackIvcEvent("form_submit", { placement: "short_form" });

    try {
      const { channel, metadata } = getCrmAttribution();
      const utm: Record<string, string> = {};
      if (metadata?.utm_source) utm.source = metadata.utm_source;
      if (metadata?.utm_medium) utm.medium = metadata.utm_medium;
      if (metadata?.utm_campaign) utm.campaign = metadata.utm_campaign;
      if (metadata?.utm_content) utm.content = metadata.utm_content;
      if (metadata?.utm_term) utm.term = metadata.utm_term;
      if (metadata?.landing_page) utm.landing_page = metadata.landing_page;

      const res = await consultantsApi.startApplication({
        fullName: form.fullName.trim(),
        email: normalizedEmail,
        phone: normalizedMobile,
        city: form.city.trim(),
        honeypot: form.company_website,
        utm,
        ...(metadata ? { metadata } : {}),
        qualification: {
          education: form.education,
          graduationYear: form.graduationYear,
          currentStatus: form.currentStatus,
          experience: form.experience,
          commissionComfortable: form.commissionComfortable,
          openToTravel: form.openToTravel,
          motivation: form.motivation.trim(),
          consentAccepted: form.consent,
        },
        sourceForm: "join_as_consultant",
        channel,
      });

      const isDuplicate =
        res.status === "existing_resumed" || res.status === "ALREADY_REGISTERED";
      const reference = res.refNo || res.applicationId || "IVC-RECEIVED";
      const firstName = form.fullName.trim().split(/\s+/)[0] || "Applicant";

      setConfirmation({
        reference,
        duplicate: isDuplicate,
        firstName,
        message:
          res.message ||
          "The i-VANTAGE recruitment team will review your application and contact shortlisted candidates.",
      });

      requestAnimationFrame(() => {
        document.getElementById(fieldId("success"))?.focus();
      });
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const message =
        apiErr?.response?.data?.message ||
        apiErr?.message ||
        "Network error. Please check your connection and try again.";
      setServerError(message);
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  function handleCopyReference() {
    if (!confirmation) return;
    navigator.clipboard?.writeText(confirmation.reference).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  return (
    <section
      id="apply"
      aria-labelledby="apply-heading"
      className="scroll-mt-20 bg-[linear-gradient(180deg,#0E2A8C_0%,#0A1F66_100%)] py-20 lg:py-28"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.5fr] lg:gap-14 lg:px-8">
        <div className="text-white lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4A900]">
            Apply now
          </p>
          <h2
            id="apply-heading"
            className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl"
          >
            Ready to start your journey?
          </h2>
          <p className="mt-4 text-pretty text-lg leading-relaxed text-white/80">
            Tell us a little about yourself. Our team will contact you about the i-VANTAGE
            Consultant opportunity.
          </p>

          <ul className="mt-8 space-y-3.5">
            <li className="flex items-center gap-3 text-sm text-white/90">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[#F4A900]">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Takes about 2 minutes</span>
            </li>
            <li className="flex items-center gap-3 text-sm text-white/90">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[#F4A900]">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Freshers welcome &mdash; training provided</span>
            </li>
            <li className="flex items-center gap-3 text-sm text-white/90">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[#F4A900]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Starting in Delhi NCR</span>
            </li>
          </ul>

          <p className="mt-10 text-2xl font-bold text-[#F4A900]">
            Your first city is just the beginning.
          </p>

          <div className="mt-8 rounded-2xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur-sm">
            <p className="text-sm font-semibold text-white">
              Ready to create your i-VC Portal account right away?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/75">
              Sign up directly on the Consultant Portal to begin verification and onboarding.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/consultants/login?mode=signup"
                onClick={() => trackIvcEvent("apply_click", { placement: "short_form" })}
                className="inline-flex items-center gap-2 rounded-full bg-[#F4A900] px-5 py-2.5 text-sm font-bold text-[#0A1F66] shadow-md transition hover:bg-[#D99000]"
              >
                <span>Join as a Consultant</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/consultants/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                Consultant Login
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-[2rem] border border-[#DCE5F5] bg-[#F8FAFC] p-5 shadow-2xl shadow-black/25 sm:p-8 lg:p-10">
          {confirmation ? (
            <div
              id={fieldId("success")}
              tabIndex={-1}
              role="status"
              className="flex flex-col items-center py-6 text-center outline-none"
            >
              <span className="grid h-16 w-16 place-items-center rounded-full bg-[#F4A900]/20">
                <CheckCircle2 className="h-9 w-9 text-[#1E5BFF]" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-2xl font-extrabold text-[#0A1F66] sm:text-3xl">
                {confirmation.duplicate
                  ? `Welcome back, ${confirmation.firstName}!`
                  : `Thank you, ${confirmation.firstName}!`}
              </h3>
              <p className="mt-3 max-w-md text-pretty leading-relaxed text-slate-600">
                {confirmation.duplicate
                  ? "We already have your application on file, so there is no need to submit again."
                  : "Your application to become an i-VANTAGE Consultant has been received."}{" "}
                {confirmation.message}
              </p>

              <div className="mt-6 w-full max-w-sm rounded-2xl border border-dashed border-[#1E5BFF]/35 bg-[#F5F9FF] p-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                  Application reference
                </p>
                <div className="mt-2 flex items-center justify-center gap-3">
                  <span className="font-mono text-xl font-bold tracking-wider text-[#1E5BFF]">
                    {confirmation.reference}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReference}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-[#DCE5F5] bg-white text-[#0A1F66] transition hover:bg-slate-50"
                    aria-label="Copy reference number"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500" aria-live="polite">
                  {copied
                    ? "Copied to clipboard"
                    : "Please save this reference for future communication."}
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/consultants/login?mode=signup"
                  onClick={() => trackIvcEvent("apply_click", { placement: "registration_form" })}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1E5BFF] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#0E2A8C]"
                >
                  <span>Continue to Consultant Signup</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmation(null);
                    setForm(INITIAL_STATE);
                  }}
                  className="rounded-full border border-[#DCE5F5] bg-white px-5 py-3 text-sm font-semibold text-[#0A1F66] transition hover:bg-slate-50"
                >
                  Submit another application
                </button>
              </div>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={handleSubmit}
              onFocusCapture={handleFormFocusCapture}
              aria-describedby={serverError ? fieldId("server-error") : undefined}
              className="grid gap-5 sm:grid-cols-2"
            >
              {serverError ? (
                <div
                  id={fieldId("server-error")}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{serverError}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor={fieldId("fullName")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Full name <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id={fieldId("fullName")}
                  name="fullName"
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? fieldId("fullName-error") : undefined}
                  placeholder="e.g. Priya Sharma"
                  className="h-12 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-base text-[#0A1F66] placeholder:text-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                />
                <FieldError id={fieldId("fullName-error")} message={errors.fullName} />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("mobile")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Mobile number <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <div className="flex">
                  <span className="inline-flex h-12 items-center rounded-l-xl border border-r-0 border-[#DCE5F5] bg-[#F5F9FF] px-3.5 text-base font-medium text-[#0A1F66]">
                    +91
                  </span>
                  <input
                    id={fieldId("mobile")}
                    name="mobile"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={14}
                    value={form.mobile}
                    onChange={(e) => updateField("mobile", e.target.value)}
                    aria-invalid={Boolean(errors.mobile)}
                    aria-describedby={errors.mobile ? fieldId("mobile-error") : undefined}
                    placeholder="98765 43210"
                    className="h-12 w-full rounded-r-xl border border-[#DCE5F5] bg-white px-4 text-base text-[#0A1F66] placeholder:text-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                  />
                </div>
                <FieldError id={fieldId("mobile-error")} message={errors.mobile} />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("email")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Email address <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id={fieldId("email")}
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? fieldId("email-error") : undefined}
                  placeholder="you@example.com"
                  className="h-12 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-base text-[#0A1F66] placeholder:text-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                />
                <FieldError id={fieldId("email-error")} message={errors.email} />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("city")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Current city <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id={fieldId("city")}
                  name="city"
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  aria-invalid={Boolean(errors.city)}
                  aria-describedby={errors.city ? fieldId("city-error") : undefined}
                  placeholder="e.g. Gurugram"
                  className="h-12 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-base text-[#0A1F66] placeholder:text-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                />
                <FieldError id={fieldId("city-error")} message={errors.city} />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("education")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Highest education <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    id={fieldId("education")}
                    value={form.education}
                    onChange={(e) => updateField("education", e.target.value)}
                    aria-invalid={Boolean(errors.education)}
                    aria-describedby={errors.education ? fieldId("education-error") : undefined}
                    className="h-12 w-full appearance-none rounded-xl border border-[#DCE5F5] bg-white px-4 pr-10 text-base text-[#0A1F66] focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                  >
                    <option value="">Select an option</option>
                    {EDUCATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <FieldError id={fieldId("education-error")} message={errors.education} />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("graduationYear")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Graduation year <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    id={fieldId("graduationYear")}
                    value={form.graduationYear}
                    onChange={(e) => updateField("graduationYear", e.target.value)}
                    aria-invalid={Boolean(errors.graduationYear)}
                    aria-describedby={
                      errors.graduationYear ? fieldId("graduationYear-error") : undefined
                    }
                    className="h-12 w-full appearance-none rounded-xl border border-[#DCE5F5] bg-white px-4 pr-10 text-base text-[#0A1F66] focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                  >
                    <option value="">Select an option</option>
                    {GRADUATION_YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <FieldError
                  id={fieldId("graduationYear-error")}
                  message={errors.graduationYear}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={fieldId("currentStatus")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Current status <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    id={fieldId("currentStatus")}
                    value={form.currentStatus}
                    onChange={(e) => updateField("currentStatus", e.target.value)}
                    aria-invalid={Boolean(errors.currentStatus)}
                    aria-describedby={
                      errors.currentStatus ? fieldId("currentStatus-error") : undefined
                    }
                    className="h-12 w-full appearance-none rounded-xl border border-[#DCE5F5] bg-white px-4 pr-10 text-base text-[#0A1F66] focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                  >
                    <option value="">Select an option</option>
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <FieldError
                  id={fieldId("currentStatus-error")}
                  message={errors.currentStatus}
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor={fieldId("experience")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Work experience <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    id={fieldId("experience")}
                    value={form.experience}
                    onChange={(e) => updateField("experience", e.target.value)}
                    aria-invalid={Boolean(errors.experience)}
                    aria-describedby={errors.experience ? fieldId("experience-error") : undefined}
                    className="h-12 w-full appearance-none rounded-xl border border-[#DCE5F5] bg-white px-4 pr-10 text-base text-[#0A1F66] focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20 aria-[invalid=true]:border-red-500"
                  >
                    <option value="">Select an option</option>
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <FieldError id={fieldId("experience-error")} message={errors.experience} />
              </div>

              <fieldset className="flex flex-col gap-3 rounded-2xl border border-[#DCE5F5] bg-white p-4">
                <legend className="sr-only">
                  Are you comfortable with a commission-based opportunity?
                </legend>
                <p aria-hidden="true" className="text-sm font-semibold leading-snug text-[#0A1F66]">
                  Are you comfortable with a commission-based opportunity?{" "}
                  <span className="text-red-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["yes", "no"] as const).map((option) => {
                    const selected = form.commissionComfortable === option;
                    return (
                      <label
                        key={option}
                        htmlFor={fieldId(`commissionComfortable-${option}`)}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                          selected
                            ? "border-[#1E5BFF] bg-[#F5F9FF] text-[#0A1F66]"
                            : "border-[#DCE5F5] bg-white text-[#0A1F66] hover:bg-slate-50"
                        }`}
                      >
                        <input
                          id={fieldId(`commissionComfortable-${option}`)}
                          type="radio"
                          name="commissionComfortable"
                          value={option}
                          checked={selected}
                          onChange={() => updateField("commissionComfortable", option)}
                          className="h-4 w-4 accent-[#1E5BFF]"
                        />
                        <span>{option === "yes" ? "Yes" : "No"}</span>
                      </label>
                    );
                  })}
                </div>
                <FieldError
                  id={fieldId("commissionComfortable-error")}
                  message={errors.commissionComfortable}
                />
              </fieldset>

              <fieldset className="flex flex-col gap-3 rounded-2xl border border-[#DCE5F5] bg-white p-4">
                <legend className="sr-only">
                  Are you open to travelling or expanding into other cities in the future?
                </legend>
                <p aria-hidden="true" className="text-sm font-semibold leading-snug text-[#0A1F66]">
                  Are you open to travelling or expanding into other cities in the future?{" "}
                  <span className="text-red-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["yes", "no"] as const).map((option) => {
                    const selected = form.openToTravel === option;
                    return (
                      <label
                        key={option}
                        htmlFor={fieldId(`openToTravel-${option}`)}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                          selected
                            ? "border-[#1E5BFF] bg-[#F5F9FF] text-[#0A1F66]"
                            : "border-[#DCE5F5] bg-white text-[#0A1F66] hover:bg-slate-50"
                        }`}
                      >
                        <input
                          id={fieldId(`openToTravel-${option}`)}
                          type="radio"
                          name="openToTravel"
                          value={option}
                          checked={selected}
                          onChange={() => updateField("openToTravel", option)}
                          className="h-4 w-4 accent-[#1E5BFF]"
                        />
                        <span>{option === "yes" ? "Yes" : "No"}</span>
                      </label>
                    );
                  })}
                </div>
                <FieldError
                  id={fieldId("openToTravel-error")}
                  message={errors.openToTravel}
                />
              </fieldset>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <label
                  htmlFor={fieldId("motivation")}
                  className="text-sm font-semibold text-[#0A1F66]"
                >
                  Why are you interested in becoming an i-VC?{" "}
                  <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <textarea
                  id={fieldId("motivation")}
                  name="motivation"
                  rows={3}
                  maxLength={600}
                  value={form.motivation}
                  onChange={(e) => updateField("motivation", e.target.value)}
                  aria-invalid={Boolean(errors.motivation)}
                  aria-describedby={errors.motivation ? fieldId("motivation-error") : undefined}
                  placeholder="A line or two about what excites you."
                  className="min-h-24 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 py-3 text-base text-[#0A1F66] placeholder:text-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20"
                />
                <FieldError id={fieldId("motivation-error")} message={errors.motivation} />
              </div>

              <div className="sr-only" aria-hidden="true">
                <label htmlFor={fieldId("company_website")}>Company website</label>
                <input
                  id={fieldId("company_website")}
                  tabIndex={-1}
                  autoComplete="off"
                  name="company_website"
                  value={form.company_website}
                  onChange={(e) => updateField("company_website", e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={fieldId("consent")}
                  className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-600"
                >
                  <input
                    id={fieldId("consent")}
                    type="checkbox"
                    checked={form.consent}
                    onChange={(e) => updateField("consent", e.target.checked)}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? fieldId("consent-error") : undefined}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-[#DCE5F5] accent-[#1E5BFF]"
                  />
                  <span>
                    I agree to be contacted by i-VANTAGE regarding this opportunity and accept the{" "}
                    <Link
                      href="/consultants/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#1E5BFF] underline underline-offset-2"
                    >
                      Privacy Policy
                    </Link>{" "}
                    and{" "}
                    <Link
                      href="/consultants/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#1E5BFF] underline underline-offset-2"
                    >
                      Terms
                    </Link>
                    . <span className="text-red-600">*</span>
                  </span>
                </label>
                <div className="mt-1.5">
                  <FieldError id={fieldId("consent-error")} message={errors.consent} />
                </div>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={submitting}
                  aria-busy={submitting}
                  className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#F4A900] text-base font-bold uppercase tracking-wide text-[#0A1F66] shadow-[0_10px_30px_-10px_rgba(244,169,0,0.65)] transition hover:bg-[#D99000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A900]/40 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      <span>Submitting application...</span>
                    </>
                  ) : (
                    <span>Submit my application</span>
                  )}
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Your details are sent securely and used only for this opportunity.</span>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
