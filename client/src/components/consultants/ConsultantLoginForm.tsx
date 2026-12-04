"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { consultantsApi } from "@/lib/consultants.api";
import { getLogoutReasonMessage } from "@/lib/portal-config";
import { soundEngine } from "@/lib/soundEngine";
import { useCredentialAutofillGuard } from "@/components/auth/useCredentialAutofillGuard";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from "lucide-react";

interface ConsultantLoginFormProps {
  embedded?: boolean;
  onSwitchToSignUp?: () => void;
}

function LoginFormInner({ embedded = false, onSwitchToSignUp }: ConsultantLoginFormProps) {
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const fromPath = searchParams.get("from");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const autofillGuard = useCredentialAutofillGuard("consultant", setEmail, setPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    embedded ? null : getLogoutReasonMessage(reason)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      soundEngine.playError();
      setErrorMsg("Please enter both email and password.");
      return;
    }

    soundEngine.playClick();
    setLoading(true);
    try {
      const res = await consultantsApi.loginConsultant({ email: cleanEmail, password });
      if (res?.data && typeof window !== "undefined") {
        try {
          localStorage.setItem("iv_ivc_user", JSON.stringify(res.data));
        } catch {}
      }
      soundEngine.playCelebration();
      const target =
        fromPath && fromPath.startsWith("/consultants/dashboard")
          ? fromPath
          : "/consultants/dashboard/home";
      window.location.href = target;
    } catch (err: unknown) {
      soundEngine.playError();
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setErrorMsg(
        apiErr?.response?.data?.message || apiErr?.message || "Invalid email or password."
      );
    } finally {
      setLoading(false);
    }
  };

  const formContent = (
    <form
      onSubmit={handleSubmit}
      noValidate
      autoComplete={autofillGuard.formAutoComplete}
      className="auth-form"
    >
      <div className="auth-form__header">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#F5F9FF] text-[#0A1F66] border border-[#DCE5F5] mb-2">
          <ShieldCheck className="w-3 h-3 text-[#D99000]" />
          <span>i-VC Independent Console</span>
        </div>
        <h1 className="auth-form__title">Consultant Sign In</h1>
        <p className="auth-form__subtitle">
          Sign in to manage your properties, workspace listings, and assigned client enquiries.
        </p>
      </div>

      {errorMsg && (
        <div className="auth-error-banner" role="alert">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="auth-field">
        <label htmlFor="consultant-email" className="auth-label">
          Consultant Email
        </label>
        <div className="auth-input-wrapper">
          <input
            id="consultant-email"
            {...autofillGuard.emailInputProps}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="consultant@i-vantage.in"
            className="auth-input"
          />
        </div>
      </div>

      <div className="auth-field">
        <label htmlFor="consultant-password" className="auth-label">
          Password
        </label>
        <div className="auth-input-wrapper">
          <input
            id="consultant-password"
            {...autofillGuard.passwordInputProps}
            type={showPassword ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="auth-input auth-input--with-icon"
          />
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowPassword(!showPassword);
            }}
            onMouseEnter={() => soundEngine.playHover()}
            className="auth-input-icon"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        onMouseEnter={() => soundEngine.playHover()}
        className="auth-button-submit mt-1"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>Signing in to Console...</span>
          </>
        ) : (
          <span>Sign In to Console</span>
        )}
      </button>

      <p className="auth-switch-footer">
        Not yet an approved consultant?
        {onSwitchToSignUp ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.playToggle();
              onSwitchToSignUp();
            }}
            onMouseEnter={() => soundEngine.playHover()}
            className="auth-switch-button"
          >
            Apply here
          </button>
        ) : (
          <Link href="/consultants/register" className="auth-switch-button">
            Apply here
          </Link>
        )}
      </p>
    </form>
  );

  if (embedded) {
    return formContent;
  }

  return (
    <div className="max-w-md mx-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      {formContent}
    </div>
  );
}

export default function ConsultantLoginForm({
  embedded = false,
  onSwitchToSignUp,
}: ConsultantLoginFormProps) {
  return (
    <Suspense fallback={<div className="p-6 text-center text-sm">Loading...</div>}>
      <LoginFormInner embedded={embedded} onSwitchToSignUp={onSwitchToSignUp} />
    </Suspense>
  );
}
