export type DashboardPortal = "admin" | "vendor" | "professional" | "consultant";
export type PortalScope = DashboardPortal | "all";
export type LogoutReason =
  | "idle_timeout"
  | "tab_switch"
  | "portal_exit"
  | "session_invalidated";

export interface PortalDefinition {
  id: DashboardPortal;
  label: string;
  loginPath: string;
  storageKey: string;
  accessCookie: string;
  refreshCookie: string;
  realtimeChannels: string;
  isDashboardPath: (pathname: string) => boolean;
}

const SHARED_USER_COOKIE_NAMES = ["accessToken", "refreshToken"] as const;
const SHARED_STORAGE_KEYS = ["iv_user", "cached_user"] as const;
const TAB_GRANT_PREFIX = "iv_portal_tab_grant_";
const TAB_ACTIVITY_PREFIX = "iv_portal_last_active_";
export const ACTIVE_PORTAL_STORAGE_KEY = "iv_active_dashboard_portal";
export const LOGOUT_BROADCAST_KEY = "iv_portal_logout_broadcast";
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const IDLE_WARNING_MS = 29 * 60 * 1000;

export const PORTAL_DEFINITIONS: Record<DashboardPortal, PortalDefinition> = {
  admin: {
    id: "admin",
    label: "Admin Portal",
    loginPath: "/admin/login",
    storageKey: "iv_admin_user",
    accessCookie: "iv_admin_token",
    refreshCookie: "iv_admin_refresh",
    realtimeChannels: "*",
    isDashboardPath: (pathname) =>
      pathname === "/admin" ||
      (pathname.startsWith("/admin/") &&
        pathname !== "/admin/login" &&
        !pathname.startsWith("/admin/login/") &&
        pathname !== "/admin/signup" &&
        !pathname.startsWith("/admin/signup/")),
  },
  professional: {
    id: "professional",
    label: "Professional Portal",
    loginPath: "/professional/login",
    storageKey: "iv_pro_user",
    accessCookie: "iv_pro_token",
    refreshCookie: "iv_pro_refresh",
    realtimeChannels: "listings",
    isDashboardPath: (pathname) =>
      pathname === "/dashboard/professional" ||
      pathname.startsWith("/dashboard/professional/"),
  },
  consultant: {
    id: "consultant",
    label: "i-VC Consultant Portal",
    loginPath: "/consultants/login",
    storageKey: "iv_ivc_user",
    accessCookie: "iv_ivc_token",
    refreshCookie: "iv_ivc_refresh",
    realtimeChannels: "leads,notifications,listings",
    isDashboardPath: (pathname) =>
      pathname === "/consultants/dashboard" ||
      pathname.startsWith("/consultants/dashboard/"),
  },
  vendor: {
    id: "vendor",
    label: "Coworking Partner Portal",
    loginPath: "/vendor/login",
    storageKey: "iv_vendor_user",
    accessCookie: "iv_vendor_token",
    refreshCookie: "iv_vendor_refresh",
    realtimeChannels: "listings",
    isDashboardPath: (pathname) =>
      pathname === "/vendor" ||
      pathname === "/dashboard/vendor" ||
      pathname.startsWith("/dashboard/vendor/") ||
      (pathname.startsWith("/vendor/") &&
        pathname !== "/vendor/login" &&
        !pathname.startsWith("/vendor/login/") &&
        pathname !== "/vendor/signup" &&
        !pathname.startsWith("/vendor/signup/")),
  },
};

export const ALL_DASHBOARD_PORTALS: DashboardPortal[] = [
  "admin",
  "professional",
  "consultant",
  "vendor",
];

export function getDashboardPortal(pathname: string | null | undefined): DashboardPortal | null {
  if (!pathname) return null;
  for (const portal of ALL_DASHBOARD_PORTALS) {
    if (PORTAL_DEFINITIONS[portal].isDashboardPath(pathname)) {
      return portal;
    }
  }
  return null;
}

