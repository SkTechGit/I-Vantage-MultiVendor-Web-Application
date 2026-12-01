"use client";

import React, { memo, useDeferredValue, useMemo, useState } from "react";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import Button from "@/components/ui/Button";
import { Invitation } from "./team.types";

const STALE_SEND_THRESHOLD_MS = 2 * 60 * 1000;

export interface InvitationsHistoryTableProps {
  invitations: Invitation[];
  resendingId: string | null;
  revokingId?: string | null;
  onRevoke: (id: string) => void;
  onResend: (id: string) => void;
}

type EffectiveDeliveryStatus = "pending_send" | "sent" | "failed" | "cancelled";

function formatDate(dateValue?: string | null) {
  if (!dateValue) return "—";
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function displayRole(role: string) {
  const labels: Record<string, string> = {
    super_admin: "Super Administrator",
    superadmin: "Super Administrator",
    vendor: "Coworking Partner",
    user: "Member / Client",
    professional: "Verified Professional",
    consultant: "i-VC Consultant",
  };
  return labels[role] || role.replaceAll("_", " ");
}

function resolveEffectiveDeliveryStatus(
  invitation: Invitation,
  referenceNowMs: number
): EffectiveDeliveryStatus {
  const raw = invitation.deliveryStatus;
  if (raw === "sent") return "sent";
  if (raw === "failed") return "failed";
  if (raw === "cancelled") return "cancelled";

  const expiresMs = new Date(invitation.expiresAt || 0).getTime() || 0;
  const isExpired =
    invitation.status === "expired" ||
    (invitation.status === "pending" && expiresMs > 0 && expiresMs <= referenceNowMs);

  // Never show an endless spinner for non-pending, expired, or legacy invitations
  if (invitation.status !== "pending" || isExpired) {
    return invitation.lastSentAt ? "sent" : "cancelled";
  }

  const activityMs =
    new Date(
      invitation.lastDeliveryAttemptAt ||
        invitation.updatedAt ||
        invitation.createdAt ||
        0
    ).getTime() || 0;

  if (activityMs > 0 && referenceNowMs - activityMs > STALE_SEND_THRESHOLD_MS) {
    return "failed";
  }

  return "pending_send";
}

function resolveEffectiveInviteStatus(
  invitation: Invitation,
  referenceNowMs: number
): "pending" | "accepted" | "expired" | "revoked" {
  const expiresMs = new Date(invitation.expiresAt || 0).getTime() || 0;
  if (invitation.status === "pending" && expiresMs > 0 && expiresMs <= referenceNowMs) {
    return "expired";
  }
  if (
    invitation.status === "accepted" ||
    invitation.status === "revoked" ||
    invitation.status === "expired"
  ) {
    return invitation.status;
  }
  return "pending";
}

function DeliveryBadge({
  status,
  inviteStatus,
}: {
  status: EffectiveDeliveryStatus;
  inviteStatus: string;
}) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
        <Mail size={12} /> Sent
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
        <XCircle size={12} /> Failed
      </span>
    );
  }
  if (status === "cancelled") {
    const label = inviteStatus === "accepted" ? "Not Sent" : "Cancelled";
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
        <Ban size={12} /> {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0A1F66]">
      <Loader2 size={12} className="animate-spin" /> Sending
    </span>
  );
}

interface InvitationRowProps {
  invitation: Invitation;
  effectiveInviteStatus: "pending" | "accepted" | "expired" | "revoked";
  effectiveDeliveryStatus: EffectiveDeliveryStatus;
  isResending: boolean;
  isRevoking: boolean;
  onResend: (id: string) => void;
  onRevoke: (id: string) => void;
}

