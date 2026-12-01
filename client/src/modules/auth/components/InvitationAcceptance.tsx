"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { AlertCircle, ArrowRight, Building2, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, UserRound, UserRoundCheck } from "lucide-react";
import Logo from "@/components/common/Logo";
import { acceptInvitation, getCurrentUser, login, logout, registerWithInvitation, validateInvitation } from "../auth.api";

interface InviteDetails {
  valid: boolean;
  email: string;
  role: string;
  roleLabel: string;
  roleDescription?: string;
  requiredFields: string[];
  destination: string;
  expiresAt: string;
  invitedBy?: string;
  accountExists: boolean;
  accountIssue?: "CONSULTANT_ACCOUNT" | "INACTIVE_ACCOUNT" | null;
  actionRequired: "ACCEPT" | "SWITCH_ACCOUNT" | "LOGIN" | "SIGNUP" | "CONTACT_ADMIN";
}

interface CurrentUser {
  email?: string;
  fullName?: string;
  name?: string;
  role?: string;
}

const getRequestError = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || error.response?.data?.error || fallback;
  }
  return fallback;
};

function formatExpiry(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export default function InvitationAcceptance() {
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token") || searchParams.get("invite") || "";
  const verificationStartedForToken = useRef<string | null>(null);
  const [inviteToken, setInviteToken] = useState("");
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [action, setAction] = useState<InviteDetails["actionRequired"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!tokenFromUrl) {
      if (verificationStartedForToken.current !== null) return;
      setError("This invitation link is missing its secure token. Ask the administrator to send a fresh invitation.");
      setLoading(false);
      return;
    }
    if (verificationStartedForToken.current === tokenFromUrl) return;

    let isMounted = true;
    verificationStartedForToken.current = tokenFromUrl;
    setInviteToken(tokenFromUrl);
    window.history.replaceState({}, "", window.location.pathname);

    Promise.allSettled([validateInvitation(tokenFromUrl), getCurrentUser()]).then(
      ([inviteResult, userResult]) => {
        if (!isMounted) return;
        if (inviteResult.status === "rejected") {
          setError(getRequestError(inviteResult.reason, "This invitation is invalid, expired, or has already been used."));
          setLoading(false);
          return;
        }

        const inviteDetails = inviteResult.value as InviteDetails;
        const userResponse = userResult.status === "fulfilled" ? userResult.value : null;
        const signedInUser = (userResponse?.data || null) as CurrentUser | null;
        setInvite(inviteDetails);
        setCurrentUser(signedInUser);

        const invitedEmail = inviteDetails.email.toLowerCase();
        const signedInEmail = signedInUser?.email?.toLowerCase();
        const nextAction = inviteDetails.actionRequired === "CONTACT_ADMIN"
          ? "CONTACT_ADMIN"
          : signedInEmail
          ? signedInEmail === invitedEmail
            ? "ACCEPT"
            : "SWITCH_ACCOUNT"
          : inviteDetails.actionRequired;
        setAction(nextAction);
        setFullName(signedInUser?.fullName || signedInUser?.name || "");
        setLoading(false);
      }
    );

    return () => {
      isMounted = false;
    };
  }, [tokenFromUrl]);

  const finishAcceptance = (destination?: string) => {
    window.location.assign(destination || invite?.destination || "/");
  };

  const handleAccept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const response = await acceptInvitation(inviteToken);
      finishAcceptance(response.destination);
    } catch (requestError) {
      setError(getRequestError(requestError, "We could not accept this invitation. Refresh the page or ask the administrator to resend it."));
      setSubmitting(false);
    }
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invite) return;
    setSubmitting(true);
    setError(null);
    try {
      const loginResponse = await login({ email: invite.email, password });
      const loggedInUser = loginResponse?.data as CurrentUser | undefined;
      if (loggedInUser?.email?.toLowerCase() !== invite.email.toLowerCase()) {
        setCurrentUser(loggedInUser || null);
        setAction("SWITCH_ACCOUNT");
        setError("The signed-in account does not match the email on this invitation.");
        setSubmitting(false);
        return;
      }
      const acceptResponse = await acceptInvitation(inviteToken);
      finishAcceptance(acceptResponse.destination);
    } catch (requestError) {
      setError(getRequestError(requestError, "Sign-in failed. Check your password and try again."));
      setSubmitting(false);
    }
  };

  const handleSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invite) return;
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await registerWithInvitation({
        inviteToken,
        fullName: fullName.trim(),
        password,
        ...(invite.requiredFields.includes("phone") ? { phone } : {}),
        ...(invite.requiredFields.includes("businessName") ? { businessName: businessName.trim() } : {}),
      });
      finishAcceptance(response.destination);
    } catch (requestError) {
      setError(getRequestError(requestError, "We could not create the account. Check the details and try again."));
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await logout("all");
      setCurrentUser(null);
      setAction(invite?.accountExists ? "LOGIN" : "SIGNUP");
    } catch (requestError) {
      setError(getRequestError(requestError, "Unable to switch accounts. Sign out, then open the invitation link again."));
    } finally {
      setSubmitting(false);
    }
  };

  const isVendorInvite = invite?.role === "vendor";
  const needsPhone = Boolean(invite?.requiredFields.includes("phone"));

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F8FAFC] px-4 py-8 selection:bg-[#1E5BFF]/15 selection:text-[#0A1F66]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#0A1F6608_1px,transparent_1px),linear-gradient(to_bottom,#0A1F6608_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      <section className="relative z-10 w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_20px_60px_rgba(10,31,102,0.09)] sm:p-9" aria-labelledby="invite-heading">
        <header className="mb-7 text-center">
          <div className="mb-3 flex justify-center"><Logo href="/" width={78} height={60} className="h-12 w-auto" /></div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0A1F66]">
            <ShieldCheck size={13} className="text-[#1E5BFF]" /> Secure team invitation
          </div>
          <h1 id="invite-heading" className="mt-3 text-2xl font-black tracking-tight text-[#0A1F66] sm:text-3xl">
            {loading ? "Verifying your invitation" : invite ? "Join i-VANTAGE" : "Invitation unavailable"}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            {loading ? "Checking the invitation and account linked to this email." : invite ? "Your invitation decides your account access. Continue with the invited email address." : "This secure invitation could not be verified."}
          </p>
        </header>

        {loading && (
          <div className="rounded-2xl border border-blue-100 bg-[#F5F8FF] p-7 text-center" role="status">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#1E5BFF]" />
            <p className="mt-3 text-sm font-semibold text-[#0A1F66]">Checking role and invitation status…</p>
          </div>
        )}

        {!loading && error && !invite && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
            <p className="mt-3 text-sm leading-6 text-rose-800">{error}</p>
            <Link href="/" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E5BFF] hover:underline">Return to i-VANTAGE <ArrowRight size={14} /></Link>
          </div>
        )}

        {!loading && invite && (
          <>
            <div className="mb-6 rounded-2xl border border-blue-100 bg-[#F5F8FF] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#1E5BFF] shadow-xs">
                    {isVendorInvite ? <Building2 size={19} /> : <UserRoundCheck size={19} />}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Invited role</p>
                    <p className="text-sm font-bold text-[#0A1F66]">{invite.roleLabel}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 size={13} /> Verified invitation</span>
              </div>
              <div className="mt-4 grid gap-2 border-t border-blue-100 pt-3 text-xs text-slate-600 sm:grid-cols-2">
                <p><span className="font-semibold text-[#0A1F66]">Email:</span> {invite.email}</p>
                <p><span className="font-semibold text-[#0A1F66]">Invited by:</span> {invite.invitedBy || "i-VANTAGE Administration"}</p>
                {invite.roleDescription && <p className="sm:col-span-2">{invite.roleDescription}</p>}
                <p className="sm:col-span-2"><span className="font-semibold text-[#0A1F66]">Expires:</span> {formatExpiry(invite.expiresAt)}</p>
              </div>
            </div>

            {action === "SWITCH_ACCOUNT" && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5" role="alert">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 shrink-0 text-amber-700" size={20} />
                  <div>
                    <h2 className="font-bold text-[#0A1F66]">Switch to the invited account</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-700">This invitation was sent to <strong>{invite.email}</strong>, but this browser is signed in as <strong>{currentUser?.email || "another account"}</strong>. We will not apply this role to the wrong account.</p>
                    {error && <p className="mt-3 text-sm text-rose-800">{error}</p>}
                    <button type="button" onClick={handleSwitchAccount} disabled={submitting} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#12319A] disabled:cursor-not-allowed disabled:opacity-60">
                      {submitting ? <Loader2 size={15} className="animate-spin" /> : <UserRound size={15} />} Switch account
                    </button>
                  </div>
                </div>
              </div>
            )}

            {action === "CONTACT_ADMIN" && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5" role="alert">
                <h2 className="font-bold text-[#0A1F66]">
                  {invite.accountIssue === "CONSULTANT_ACCOUNT" ? "Use consultant access" : "Ask the administrator to review this account"}
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-700">
                  {invite.accountIssue === "CONSULTANT_ACCOUNT"
                    ? `The account associated with ${invite.email} belongs to the separate i-VANTAGE Consultant portal. A general team invitation cannot change that account's access.`
                    : `The account associated with ${invite.email} is currently inactive. The invitation cannot restore a suspended or rejected account.`}
                </p>
              </div>
            )}

            {action === "ACCEPT" && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                <p className="text-sm leading-6 text-slate-700">You are signed in as <strong>{invite.email}</strong>. Accepting will apply the <strong>{invite.roleLabel}</strong> role to this account.</p>
                <button type="button" onClick={handleAccept} disabled={submitting} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0A1F66] to-[#1E5BFF] px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />} Accept &amp; Join
                </button>
              </div>
            )}

            {action === "LOGIN" && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm text-slate-600">An account already exists for this email. Sign in to accept the invitation.</div>
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Invited email
                  <div className="relative mt-1.5">
                    <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="email" value={invite.email} readOnly aria-readonly="true" className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-3 text-sm text-slate-700 outline-none" />
                  </div>
                </label>
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Password
                  <div className="relative mt-1.5">
                    <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                  </div>
                </label>
                <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0A1F66] to-[#1E5BFF] px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={17} />} Sign in &amp; accept
                </button>
              </form>
            )}

            {action === "SIGNUP" && (
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm leading-5 text-slate-600">Create your {invite.roleLabel} account. The email address is verified by this invitation and cannot be changed.</div>
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Full name
                  <input type="text" autoComplete="name" required minLength={2} maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                </label>
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Invited email
                  <input type="email" value={invite.email} readOnly aria-readonly="true" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-700 outline-none" />
                </label>
                {needsPhone && (
                  <label className="block text-sm font-semibold text-[#0A1F66]">
                    Mobile number
                    <input type="tel" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                  </label>
                )}
                {invite.requiredFields.includes("businessName") && (
                  <label className="block text-sm font-semibold text-[#0A1F66]">
                    Coworking space / business name
                    <input type="text" autoComplete="organization" required minLength={2} maxLength={120} value={businessName} onChange={(event) => setBusinessName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                  </label>
                )}
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Create password
                  <input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                </label>
                <label className="block text-sm font-semibold text-[#0A1F66]">
                  Confirm password
                  <input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100" />
                </label>
                <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0A1F66] to-[#1E5BFF] px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : <UserRoundCheck size={17} />} Create account &amp; join
                </button>
              </form>
            )}

            {error && invite && action !== "SWITCH_ACCOUNT" && (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-5 text-rose-800">{error}</p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
