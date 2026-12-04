"use client";

import React, { useState, useEffect, Suspense, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { consultantsApi } from "@/lib/consultants.api";
import { getCrmAttribution } from "@/lib/crm-attribution";
import { trackIvcEvent } from "@/lib/ivc-analytics";
import { soundEngine } from "@/lib/soundEngine";
import {
  MailCheck,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  FileCheck,
} from "lucide-react";

type Phase = "start" | "email_sent" | "wizard" | "submitted";

interface ConsultantRegisterWizardProps {
  embedded?: boolean;
  onSwitchToSignIn?: () => void;
}

function WizardInner({ embedded = false, onSwitchToSignIn }: ConsultantRegisterWizardProps) {
  const searchParams = useSearchParams();
  const verifyTokenParam = embedded ? null : searchParams.get("verifyToken");
  const resumeTokenParam = embedded ? null : searchParams.get("resumeToken");

  const [phase, setPhase] = useState<Phase>("start");
  const [resumeToken, setResumeToken] = useState<string>("");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(Boolean(verifyTokenParam || resumeTokenParam));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRefNo, setSubmittedRefNo] = useState<string>("");
  const formStarted = useRef(false);

  // Start / Step 0 fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Gurugram");
  const [honeypot, setHoneypot] = useState("");

  // Step 1 fields
  const [stateName, setStateName] = useState("Haryana");
  const [operatingAreasText, setOperatingAreasText] = useState("Sohna Road, Cyber City");
  const [secondaryCitiesText, setSecondaryCitiesText] = useState("");
  const [languagesText, setLanguagesText] = useState("English, Hindi");
  const [linkedinUrl, setLinkedinUrl] = useState("");

  // Step 2 fields
  const [headline, setHeadline] = useState("");
  const [primarySkill, setPrimarySkill] = useState("Managed Office Advisory");
  const [skillsText, setSkillsText] = useState("Coworking, Managed Office, Commercial Leasing");
  const [yearsExperience, setYearsExperience] = useState(3);
  const [workPreference, setWorkPreference] = useState<"full_time" | "part_time" | "flexible">("full_time");
  const [bio, setBio] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");

  // Step 3 fields
  const [availabilityNotes, setAvailabilityNotes] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const hydrateFromApplication = (appData: {
    refNo?: string | null;
    status?: string;
    currentStep?: number;
    steps?: {
      step1?: Record<string, unknown>;
      step2?: Record<string, unknown>;
      step3?: Record<string, unknown>;
    };
  }) => {
    const s1 = appData.steps?.step1 || {};
    const s2 = appData.steps?.step2 || {};
    const s3 = appData.steps?.step3 || {};

    if (typeof s1.fullName === "string") setFullName(s1.fullName);
    if (typeof s1.city === "string") setCity(s1.city);
    if (typeof s1.state === "string") setStateName(s1.state);
    if (Array.isArray(s1.operatingAreas) && s1.operatingAreas.length) {
      setOperatingAreasText(s1.operatingAreas.join(", "));
    }
    if (Array.isArray(s1.secondaryCities) && s1.secondaryCities.length) {
      setSecondaryCitiesText(s1.secondaryCities.join(", "));
    }
    if (Array.isArray(s1.languages) && s1.languages.length) {
      setLanguagesText(s1.languages.join(", "));
    }
    if (typeof s1.linkedinUrl === "string") setLinkedinUrl(s1.linkedinUrl);

    if (typeof s2.headline === "string") setHeadline(s2.headline);
    if (typeof s2.primarySkill === "string") setPrimarySkill(s2.primarySkill);
    if (Array.isArray(s2.skills) && s2.skills.length) setSkillsText(s2.skills.join(", "));
    if (typeof s2.yearsExperience === "number") setYearsExperience(s2.yearsExperience);
    if (
      s2.workPreference === "full_time" ||
      s2.workPreference === "part_time" ||
      s2.workPreference === "flexible"
    ) {
      setWorkPreference(s2.workPreference);
    }
    if (typeof s2.bio === "string") setBio(s2.bio);
    if (typeof s2.websiteUrl === "string") setWebsiteUrl(s2.websiteUrl);
    if (typeof s3.availabilityNotes === "string") setAvailabilityNotes(s3.availabilityNotes);

    if (appData.status === "submitted" && appData.refNo) {
      setSubmittedRefNo(appData.refNo);
      setPhase("submitted");
      return;
    }

    const cs = appData.currentStep;
    setStep(cs === 2 ? 2 : cs === 3 ? 3 : 1);
    setPhase("wizard");
  };

  useEffect(() => {
    if (verifyTokenParam) {
      consultantsApi
        .verifyEmail(verifyTokenParam)
        .then((res) => {
          trackIvcEvent("email_verified");
          setErrorMsg(null);
          setResumeToken(res.resumeToken);
          setStatusMsg("Email verified! Complete the 3 steps below to submit your application.");
          hydrateFromApplication(res.application);
        })
        .catch((err: unknown) => {
          const e = err as { response?: { data?: { message?: string } } };
          setErrorMsg(e?.response?.data?.message || "Email verification link is invalid or expired.");
        })
        .finally(() => setLoading(false));
    } else if (resumeTokenParam) {
      consultantsApi
        .getMyApplication(resumeTokenParam)
        .then((appDoc) => {
          setErrorMsg(null);
          setResumeToken(resumeTokenParam);
          hydrateFromApplication(appDoc);
        })
        .catch((err: unknown) => {
          const e = err as { response?: { data?: { message?: string } } };
          setErrorMsg(e?.response?.data?.message || "Resume link is invalid or expired.");
        })
        .finally(() => setLoading(false));
    }
  }, [verifyTokenParam, resumeTokenParam]);

  const parseCommaList = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const trackFormStart = () => {
    if (formStarted.current) return;
    formStarted.current = true;
    trackIvcEvent("form_start", { placement: "registration_form" });
  };

  const handleStartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const { channel, metadata } = getCrmAttribution();
      const utm = {
        source: searchParams.get("utm_source") || metadata?.utm_source || "",
        medium: searchParams.get("utm_medium") || metadata?.utm_medium || "",
        campaign: searchParams.get("utm_campaign") || metadata?.utm_campaign || "",
        content: searchParams.get("utm_content") || metadata?.utm_content || "",
        term: searchParams.get("utm_term") || metadata?.utm_term || "",
        landing_page: metadata?.landing_page || "",
      };
      const res = await consultantsApi.startApplication({
        fullName,
        email,
        phone,
        city,
        honeypot,
        utm,
        sourceForm: "consultant_application_start",
        channel,
      });
      if (!res.emailSent) {
        soundEngine.playError();
        setErrorMsg(res.message || "Your application is saved, but the verification email could not be delivered.");
        return;
      }
      soundEngine.playSuccess();
      trackIvcEvent("form_submit", { channel, placement: "registration_form" });
      setStatusMsg(
        res.message ||
          "Please check your email inbox and click the single-use verification link (valid 24 hours)."
      );
      setPhase("email_sent");
    } catch (err: unknown) {
      soundEngine.playError();
      const e2 = err as { response?: { data?: { message?: string } } };
      setErrorMsg(e2?.response?.data?.message || "Failed to start application.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveStep = async (nextStep: 1 | 2 | 3) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await consultantsApi.saveApplicationDraft(resumeToken, {
        currentStep: nextStep,
        steps: {
          step1: {
            fullName,
            city,
            state: stateName,
            operatingAreas: parseCommaList(operatingAreasText),
            secondaryCities: parseCommaList(secondaryCitiesText),
            languages: parseCommaList(languagesText),
            linkedinUrl,
          },
          step2: {
            headline: headline || `${primarySkill} Specialist — ${city}`,
            primarySkill,
            skills: parseCommaList(skillsText),
            yearsExperience: Number(yearsExperience) || 0,
            workPreference,
            bio,
            websiteUrl,
          },
          step3: {
            availabilityNotes,
          },
        },
      });
      soundEngine.playAdvance();
      setStep(nextStep);
    } catch (err: unknown) {
      soundEngine.playError();
      const e2 = err as { response?: { data?: { message?: string } } };
      setErrorMsg(e2?.response?.data?.message || "Failed to save progress.");
    } finally {
      setLoading(false);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentAccepted) {
      soundEngine.playError();
      setErrorMsg("Please accept the i-VC Terms and Privacy Policy before submitting.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      await consultantsApi.saveApplicationDraft(resumeToken, {
        currentStep: 3,
        steps: {
          step1: {
            fullName,
            city,
            state: stateName,
            operatingAreas: parseCommaList(operatingAreasText),
            secondaryCities: parseCommaList(secondaryCitiesText),
            languages: parseCommaList(languagesText),
            linkedinUrl,
          },
          step2: {
            headline: headline || `${primarySkill} Specialist — ${city}`,
            primarySkill,
            skills: parseCommaList(skillsText),
            yearsExperience: Number(yearsExperience) || 0,
            workPreference,
            bio,
            websiteUrl,
          },
          step3: {
            consentAccepted: true,
            availabilityNotes,
          },
        },
      });

      const submitted = await consultantsApi.submitApplication(resumeToken, true);
      soundEngine.playCelebration();
      trackIvcEvent("registration_completed");
      setSubmittedRefNo(submitted.refNo || "");
      setPhase("submitted");
    } catch (err: unknown) {
      soundEngine.playError();
      const e2 = err as { response?: { data?: { message?: string } } };
      setErrorMsg(e2?.response?.data?.message || "Could not submit application.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`consultant-application ${embedded ? "consultant-application--embedded" : "max-w-2xl mx-auto"}`}>
      <div
        className={
          embedded
            ? "consultant-application__content"
            : "rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm"
        }
      >
        <div
          className={`flex items-center justify-between gap-3 border-b border-slate-100 ${
            embedded ? "pb-2.5 mb-3" : "pb-5 mb-6"
          }`}
        >
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white text-[#0A1F66] border border-[#DCE5F5]">
              <ShieldCheck className="h-3 w-3 text-[#1E5BFF]" />
              i-VC Application Portal
            </span>
            <h1 className={embedded ? "auth-form__title mt-2 mb-0" : "text-2xl font-black text-[#0A1F66] mt-1"}>
              Apply to Join i-VANTAGE Consultants
            </h1>
          </div>
          {phase === "wizard" && (
            <span className="px-3 py-1 rounded-full bg-blue-50 text-[#1E5BFF] text-xs font-bold shrink-0">
              Step {step} of 3
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {statusMsg && phase !== "email_sent" && (
          <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}

        {loading && phase === "start" && (verifyTokenParam || resumeTokenParam) ? (
          <div className="py-12 text-center space-y-3">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E5BFF] mx-auto" />
            <p className="text-sm font-medium text-slate-600">Verifying your secure link...</p>
          </div>
        ) : phase === "start" ? (
          <form onSubmit={handleStartSubmit} onFocusCapture={trackFormStart} className={embedded ? "space-y-3" : "space-y-4"}>
            <p className={`text-slate-600 ${embedded ? "text-[13px] leading-[1.35]" : "text-sm"}`}>
              Enter your primary contact details to begin. We will send a single-use verification
              link (valid for 24 hours) directly to your email — no OTP required.
            </p>

            {/* Hidden anti-bot honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div
              className={`grid grid-cols-1 ${
                embedded ? "gap-3 sm:grid-cols-2" : "gap-4 sm:grid-cols-2"
              }`}
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm focus:border-[#1E5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number (Manual Review) *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit Indian mobile"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm focus:border-[#1E5BFF] focus:outline-none"
                />
              </div>
            </div>

            <div
              className={`grid grid-cols-1 ${
                embedded ? "gap-3 sm:grid-cols-2" : "gap-4 sm:grid-cols-2"
              }`}
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aarav@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm focus:border-[#1E5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary City *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Gurugram"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm focus:border-[#1E5BFF] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={
                embedded
                  ? "auth-button-submit mt-1"
                  : "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold py-3 px-5 transition cursor-pointer disabled:opacity-60"
              }
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Send Email Verification Link</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : phase === "email_sent" ? (
          <div className="py-8 text-center space-y-4">
            <div className="h-14 w-14 rounded-2xl bg-blue-50 text-[#1E5BFF] flex items-center justify-center mx-auto">
              <MailCheck className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-black text-[#0A1F66]">Check Your Email Inbox</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {statusMsg}
            </p>
            <button
              type="button"
              onClick={() => setPhase("start")}
              className="text-xs font-semibold text-[#1E5BFF] hover:underline cursor-pointer"
            >
              Need to use a different email or resend?
            </button>
          </div>
        ) : phase === "wizard" ? (
          <div>
            {/* Progress Stepper */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              {[
                { id: 1, label: "1. Personal & Areas" },
                { id: 2, label: "2. Expertise" },
                { id: 3, label: "3. Consent & Submit" },
              ].map((s) => (
                <div
                  key={s.id}
                  className={`rounded-xl px-3 py-2 text-center text-xs font-bold border ${
                    step === s.id
                      ? "bg-[#0A1F66] text-white border-[#0A1F66]"
                      : step > s.id
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-500 border-slate-200"
                  }`}
                >
                  {s.label}
                </div>
              ))}
            </div>

            {step === 1 && (
              <div className="space-y-4">
                <div className={`grid grid-cols-1 gap-4 ${embedded ? "" : "sm:grid-cols-2"}`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Primary City *
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div className={`grid grid-cols-1 gap-4 ${embedded ? "" : "sm:grid-cols-2"}`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Languages (comma separated)
                    </label>
                    <input
                      type="text"
                      value={languagesText}
                      onChange={(e) => setLanguagesText(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Operating Areas / Corridors * (comma separated)
                  </label>
                  <input
                    type="text"
                    value={operatingAreasText}
                    onChange={(e) => setOperatingAreasText(e.target.value)}
                    placeholder="Sohna Road, Cyber City, Golf Course Road"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Secondary Cities (optional, comma separated)
                  </label>
                  <input
                    type="text"
                    value={secondaryCitiesText}
                    onChange={(e) => setSecondaryCitiesText(e.target.value)}
                    placeholder="Delhi, Noida"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    LinkedIn URL (optional)
                  </label>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleSaveStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold px-5 py-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <span>Save &amp; Continue</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Professional Headline *
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Senior Commercial & Managed Workspace Advisor"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className={`grid grid-cols-1 gap-4 ${embedded ? "" : "sm:grid-cols-2"}`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Primary Skill *
                    </label>
                    <input
                      type="text"
                      value={primarySkill}
                      onChange={(e) => setPrimarySkill(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Years of Experience
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={yearsExperience}
                      onChange={(e) => setYearsExperience(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Skills &amp; Categories * (comma separated)
                  </label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className={`grid grid-cols-1 gap-4 ${embedded ? "" : "sm:grid-cols-2"}`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Work Preference
                    </label>
                    <select
                      value={workPreference}
                      onChange={(e) =>
                        setWorkPreference(
                          e.target.value as "full_time" | "part_time" | "flexible"
                        )
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm bg-white"
                    >
                      <option value="full_time">Full-Time Dedicated</option>
                      <option value="part_time">Part-Time Scheduled</option>
                      <option value="flexible">Flexible Hours</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Portfolio / Website URL (optional)
                    </label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Advisory Background Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Briefly describe your commercial real estate, client advisory, and local hub experience..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playBack();
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleSaveStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold px-5 py-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <span>Save &amp; Continue</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <form onSubmit={handleFinalSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Availability &amp; Onboarding Notes (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={availabilityNotes}
                    onChange={(e) => setAvailabilityNotes(e.target.value)}
                    placeholder="Share preferred onboarding call hours or priority micro-markets..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1E5BFF]"
                  />
                  <span className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    I agree to the{" "}
                    <Link
                      href="/consultants/terms"
                      target="_blank"
                      className="font-semibold text-[#1E5BFF] hover:underline"
                    >
                      i-VC Consultant Terms &amp; Code of Conduct
                    </Link>{" "}
                    and{" "}
                    <Link
                      href="/consultants/privacy"
                      target="_blank"
                      className="font-semibold text-[#1E5BFF] hover:underline"
                    >
                      i-VC Privacy &amp; DPDP Policy
                    </Link>{" "}
                    (Version v2.0-2026), and confirm all provided details are accurate for manual review.
                  </span>
                </label>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playBack();
                      setStep(2);
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-6 py-2.5 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck className="h-4 w-4" />}
                    <span>Submit i-VC Application</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <h2 className="text-2xl font-black text-[#0A1F66]">Application Submitted!</h2>
            {submittedRefNo && (
              <p className="inline-block rounded-full bg-blue-50 border border-blue-200 px-4 py-1 text-sm font-bold text-[#1E5BFF]">
                Reference: {submittedRefNo}
              </p>
            )}
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Our onboarding team will manually verify your mobile number and profile details. Upon
              approval, you will receive a password setup link to access the Consultant Console.
            </p>
            <div className="pt-2">
              <Link
                href="/consultants"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] text-white text-sm font-bold px-5 py-2.5 hover:bg-[#1E5BFF] transition"
              >
                Explore Consultant Network
              </Link>
            </div>
          </div>
        )}
        {embedded && onSwitchToSignIn && (
          <p className="auth-switch-footer mt-4 pt-3 border-t border-[#DCE5F5]/70">
            Already applied or have an account?
            <button
              type="button"
              onClick={onSwitchToSignIn}
              className="auth-switch-button"
            >
              Back to sign in
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export default function ConsultantRegisterWizard({
  embedded = false,
  onSwitchToSignIn,
}: ConsultantRegisterWizardProps) {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto p-8 text-center text-sm text-slate-500">
          Loading i-VC Application Portal...
        </div>
      }
    >
      <WizardInner embedded={embedded} onSwitchToSignIn={onSwitchToSignIn} />
    </Suspense>
  );
}
