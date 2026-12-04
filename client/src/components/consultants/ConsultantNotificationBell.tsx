"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CheckCheck, Clock, Inbox } from "lucide-react";
import {
  consultantsApi,
  ConsultantNotificationItem,
} from "@/lib/consultants.api";
import { useRealtimeEvent, useRealtime } from "@/context/RealtimeContext";
import { soundEngine } from "@/lib/soundEngine";

function formatRelativeTime(dateInput: string | Date, nowTs: number | null): string {
  const created = new Date(dateInput).getTime();
  if (!Number.isFinite(created)) return "";
  if (nowTs !== null) {
    const diffSec = Math.max(0, Math.floor((nowTs - created) / 1000));
    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDays = Math.floor(diffHour / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
  }
  return new Date(dateInput).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export default function ConsultantNotificationBell() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [notifications, setNotifications] = useState<ConsultantNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nowTs, setNowTs] = useState<number | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isConnected } = useRealtime();

  const loadNotifications = useCallback(async () => {
    try {
      const data = await consultantsApi.getMyNotifications({ limit: 30 });
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
        setNowTs(Date.now());
      }
    } catch {
      // ignore unauthenticated transient state
    }
  }, []);

  useEffect(() => {
    let active = true;
    consultantsApi
      .getMyNotifications({ limit: 30 })
      .then((data) => {
        if (active && data) {
          setNotifications(data.notifications || []);
          setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
          setNowTs(Date.now());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isConnected]);

  // Keep relative timestamps reasonably fresh while open
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      setNowTs(Date.now());
    }, 60_000);
    return () => clearInterval(interval);
  }, [isOpen]);

  useRealtimeEvent("notifications", "NEW_NOTIFICATION", () => {
    soundEngine.playPop();
    loadNotifications();
  });

  useRealtimeEvent("notifications", "NOTIFICATION_READ", (payload: { unreadCount?: number }) => {
    if (typeof payload?.unreadCount === "number") {
      setUnreadCount(payload.unreadCount);
    }
    loadNotifications();
  });

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEscape);
    };
  }, [isOpen]);

  const handleMarkRead = async (n: ConsultantNotificationItem) => {
    soundEngine.playPop();
    const wasUnread = !n.isRead;
    if (wasUnread) {
      // Optimistically mark read immediately before navigation
      setNotifications((prev) =>
        prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    if (n.actionUrl) {
      setIsOpen(false);
      router.push(n.actionUrl);
    }

    if (wasUnread) {
      try {
        await consultantsApi.markMyNotificationRead(n._id);
      } catch {
        // Reconcile if backend call failed
        loadNotifications();
      }
    }
  };

  const handleMarkAllRead = async () => {
    soundEngine.playPop();
    setUnreadCount(0);
    setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
    try {
      await consultantsApi.markAllMyNotificationsRead();
    } catch {
      loadNotifications();
    }
  };

  const visibleNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filter]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          setNowTs(Date.now());
          setIsOpen((v) => !v);
        }}
        aria-label="Consultant notifications"
        aria-expanded={isOpen}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-[#1E5BFF] transition active:scale-95 cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1E5BFF] px-1 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-96 max-w-sm sm:max-w-none mx-auto sm:mx-0 max-h-[calc(100dvh-5rem)] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden origin-top-right"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0A1F66] uppercase tracking-wider">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-[#1E5BFF]">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5BFF] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex shrink-0 items-center gap-1.5 px-4 py-2 border-b border-slate-100 bg-white">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  filter === "all"
                    ? "bg-[#0A1F66] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("unread")}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  filter === "unread"
                    ? "bg-[#0A1F66] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {/* List */}
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 scrollbar-thin">
              {visibleNotifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
                  <Inbox className="h-6 w-6 mx-auto text-slate-300" />
                  <p>{filter === "unread" ? "All caught up!" : "No notifications yet."}</p>
                </div>
              ) : (
                visibleNotifications.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => handleMarkRead(n)}
                    className={`w-full text-left px-4 py-3 hover:bg-blue-50/40 transition cursor-pointer ${
                      n.isRead ? "bg-white" : "bg-blue-50/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{n.title}</p>
                      {!n.isRead && (
                        <span className="h-2 w-2 rounded-full bg-[#1E5BFF] shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                    <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatRelativeTime(n.createdAt, nowTs)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
