"use client";

import React, { useEffect, useState } from "react";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import { Loader2, Save, Send, Upload, CheckCircle2, AlertCircle } from "lucide-react";

export default function ConsultantProfileEditorPage() {
  const [profile, setProfile] = useState<ConsultantProfilePrivate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [primarySkill, setPrimarySkill] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [areasText, setAreasText] = useState("");
  const [languagesText, setLanguagesText] = useState("");
  const [yearsExperience, setYearsExperience] = useState(0);
  const [workPreference, setWorkPreference] = useState<"full_time" | "part_time" | "flexible">("full_time");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");

  const applyProfileState = (p: ConsultantProfilePrivate) => {
    setProfile(p);
    setFullName(p.fullName || "");
    setHeadline(p.headline || "");
    setBio(p.bio || "");
    setCity(p.city || "");
    setStateName(p.state || "");
    setPrimarySkill(p.primarySkill || "");
    setSkillsText((p.skills || []).join(", "));
    setAreasText((p.operatingAreas || []).join(", "));
    setLanguagesText((p.languages || []).join(", "));
    setYearsExperience(p.yearsExperience || 0);
    setWorkPreference(p.workPreference || "full_time");
    setLinkedinUrl(p.linkedinUrl || "");
    setWebsiteUrl(p.websiteUrl || "");
  };

  const load = async () => {
    try {
      const p = await consultantsApi.getMyProfile();
      applyProfileState(p);
    } catch {
      setFeedback({ type: "err", text: "Unable to load profile." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    consultantsApi
      .getMyProfile()
      .then((p) => {
        if (active) applyProfileState(p);
      })
      .catch(() => {
        if (active) setFeedback({ type: "err", text: "Unable to load profile." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const parseList = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await consultantsApi.updateMyProfile({
        fullName,
        headline,
        bio,
        city,
        state: stateName,
        primarySkill,
        skills: parseList(skillsText),
        operatingAreas: parseList(areasText),
        languages: parseList(languagesText),
        yearsExperience: Number(yearsExperience) || 0,
        workPreference,
        linkedinUrl,
        websiteUrl,
        version: profile?.version,
      });
      setFeedback({ type: "ok", text: res.message || "Profile saved." });
      await load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({ type: "err", text: e2?.response?.data?.message || "Save failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitReview = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await consultantsApi.submitMyProfileForReview();
      setFeedback({ type: "ok", text: "Profile submitted for Admin review." });
      await load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({ type: "err", text: e2?.response?.data?.message || "Submission failed." });
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      await consultantsApi.uploadMyPhoto(file);
      setFeedback({ type: "ok", text: "Profile photo updated." });
      await load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({ type: "err", text: e2?.response?.data?.message || "Photo upload failed." });
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E5BFF]" />
        <span>Loading profile editor...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0A1F66]">My Consultant Profile</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Status: <strong>{profile?.status}</strong> ·{" "}
            {profile?.status === "PUBLISHED"
              ? "Edits to a published profile are queued as a revision for admin review so your live page stays online."
              : "Complete your details and submit for admin publication."}
          </p>
        </div>

        {profile?.status === "DRAFT" || profile?.status === "REJECTED" ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmitReview}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 cursor-pointer disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>Submit for Publication</span>
          </button>
        ) : null}
      </div>

      {profile?.revision?.pending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 font-medium">
          A profile revision is currently pending administrator review.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Photo Upload */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-[#0A1F66]">Profile Headshot</p>
          <p className="text-xs text-slate-500">
            Professional headshot displayed on your public /consultants profile.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 px-4 py-2 text-xs font-bold text-[#0A1F66] cursor-pointer">
          {uploadingPhoto ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          <span>{uploadingPhoto ? "Uploading..." : "Upload Photo"}</span>
          <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
        </label>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Skill</label>
            <input
              type="text"
              required
              value={primarySkill}
              onChange={(e) => setPrimarySkill(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
          <input
            type="text"
            required
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Bio (min 20 chars)</label>
          <textarea
            rows={4}
            required
            minLength={20}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Years Experience
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={yearsExperience}
              onChange={(e) => setYearsExperience(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Operating Areas (comma separated)
            </label>
            <input
              type="text"
              value={areasText}
              onChange={(e) => setAreasText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Skills (comma separated)
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Languages (comma separated)
            </label>
            <input
              type="text"
              value={languagesText}
              onChange={(e) => setLanguagesText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Work Preference
            </label>
            <select
              value={workPreference}
              onChange={(e) =>
                setWorkPreference(e.target.value as "full_time" | "part_time" | "flexible")
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white"
            >
              <option value="full_time">Full-Time</option>
              <option value="part_time">Part-Time</option>
              <option value="flexible">Flexible</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">LinkedIn URL</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Website URL</label>
          <input
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold px-5 py-2.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>
              {profile?.status === "PUBLISHED" ? "Queue Revision for Review" : "Save Draft Profile"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
