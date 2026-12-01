import React, { memo, useDeferredValue, useMemo, useState } from "react";
import {
  ShieldAlert,
  LogIn,
  UserPlus,
  ShieldCheck,
  Monitor,
  Clock,
  Activity,
  Search,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { SecurityAuditItem } from "./team.types";

export interface AuditLogsTableProps {
  logs: SecurityAuditItem[];
  loading: boolean;
  onRefresh: () => void;
}

const getActionBadge = (action: string) => {
  switch (action) {
    case "vendor_login":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#1E5BFF] border border-blue-200">
          <LogIn className="w-3 h-3 text-[#1E5BFF]" />
          Vendor Login
        </span>
      );
    case "admin_login":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <ShieldCheck className="w-3 h-3 text-purple-600" />
          Admin Login
        </span>
      );
    case "vendor_registered":
    case "vendor_signup":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <UserPlus className="w-3 h-3 text-emerald-600" />
          Vendor Signup
        </span>
      );
    case "admin_status_toggled":
    case "member_status_toggled":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <ShieldAlert className="w-3 h-3 text-amber-600" />
          Status Changed
        </span>
      );
    case "member_role_changed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <Activity className="w-3 h-3 text-indigo-600" />
          Role Updated
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
          <Activity className="w-3 h-3 text-slate-500" />
          {action.replace(/_/g, " ").toUpperCase()}
        </span>
      );
  }
};

const getPortalLabel = (portal: string) => {
  if (portal === "vendor_portal") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
        Vendor Portal
      </span>
    );
  }
  if (portal === "admin_portal") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700">
        Admin Console
      </span>
    );
  }
  if (portal === "consultant_portal") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        Consultant Console
      </span>
    );
  }
  if (portal === "professional_portal") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
        Professional Portal
      </span>
    );
  }
  return <span className="text-xs text-slate-500">Public Site</span>;
};

export default memo(function AuditLogsTable({
  logs,
  loading,
  onRefresh,
}: AuditLogsTableProps) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const filteredLogs = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.targetEmail?.toLowerCase().includes(q) ||
        log.action?.toLowerCase().includes(q) ||
        log.portal?.toLowerCase().includes(q) ||
        log.ipAddress?.toLowerCase().includes(q)
    );
  }, [logs, deferredSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const clampedPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (clampedPage - 1) * pageSize;
  const paginatedLogs = useMemo(
    () => filteredLogs.slice(startIndex, startIndex + pageSize),
    [filteredLogs, startIndex]
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#0A1F66]">
                Live Security &amp; Activity Audit Log
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live SSE Sync
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Real-time audit stream of all authentication events, login sessions, and administrative actions across all portals.
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition self-start sm:self-auto cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-[#1E5BFF]" : ""} />
            Refresh Stream
          </button>
        </div>

        <div className="relative max-w-sm">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Filter by email, event, portal, or IP..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-8 pr-8 text-xs text-slate-700 placeholder-slate-400 focus:border-[#1E5BFF] focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCurrentPage(1);
              }}
              aria-label="Clear log filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-6 py-3.5">Action &amp; Event</th>
              <th className="px-6 py-3.5">Target Account</th>
              <th className="px-6 py-3.5">Portal Origin</th>
              <th className="px-6 py-3.5">Client IP &amp; Device</th>
              <th className="px-6 py-3.5">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {paginatedLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Activity className="w-8 h-8 text-slate-300" />
                    <p className="text-sm font-semibold">
                      {logs.length ? "No activity events match your search" : "No recent activity logs found"}
                    </p>
                    <p className="text-xs text-slate-400">
                      When users log in, sign up, or modify accounts, events will stream here live.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedLogs.map((log) => {
                const dateFormatted = new Date(log.createdAt).toLocaleString("en-US", {
                  dateStyle: "medium",
                  timeStyle: "medium",
                });

                return (
                  <tr key={log._id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-3.5">{getActionBadge(log.action)}</td>

                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-800 text-xs">
                        {log.targetEmail || "System Event"}
                      </div>
                      {Boolean(
                        log.metadata &&
                          typeof log.metadata === "object" &&
                          (log.metadata as Record<string, unknown>).businessName
                      ) && (
                        <div className="text-[11px] text-slate-400">
                          {String((log.metadata as Record<string, unknown>).businessName)}
                        </div>
                      )}
                    </td>

                    <td className="px-6 py-3.5">{getPortalLabel(log.portal)}</td>

                    <td className="px-6 py-3.5">
                      <div className="space-y-0.5">
                        <div className="font-mono text-xs text-slate-600">
                          {log.ipAddress || "127.0.0.1"}
                        </div>
                        {log.userAgent && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate max-w-xs">
                            <Monitor className="w-3 h-3 shrink-0" />
                            <span className="truncate">{log.userAgent}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{dateFormatted}</span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredLogs.length > 0 && (
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-3 text-xs text-slate-500">
          <span>
            Showing {startIndex + 1}–{Math.min(startIndex + pageSize, filteredLogs.length)} of{" "}
            {filteredLogs.length} events
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={clampedPage === 1}
                aria-label="Previous logs page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="px-1.5 font-semibold text-slate-700">
                {clampedPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={clampedPage === totalPages}
                aria-label="Next logs page"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
