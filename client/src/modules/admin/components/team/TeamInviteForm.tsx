import React, { memo } from "react";
import { CheckCircle2, Copy, Check, Mail, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import { InvitationRoleOption } from "./team.types";

export interface TeamInviteFormProps {
  inviteEmail: string;
  setInviteEmail: (email: string) => void;
  inviteRole: string;
  setInviteRole: (role: string) => void;
  roleOptions: InvitationRoleOption[];
  expiresInHours: number;
  submittingInvite: boolean;
  generatedInviteUrl: string | null;
  deliveryStatus: "pending_send" | "sent" | "failed" | "cancelled" | null;
  copied: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCopyLink: () => void;
}

export default memo(function TeamInviteForm({
  inviteEmail,
  setInviteEmail,
  inviteRole,
  setInviteRole,
  roleOptions,
  expiresInHours,
  submittingInvite,
  generatedInviteUrl,
  deliveryStatus,
  copied,
  onSubmit,
  onCopyLink,
}: TeamInviteFormProps) {
  const selectedRole = roleOptions.find((role) => role.value === inviteRole);
  const deliveryCopy =
    deliveryStatus === "sent"
      ? "Invitation email sent. The recipient can also use the copied link below."
      : deliveryStatus === "failed"
      ? "Email delivery failed. Open Invitations History to retry or resend."
      : deliveryStatus === "cancelled"
      ? "Invitation email delivery was cancelled."
      : "Email delivery is being processed. Check Invitations History for its status.";

  return (
    <div className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1E5BFF]">
          <ShieldCheck size={21} />
        </div>
        <div>
          <h2 className="text-xl font-bold text-[#0A1F66]">Invite a Team Member</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
            Send a single-use invitation. i-VANTAGE will choose sign-in or account setup automatically and apply the selected role after verification.
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-7 space-y-5">
        <div>
          <label htmlFor="inviteEmail" className="mb-2 block text-sm font-semibold text-[#0A1F66]">
            Recipient email
          </label>
          <input
            id="inviteEmail"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            placeholder="name@company.com"
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100"
          />
        </div>

        <div>
          <label htmlFor="inviteRole" className="mb-2 block text-sm font-semibold text-[#0A1F66]">
            Invite as
          </label>
          <select
            id="inviteRole"
            value={inviteRole}
            required
            disabled={roleOptions.length === 0 || submittingInvite}
            onChange={(event) => setInviteRole(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
          >
            {roleOptions.map((role) => (
              <option key={role.value} value={role.value}>{role.label}</option>
            ))}
          </select>
          {selectedRole && (
            <p className="mt-2 text-xs leading-5 text-slate-500">{selectedRole.description}</p>
          )}
          {roleOptions.length === 0 && (
            <p className="mt-2 text-xs text-amber-700">Invitation roles are loading or unavailable. Refresh to try again.</p>
          )}
        </div>

        <div className="rounded-xl border border-blue-100 bg-[#F5F8FF] p-4 text-xs leading-5 text-slate-600">
          <p className="flex items-center gap-2 font-semibold text-[#0A1F66]">
            <ShieldCheck size={15} className="text-[#1E5BFF]" /> Secure invitation policy
          </p>
          <p className="mt-1.5">
            The link is bound to this email, expires after {expiresInHours} hours, and can be accepted once. Existing accounts sign in; new members create an account with the invited email locked.
          </p>
        </div>

        <Button type="submit" variant="primary" className="w-full" loading={submittingInvite} disabled={submittingInvite || roleOptions.length === 0}>
          <span className="inline-flex items-center justify-center gap-2"><Mail size={16} /> Send Invitation</span>
        </Button>
      </form>

      {generatedInviteUrl && (
        <div className="mt-6 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
            <CheckCircle2 size={18} className="text-emerald-600" /> Invitation Link Ready
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              aria-label="One-time invitation link"
              readOnly
              value={generatedInviteUrl}
              className="w-full min-w-0 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-xs font-mono text-slate-700 outline-none select-all"
            />
            <Button type="button" size="sm" variant="primary" onClick={onCopyLink} className="flex shrink-0 items-center justify-center gap-1.5">
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied!" : "Copy Link"}
            </Button>
          </div>
          <p aria-live="polite" className={`text-xs ${deliveryStatus === "failed" ? "text-rose-700" : "text-emerald-700"}`}>
            {deliveryCopy}
          </p>
        </div>
      )}
    </div>
  );
});
