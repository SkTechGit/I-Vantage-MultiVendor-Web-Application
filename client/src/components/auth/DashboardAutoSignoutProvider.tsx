"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import {
  ACTIVE_PORTAL_STORAGE_KEY,
  clearPortalClientArtifacts,
  DashboardPortal,
  getDashboardPortal,
  getLastPortalActivity,
  hasPortalTabSession,
  IDLE_TIMEOUT_MS,
  IDLE_WARNING_MS,
  LOGOUT_BROADCAST_KEY,
  LogoutReason,
  PORTAL_DEFINITIONS,
  PortalScope,
  touchPortalActivity,
  triggerPortalBackendLogout,
} from "@/lib/portal-config";

const ACTIVITY_WRITE_THROTTLE_MS = 5_000;
const IDLE_CHECK_INTERVAL_MS = 15_000;
const IDLE_WARNING_TOAST_ID = "portal-idle-warning";

const emptySubscribe = () => () => {};

export default function DashboardAutoSignoutProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { setUser } = useAuth();
  const currentPortal = getDashboardPortal(pathname);

  const hasValidTabSession = useSyncExternalStore(
    emptySubscribe,
    () => (currentPortal ? hasPortalTabSession(currentPortal) : true),
    () => true
  );

  const prevPortalRef = useRef<DashboardPortal | null>(currentPortal);
  const hasLoggedOutRef = useRef(false);

  // 1. Route-exit & per-tab session validation across all 4 portals (never auto-login on closed/fresh tabs)
  useEffect(() => {
    hasLoggedOutRef.current = false;

    let storedPortal: DashboardPortal | null = null;
    try {
      const raw = window.sessionStorage.getItem(ACTIVE_PORTAL_STORAGE_KEY);
      if (raw && raw in PORTAL_DEFINITIONS) {
        storedPortal = raw as DashboardPortal;
      }
    } catch {}

    const prevPortal = prevPortalRef.current;
    const exitedPortal =
      prevPortal && prevPortal !== currentPortal
        ? prevPortal
        : storedPortal && storedPortal !== currentPortal
          ? storedPortal
          : null;

    if (exitedPortal) {
      hasLoggedOutRef.current = true;
      setUser(null);
      clearPortalClientArtifacts(exitedPortal);
      triggerPortalBackendLogout(exitedPortal);
    }

    if (currentPortal) {
      if (!hasPortalTabSession(currentPortal)) {
        // Fresh or reopened tab without an active in-tab login session must re-authenticate
        hasLoggedOutRef.current = true;
        setUser(null);
        clearPortalClientArtifacts(currentPortal, { broadcast: false });
        triggerPortalBackendLogout(currentPortal);
        window.location.replace(
          `${PORTAL_DEFINITIONS[currentPortal].loginPath}?reason=session_invalidated`
        );
        prevPortalRef.current = null;
        return;
      }

      hasLoggedOutRef.current = false;
      try {
        window.sessionStorage.setItem(ACTIVE_PORTAL_STORAGE_KEY, currentPortal);
      } catch {}
    } else {
      try {
        window.sessionStorage.removeItem(ACTIVE_PORTAL_STORAGE_KEY);
      } catch {}
    }

    prevPortalRef.current = currentPortal;
  }, [pathname, currentPortal, setUser]);

  // 2. Standard sliding inactivity timeout (30 min), bfcache guard, & cross-tab Sign-Out sync
  //    Switching browser tabs or stepping away briefly NEVER triggers premature logout.
  useEffect(() => {
    if (!currentPortal || !hasValidTabSession || typeof window === "undefined") {
      return;
    }

    const portalDef = PORTAL_DEFINITIONS[currentPortal];
    let lastActivityAt = getLastPortalActivity(currentPortal) ?? Date.now();
    let lastStorageTouchAt = 0;
    let hasShownWarning = false;

    touchPortalActivity(currentPortal, lastActivityAt);

    const executeSessionLogout = (
      reason: LogoutReason,
      options?: { broadcast?: boolean }
    ) => {
      if (hasLoggedOutRef.current) return;
      hasLoggedOutRef.current = true;

      toast.dismiss(IDLE_WARNING_TOAST_ID);
      setUser(null);
      clearPortalClientArtifacts(currentPortal, {
        broadcast: options?.broadcast ?? true,
      });
      triggerPortalBackendLogout(currentPortal);
      window.location.replace(`${portalDef.loginPath}?reason=${reason}`);
    };

    const evaluateIdleState = (recordActivityOnReturn = false) => {
      if (hasLoggedOutRef.current) return false;

      const persistedLast = getLastPortalActivity(currentPortal);
      const effectiveLast = Math.max(lastActivityAt, persistedLast ?? 0);
      const elapsed = Date.now() - effectiveLast;

      if (elapsed >= IDLE_TIMEOUT_MS) {
        executeSessionLogout("idle_timeout");
        return true;
      }

      if (recordActivityOnReturn) {
        const now = Date.now();
        lastActivityAt = now;
        lastStorageTouchAt = now;
        touchPortalActivity(currentPortal, now);
        if (hasShownWarning) {
          hasShownWarning = false;
          toast.dismiss(IDLE_WARNING_TOAST_ID);
        }
        return false;
      }

      if (
        elapsed >= IDLE_WARNING_MS &&
        !hasShownWarning &&
        document.visibilityState === "visible"
      ) {
        hasShownWarning = true;
        toast.warning(
          "Your session will expire in 1 minute due to inactivity. Interact with the page to stay signed in.",
          { id: IDLE_WARNING_TOAST_ID, duration: 20_000 }
        );
      }

      return false;
    };

    const handleUserActivity = () => {
      if (hasLoggedOutRef.current) return;
      const now = Date.now();
      lastActivityAt = now;

      if (hasShownWarning) {
        hasShownWarning = false;
        toast.dismiss(IDLE_WARNING_TOAST_ID);
      }

      if (now - lastStorageTouchAt >= ACTIVITY_WRITE_THROTTLE_MS) {
        lastStorageTouchAt = now;
        touchPortalActivity(currentPortal, now);
      }
    };

    const handleVisibilityResume = () => {
      if (document.visibilityState !== "visible") return;
      // Only check idle expiry when returning from another tab/window; never log out on hide
      evaluateIdleState(true);
    };

    const handleWindowFocus = () => {
      evaluateIdleState(true);
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !hasPortalTabSession(currentPortal)) {
        executeSessionLogout("session_invalidated", { broadcast: false });
      }
    };

    const handleStorageBroadcast = (event: StorageEvent) => {
      if (event.key !== LOGOUT_BROADCAST_KEY || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue) as { portal?: PortalScope };
        if (payload.portal === "all" || payload.portal === currentPortal) {
          executeSessionLogout("session_invalidated", { broadcast: false });
        }
      } catch {}
    };

    const idleInterval = window.setInterval(() => {
      evaluateIdleState(false);
    }, IDLE_CHECK_INTERVAL_MS);

    const activityEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "scroll",
      "wheel",
      "touchstart",
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, handleUserActivity, {
        capture: true,
        passive: true,
      });
    }
    document.addEventListener("visibilitychange", handleVisibilityResume);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("storage", handleStorageBroadcast);

    return () => {
      window.clearInterval(idleInterval);
      toast.dismiss(IDLE_WARNING_TOAST_ID);
      for (const evt of activityEvents) {
        window.removeEventListener(evt, handleUserActivity, true);
      }
      document.removeEventListener("visibilitychange", handleVisibilityResume);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("storage", handleStorageBroadcast);
    };
  }, [currentPortal, hasValidTabSession, setUser]);

  // Prevent flashing dashboard content or firing portal fetches when opened in a fresh unauthenticated tab
  if (currentPortal && !hasValidTabSession) {
    return null;
  }

  return <>{children}</>;
}
