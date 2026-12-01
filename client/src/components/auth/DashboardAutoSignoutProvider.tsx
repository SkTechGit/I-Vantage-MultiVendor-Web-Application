"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  ACTIVE_PORTAL_STORAGE_KEY,
  clearPortalClientArtifacts,
  DashboardPortal,
  getDashboardPortal,
  hasPortalTabSession,
  LogoutReason,
  PORTAL_DEFINITIONS,
  triggerPortalBackendLogout,
} from "@/lib/portal-config";

const FILE_PICKER_GRACE_MS = 120_000;
const BEFOREUNLOAD_CANCEL_RESET_MS = 1500;

export default function DashboardAutoSignoutProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { setUser } = useAuth();
  const currentPortal = getDashboardPortal(pathname);

  const prevPortalRef = useRef<DashboardPortal | null>(currentPortal);
  const isUnloadingRef = useRef(false);
  const hasLoggedOutRef = useRef(false);
  const filePickerGraceUntilRef = useRef(0);

  // 1. Route-exit detection & per-tab session validation across all 4 portals
  useEffect(() => {
    isUnloadingRef.current = false;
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
        // Tab was opened without an in-tab login/session grant (e.g. closed tab + reopened or copied URL)
        hasLoggedOutRef.current = true;
        setUser(null);
        clearPortalClientArtifacts(currentPortal);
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

  // 2. Immediate logout on browser tab switch / window minimize (while keeping F5 & file pickers safe)
  useEffect(() => {
    if (!currentPortal || typeof window === "undefined") {
      return;
    }

    const portalDef = PORTAL_DEFINITIONS[currentPortal];
    let unloadResetTimer: ReturnType<typeof setTimeout> | null = null;
    let focusGraceTimer: ReturnType<typeof setTimeout> | null = null;

    const executeImmediateLogout = (reason: LogoutReason) => {
      if (hasLoggedOutRef.current) return;
      hasLoggedOutRef.current = true;
      filePickerGraceUntilRef.current = 0;

      setUser(null);
      clearPortalClientArtifacts(currentPortal);
      triggerPortalBackendLogout(currentPortal);
      window.location.replace(`${portalDef.loginPath}?reason=${reason}`);
    };

    const handleDocumentClickCapture = (event: MouseEvent) => {
      const target = event.target;
      const isDirectFileInput =
        target instanceof HTMLInputElement && target.type === "file";
      const labelTarget =
        target instanceof Element ? target.closest("label") : null;
      const isFileLabel =
        labelTarget instanceof HTMLLabelElement &&
        labelTarget.control instanceof HTMLInputElement &&
        labelTarget.control.type === "file";

      if (isDirectFileInput || isFileLabel) {
        filePickerGraceUntilRef.current = Date.now() + FILE_PICKER_GRACE_MS;
      }
    };

    const handleFilePickerFinished = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "file") {
        filePickerGraceUntilRef.current = 0;
      }
    };

    const handleWindowFocus = () => {
      if (focusGraceTimer) clearTimeout(focusGraceTimer);
      focusGraceTimer = setTimeout(() => {
        filePickerGraceUntilRef.current = 0;
      }, 350);
    };

    const handleBeforeUnload = () => {
      isUnloadingRef.current = true;
      if (unloadResetTimer) clearTimeout(unloadResetTimer);
      unloadResetTimer = setTimeout(() => {
        isUnloadingRef.current = false;
      }, BEFOREUNLOAD_CANCEL_RESET_MS);
    };

    const handlePageHide = () => {
      isUnloadingRef.current = true;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      if (isUnloadingRef.current) return;
      if (Date.now() < filePickerGraceUntilRef.current) return;
      executeImmediateLogout("tab_switch");
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !hasPortalTabSession(currentPortal)) {
        executeImmediateLogout("session_invalidated");
      }
    };

    document.addEventListener("click", handleDocumentClickCapture, true);
    document.addEventListener("change", handleFilePickerFinished, true);
    document.addEventListener("cancel", handleFilePickerFinished, true);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      if (unloadResetTimer) clearTimeout(unloadResetTimer);
      if (focusGraceTimer) clearTimeout(focusGraceTimer);
      document.removeEventListener("click", handleDocumentClickCapture, true);
      document.removeEventListener("change", handleFilePickerFinished, true);
      document.removeEventListener("cancel", handleFilePickerFinished, true);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [currentPortal, setUser]);

  return <>{children}</>;
}