export function resolvePortalFromRole(role?: string | null): DashboardPortal | null {
  if (!role) return null;
  if (role === "superadmin" || role === "super_admin" || role === "admin") return "admin";
  if (role === "vendor") return "vendor";
  if (role === "professional") return "professional";
  if (role === "consultant") return "consultant";
  return null;
}

export function getPortalFromContext(currentPath: string, reqUrl = ""): PortalScope {
  if (
    PORTAL_DEFINITIONS.consultant.isDashboardPath(currentPath) ||
    currentPath === "/consultants/login" ||
    currentPath === "/consultants/register" ||
    currentPath === "/consultants/set-password"
  ) {
    return "consultant";
  }

  // Public directories must never be treated as protected portals
  if (
    currentPath.startsWith("/professionals") ||
    currentPath.startsWith("/consultants")
  ) {
    if (reqUrl.includes("/consultants/me") || reqUrl.includes("/consultants/dashboard")) {
      return "consultant";
    }
    return "all";
  }

  if (
    PORTAL_DEFINITIONS.professional.isDashboardPath(currentPath) ||
    currentPath === "/professional" ||
    currentPath.startsWith("/professional/")
  ) {
    return "professional";
  }

  if (
    PORTAL_DEFINITIONS.vendor.isDashboardPath(currentPath) ||
    currentPath === "/vendor/login" ||
    currentPath === "/vendor/signup"
  ) {
    return "vendor";
  }

  if (
    PORTAL_DEFINITIONS.admin.isDashboardPath(currentPath) ||
    currentPath.startsWith("/admin")
  ) {
    return "admin";
  }

  if (
    reqUrl.includes("/consultants/me") ||
    reqUrl.includes("/consultants/dashboard") ||
    reqUrl.includes("/auth/consultant")
  ) {
    return "consultant";
  }
  if (reqUrl.includes("/professionals/me")) return "professional";
  if (reqUrl.includes("/vendor/") || reqUrl.includes("/vendor?")) return "vendor";
  if (reqUrl.includes("/admin/") || reqUrl.includes("/admin?")) return "admin";

  return "all";
}

export function getPortalStorageKey(portal: PortalScope | null): string {
  if (!portal || portal === "all") return "iv_user";
  return PORTAL_DEFINITIONS[portal].storageKey;
}

export function grantPortalTabSession(portal: PortalScope | null | undefined): void {
  if (typeof window === "undefined" || !portal) return;
  const targets = portal === "all" ? ALL_DASHBOARD_PORTALS : [portal];
  const now = String(Date.now());
  for (const id of targets) {
    try {
      window.sessionStorage.setItem(`${TAB_GRANT_PREFIX}${id}`, now);
      window.sessionStorage.setItem(`${TAB_ACTIVITY_PREFIX}${id}`, now);
    } catch {}
  }
}

export function touchPortalActivity(
  portal: DashboardPortal,
  timestamp = Date.now()
): void {
  if (typeof window === "undefined") return;
  try {
    if (!window.sessionStorage.getItem(`${TAB_GRANT_PREFIX}${portal}`)) return;
    window.sessionStorage.setItem(`${TAB_ACTIVITY_PREFIX}${portal}`, String(timestamp));
  } catch {}
}

export function getLastPortalActivity(portal: DashboardPortal): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.sessionStorage.getItem(`${TAB_ACTIVITY_PREFIX}${portal}`) ||
      window.sessionStorage.getItem(`${TAB_GRANT_PREFIX}${portal}`);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function hasPortalTabSession(portal: DashboardPortal): boolean {
  if (typeof window === "undefined") return true;
  try {
    return Boolean(window.sessionStorage.getItem(`${TAB_GRANT_PREFIX}${portal}`));
  } catch {
    return false;
  }
}