const InvitationRow = memo(function InvitationRow({
  invitation,
  effectiveInviteStatus,
  effectiveDeliveryStatus,
  isResending,
  isRevoking,
  onResend,
  onRevoke,
}: InvitationRowProps) {
  const statusLabel =
    effectiveInviteStatus.charAt(0).toUpperCase() + effectiveInviteStatus.slice(1);
  const canResend =
    effectiveInviteStatus !== "accepted" && effectiveInviteStatus !== "revoked";
  const canRevoke = effectiveInviteStatus === "pending";
  const isExpired = effectiveInviteStatus === "expired";

  return (
    <tr className="align-top transition-colors hover:bg-slate-50/70">
      <td className="px-5 py-4 font-semibold text-slate-900">{invitation.email}</td>
      <td className="px-5 py-4">
        <span className="inline-flex rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0A1F66]">
          {displayRole(invitation.role)}
        </span>
      </td>
      <td className="px-5 py-4">
        <span
          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
            effectiveInviteStatus === "accepted"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : effectiveInviteStatus === "revoked"
              ? "border-slate-200 bg-slate-100 text-slate-600"
              : isExpired
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-blue-100 bg-blue-50 text-[#0A1F66]"
          }`}
        >
          {statusLabel}
        </span>
      </td>
      <td className="px-5 py-4">
        <DeliveryBadge
          status={effectiveDeliveryStatus}
          inviteStatus={effectiveInviteStatus}
        />
        {invitation.lastDeliveryError && effectiveDeliveryStatus === "failed" && (
          <p className="mt-1.5 max-w-52 text-xs leading-5 text-rose-700">
            {invitation.lastDeliveryError}
          </p>
        )}
      </td>
      <td className="px-5 py-4 text-xs text-slate-600">
        {invitation.invitedBy?.fullName || "i-VANTAGE Admin"}
      </td>
      <td className="px-5 py-4 text-xs leading-5 text-slate-500">
        <div>{formatDate(invitation.createdAt)}</div>
        <div
          className={`mt-1 flex items-center gap-1 ${
            isExpired ? "text-rose-500" : "text-slate-400"
          }`}
        >
          <Clock size={11} />
          {isExpired ? "Expired" : "Expires"} {formatDate(invitation.expiresAt)}
        </div>
      </td>
      <td className="px-5 py-4">
        <div className="flex justify-end gap-2">
          {canResend && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isResending || isRevoking}
              onClick={() => onResend(invitation._id)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap border-blue-200 text-[#0A1F66] hover:bg-blue-50"
            >
              {isResending ? (
                <Loader2 size={13} className="animate-spin" />
              ) : effectiveDeliveryStatus === "failed" ? (
                <RefreshCw size={13} />
              ) : (
                <Mail size={13} />
              )}
              {effectiveDeliveryStatus === "failed" ? "Retry email" : "Resend"}
            </Button>
          )}
          {canRevoke && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRevoking || isResending}
              onClick={() => onRevoke(invitation._id)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap border-slate-200 text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              {isRevoking && <Loader2 size={13} className="animate-spin" />}
              Revoke
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
});

export default memo(function InvitationsHistoryTable({
  invitations,
  resendingId,
  revokingId = null,
  onRevoke,
  onResend,
}: InvitationsHistoryTableProps) {
  const [mountNowMs] = useState<number>(() => Date.now());
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [inviteStatus, setInviteStatus] = useState("all");
  const [deliveryStatus, setDeliveryStatus] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const referenceNowMs = useMemo(() => {
    let latest = mountNowMs;
    for (const inv of invitations) {
      const t = Math.max(
        new Date(inv.createdAt || 0).getTime() || 0,
        new Date(inv.lastDeliveryAttemptAt || 0).getTime() || 0,
        new Date(inv.lastSentAt || 0).getTime() || 0
      );
      if (t > latest) latest = t;
    }
    return latest;
  }, [invitations, mountNowMs]);

  const roleOptions = useMemo(
    () => Array.from(new Set(invitations.map((invitation) => invitation.role))),
    [invitations]
  );

  const normalizedEntries = useMemo(
    () =>
      invitations.map((invitation) => ({
        invitation,
        effectiveInviteStatus: resolveEffectiveInviteStatus(invitation, referenceNowMs),
        effectiveDeliveryStatus: resolveEffectiveDeliveryStatus(invitation, referenceNowMs),
      })),
    [invitations, referenceNowMs]
  );

  const summary = useMemo(() => {
    let pending = 0;
    let sent = 0;
    let failed = 0;
    let inactive = 0;
    for (const item of normalizedEntries) {
      if (item.effectiveInviteStatus === "pending") pending++;
      if (item.effectiveDeliveryStatus === "sent") sent++;
      if (item.effectiveDeliveryStatus === "failed") failed++;
      if (
        item.effectiveInviteStatus === "revoked" ||
        item.effectiveInviteStatus === "expired"
      ) {
        inactive++;
      }
    }
    return { pending, sent, failed, inactive };
  }, [normalizedEntries]);

  const normalizedSearch = deferredSearch.trim().toLowerCase();

  const visibleEntries = useMemo(
    () =>
      normalizedEntries.filter(({ invitation, effectiveInviteStatus, effectiveDeliveryStatus }) => {
        const matchesSearch =
          !normalizedSearch ||
          invitation.email.toLowerCase().includes(normalizedSearch) ||
          invitation.invitedBy?.fullName?.toLowerCase().includes(normalizedSearch);
        const matchesInviteStatus =
          inviteStatus === "all" || effectiveInviteStatus === inviteStatus;
        const matchesDelivery =
          deliveryStatus === "all" || effectiveDeliveryStatus === deliveryStatus;
        const matchesRole = roleFilter === "all" || invitation.role === roleFilter;
        return matchesSearch && matchesInviteStatus && matchesDelivery && matchesRole;
      }),
    [normalizedEntries, normalizedSearch, inviteStatus, deliveryStatus, roleFilter]
  );

  const totalItems = visibleEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const clampedPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalItems === 0 ? 0 : (clampedPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedEntries = useMemo(
    () => visibleEntries.slice(startIndex, endIndex),
    [visibleEntries, startIndex, endIndex]
  );

  const resetFilters = () => {
    setSearch("");
    setInviteStatus("all");
    setDeliveryStatus("all");
    setRoleFilter("all");
    setCurrentPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    inviteStatus !== "all" ||
    deliveryStatus !== "all" ||
    roleFilter !== "all";

  return (
    <section
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
      aria-labelledby="invitation-history-heading"
    >
      <div className="border-b border-slate-200 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="invitation-history-heading" className="text-lg font-bold text-[#0A1F66]">
              Invitation History
            </h2>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Track invite acceptance and email delivery. Retry creates a fresh single-use link.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={resetFilters}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                !hasActiveFilters
                  ? "border-[#1E5BFF] bg-blue-50 text-[#0A1F66]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              All ({invitations.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteStatus((prev) => (prev === "pending" ? "all" : "pending"));
                setDeliveryStatus("all");
                setCurrentPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                inviteStatus === "pending"
                  ? "border-[#1E5BFF] bg-blue-50 text-[#0A1F66]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              Pending ({summary.pending})
            </button>
            <button
              type="button"
              onClick={() => {
                setDeliveryStatus((prev) => (prev === "sent" ? "all" : "sent"));
                setInviteStatus("all");
                setCurrentPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                deliveryStatus === "sent"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              Sent ({summary.sent})
            </button>
            {summary.failed > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDeliveryStatus((prev) => (prev === "failed" ? "all" : "failed"));
                  setInviteStatus("all");
                  setCurrentPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  deliveryStatus === "failed"
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50"
                }`}
              >
                Failed ({summary.failed})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInviteStatus((prev) => (prev === "revoked" ? "all" : "revoked"));
                setDeliveryStatus("all");
                setCurrentPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                inviteStatus === "revoked"
                  ? "border-slate-400 bg-slate-100 text-slate-800"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
              }`}
            >
              Inactive ({summary.inactive})
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative block sm:col-span-2 xl:col-span-1">
            <span className="sr-only">Search invitations</span>
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search email or inviter"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-8 text-sm outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </label>
          <label className="block">
            <span className="sr-only">Filter invitation status</span>
            <select
              value={inviteStatus}
              onChange={(event) => {
                setInviteStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">All invite statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="expired">Expired</option>
              <option value="revoked">Revoked</option>
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Filter email delivery status</span>
            <select
              value={deliveryStatus}
              onChange={(event) => {
                setDeliveryStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">All delivery statuses</option>
              <option value="pending_send">Sending</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled / Not Sent</option>
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Filter invitation role</span>
            <select
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#1E5BFF] focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">All roles</option>
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {displayRole(role)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left text-sm text-slate-600">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-5 py-3.5">
                Invitee
              </th>
              <th scope="col" className="px-5 py-3.5">
                Role
              </th>
              <th scope="col" className="px-5 py-3.5">
                Invitation
              </th>
              <th scope="col" className="px-5 py-3.5">
                Email
              </th>
              <th scope="col" className="px-5 py-3.5">
                Invited by
              </th>
              <th scope="col" className="px-5 py-3.5">
                Issued / expires
              </th>
              <th scope="col" className="px-5 py-3.5 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedEntries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center">
                  <ShieldCheck size={25} className="mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-600">
                    {invitations.length
                      ? "No invitations match these filters."
                      : "No invitations have been created yet."}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    New invitations and email delivery results will appear here.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 text-xs font-semibold text-[#1E5BFF] hover:underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              paginatedEntries.map(
                ({ invitation, effectiveInviteStatus, effectiveDeliveryStatus }) => (
                  <InvitationRow
                    key={invitation._id}
                    invitation={invitation}
                    effectiveInviteStatus={effectiveInviteStatus}
                    effectiveDeliveryStatus={effectiveDeliveryStatus}
                    isResending={resendingId === invitation._id}
                    isRevoking={revokingId === invitation._id}
                    onResend={onResend}
                    onRevoke={onRevoke}
                  />
                )
              )
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination & Summary Footer */}
      <div
        className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {totalItems === 0
              ? "Showing 0 invitations"
              : `Showing ${startIndex + 1}–${endIndex} of ${totalItems} invitations`}
          </span>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-400">Rows:</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setCurrentPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-[#1E5BFF]"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={clampedPage === 1}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2 font-semibold text-slate-700">
              Page {clampedPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={clampedPage === totalPages}
              aria-label="Next page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
