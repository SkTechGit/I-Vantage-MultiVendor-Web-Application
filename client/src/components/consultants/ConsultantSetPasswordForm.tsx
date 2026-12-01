"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { consultantsApi } from "@/lib/consultants.api";
import { Lock, CheckCircle2, Loader2 } from "lucide-react";

function SetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!token) {
      setErrorMsg("Password setup token is missing. Use the link from your approval email.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await consultantsApi.setPassword({ token, password });
      setDone(true);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setErrorMsg(apiErr?.response?.data?.message || "Invalid or expired password setup link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
      {done ? (
        <div className="text-center space-y-4">
          <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
          <h1 className="text-xl font-black text-[#0A1F66]">Account Activated</h1>
          <p className="text-sm text-slate-600">
            Your consultant password has been set successfully.
          </p>
          <Link
            href="/consultants/login"
            className="inline-flex items-center justify-center rounded-xl bg-[#0A1F66] text-white text-sm font-bold px-5 py-2.5 hover:bg-[#1E5BFF] transition"
          >
            Proceed to Consultant Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <h1 className="text-2xl font-black text-[#0A1F66]">Activate i-VC Account</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Choose a strong password (8+ chars, uppercase, lowercase, number, and symbol).
          </p>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Password *
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm Password *
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-sm font-bold py-3 px-4 transition cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Activate Account</span>
          </button>
        </form>
      )}
    </div>
  );
}

export default function ConsultantSetPasswordForm() {
  return (
    <Suspense fallback={<div className="max-w-md mx-auto p-8 text-center text-sm">Loading...</div>}>
      <SetPasswordInner />
    </Suspense>
  );
}
