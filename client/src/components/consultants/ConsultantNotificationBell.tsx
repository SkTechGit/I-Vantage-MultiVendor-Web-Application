"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Clock, Inbox } from "lucide-react";
import {
  consultantsApi,
  ConsultantNotificationItem,
} from "@/lib/consultants.api";
import { useRealtimeEvent, useRealtime } from "@/context/RealtimeContext";

export default function ConsultantNotificationBell() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<ConsultantNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isConnected } = useRealtime();

  const loadNotifications = useCallback(async () => {
    try {
      const data = await consultantsApi.getMyNotifications({ limit: 30 });
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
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
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isConnected]);

  useRealtimeEvent("notifications", "NEW_NOTIFICATION", () => {
    loadNotifications();
  });

  useRealtimeEvent("notifications", "NOTIFICATION_READ", (payload: { unreadCount?: number }) => {
    if (typeof payload?.unreadCount === "number") {
      setUnreadCount(payload.unreadCount);
    }
    loadNotifications();
  });

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [isOpen]);

  const handleMarkRead = async (n: ConsultantNotificationItem) => {
    try {
      if (!n.isRead) {
        await consultantsApi.markMyNotificationRead(n._id);
        await loadNotifications();
      }
      if (n.actionUrl) {
        setIsOpen(false);
        router.push(n.actionUrl);
      }
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await consultantsApi.markAllMyNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Consultant notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-[#1E5BFF] transition cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1E5BFF] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <span className="text-xs font-bold text-[#0A1F66] uppercase tracking-wider">
              Notifications ({unreadCount})
            </span>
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

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
                <Inbox className="h-6 w-6 mx-auto text-slate-300" />
                <p>No notifications yet.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => handleMarkRead(n)}
                  className={`w-full text-left px-4 py-3 hover:bg-blue-50/40 transition cursor-pointer ${
                    n.isRead ? "bg-white" : "bg-blue-50/25"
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
                    {new Date(n.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