export function clearPortalTabSession(portal?: PortalScope | null): void {
  if (typeof window === "undefined") return;
  const targets = !portal || portal === "all" ? ALL_DASHBOARD_PORTALS : [portal];
  for (const id of targets) {
    try {
      window.sessionStorage.removeItem(`${TAB_GRANT_PREFIX}${id}`);
      window.sessionStorage.removeItem(`${TAB_ACTIVITY_PREFIX}${id}`);
    } catch {}
  }
  try {
    window.sessionStorage.removeItem(ACTIVE_PORTAL_STORAGE_KEY);
  } catch {}
}

export function broadcastPortalLogout(portal: PortalScope | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LOGOUT_BROADCAST_KEY,
      JSON.stringify({
        portal: portal || "all",
        ts: Date.now(),
        nonce: Math.random().toString(36).slice(2),
      })
    );
  } catch {}
}

export function getCookieNamesForPortal(portal: PortalScope | null): string[] {
  if (!portal || portal === "all") {
    const allPortalCookies = ALL_DASHBOARD_PORTALS.flatMap((id) => [
      PORTAL_DEFINITIONS[id].accessCookie,
      PORTAL_DEFINITIONS[id].refreshCookie,
    ]);
    return [...allPortalCookies, ...SHARED_USER_COOKIE_NAMES];
  }
  const def = PORTAL_DEFINITIONS[portal];
  return [def.accessCookie, def.refreshCookie, ...SHARED_USER_COOKIE_NAMES];
}

export function clearPortalClientArtifacts(
  portal: PortalScope | null,
  options?: { broadcast?: boolean }
): void {
  if (typeof window === "undefined") return;

  const storageKeys = new Set<string>(SHARED_STORAGE_KEYS);
  if (!portal || portal === "all") {
    for (const id of ALL_DASHBOARD_PORTALS) {
      storageKeys.add(PORTAL_DEFINITIONS[id].storageKey);
    }
  } else {
    storageKeys.add(PORTAL_DEFINITIONS[portal].storageKey);
  }

  for (const key of storageKeys) {
    try {
      window.localStorage.removeItem(key);
    } catch {}
  }

  clearPortalTabSession(portal);

  if (options?.broadcast !== false) {
    broadcastPortalLogout(portal);
  }

  const cookiesToClear = getCookieNamesForPortal(portal);
  const host = window.location.hostname;
  const parts = host.includes(".") ? host.split(".") : [];
  const rootDomain = parts.length >= 2 ? `.${parts.slice(-2).join(".")}` : null;

  for (const name of cookiesToClear) {
    document.cookie = `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax;`;
    if (rootDomain) {
      document.cookie = `${name}=; Path=/; Domain=${rootDomain}; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax;`;
    }
  }

  window.dispatchEvent(
    new CustomEvent("portal-auto-signed-out", {
      detail: { portal },
    })
  );
  window.dispatchEvent(new CustomEvent("auth-logout", { detail: { portal } }));
}

export function triggerPortalBackendLogout(portal: PortalScope | null): void {
  if (typeof window === "undefined") return;
  const portalParam = portal || "all";
  const url = `/api/v1/auth/logout?portal=${encodeURIComponent(portalParam)}`;
  const bodyStr = JSON.stringify({ portal: portalParam });

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([bodyStr], { type: "application/json" });
      navigator.sendBeacon(url, blob);
    }
  } catch {}

  try {
    fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(portal && portal !== "all" ? { "x-portal": portal } : {}),
      },
      body: bodyStr,
      keepalive: true,
      credentials: "include",
    }).catch(() => {});
  } catch {}
}

export function getLogoutReasonMessage(reason: string | null): string | null {
  if (reason === "idle_timeout") {
    return "You were signed out automatically after 30 minutes of inactivity. Please sign in again.";
  }
  if (reason === "tab_switch") {
    return "Your session ended because you navigated away from the portal. Please sign in again.";
  }
  if (reason === "portal_exit") {
    return "You were logged out automatically when leaving the portal. Please sign in again.";
  }
  if (reason === "session_invalidated") {
    return "Your session expired or was invalidated. Please sign in again.";
  }
  return null;
}
