import { NextRequest, NextResponse } from "next/server";
import {
  DashboardPortal,
  getCookieNamesForPortal,
  getDashboardPortal,
  PORTAL_DEFINITIONS,
} from "./lib/portal-config";

function decodeJwtPayload(token: string): { role?: string; id?: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

function getDashboardFromReferer(referer: string | null): DashboardPortal | null {
  if (!referer) return null;
  try {
    const url = new URL(referer);
    return getDashboardPortal(url.pathname);
  } catch {
    return null;
  }
}

function clearDashboardCookies(response: NextResponse, portal: DashboardPortal | null) {
  const namesToClear = getCookieNamesForPortal(portal);

  for (const name of namesToClear) {
    response.cookies.delete(name);
    response.cookies.set({
      name,
      value: "",
      path: "/",
      expires: new Date(0),
      maxAge: 0,
    });
  }

  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
}

function redirectToPortalLogin(
  portal: DashboardPortal,
  request: NextRequest,
  pathname: string,
  reason?: string
): NextResponse {
  const loginUrl = new URL(PORTAL_DEFINITIONS[portal].loginPath, request.url);
  loginUrl.searchParams.set("from", pathname);
  if (reason) loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Bypass API endpoints and Next.js internal static assets
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico")
  ) {
    return NextResponse.next();
  }

  const targetPortal = getDashboardPortal(pathname);

  // 2. Auto-Signout Detection on Dashboard Exit across all 4 portals
  const isPrefetch =
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("x-middleware-prefetch") === "1" ||
    request.headers.get("next-router-prefetch") === "1";

  const referer = request.headers.get("referer");
  const refererPortal = !isPrefetch ? getDashboardFromReferer(referer) : null;
  const isF12PreviewRoute =
    refererPortal === "consultant" &&
    (pathname.startsWith("/consultants") || pathname.startsWith("/spaces"));
  const exitedPortal =
    refererPortal && refererPortal !== targetPortal && !isF12PreviewRoute
      ? refererPortal
      : null;

  // 3. Explicit bypass for public professionals directory & consumer pages
  if (pathname.startsWith("/professionals")) {
    const response = NextResponse.next();
    if (exitedPortal) clearDashboardCookies(response, exitedPortal);
    return response;
  }

  if (pathname.startsWith("/vendor/leads")) {
    const response = NextResponse.redirect(new URL("/vendor", request.url));
    if (exitedPortal) clearDashboardCookies(response, exitedPortal);
    return response;
  }

  // 4. Multi-portal cookie resolution
  let accessToken: string | undefined;
  let refreshToken: string | undefined;

  if (targetPortal === "admin") {
    accessToken =
      request.cookies.get("iv_admin_token")?.value || request.cookies.get("accessToken")?.value;
    refreshToken =
      request.cookies.get("iv_admin_refresh")?.value || request.cookies.get("refreshToken")?.value;
  } else if (targetPortal) {
    const def = PORTAL_DEFINITIONS[targetPortal];
    accessToken =
      request.cookies.get(def.accessCookie)?.value ||
      request.cookies.get("iv_admin_token")?.value ||
      request.cookies.get("accessToken")?.value;
    refreshToken =
      request.cookies.get(def.refreshCookie)?.value ||
      request.cookies.get("iv_admin_refresh")?.value ||
      request.cookies.get("refreshToken")?.value;
  }

  const hasToken = Boolean(accessToken || refreshToken);
  const tokenPayload = accessToken ? decodeJwtPayload(accessToken) : null;
  const rawRole = tokenPayload?.role;

  const isSuperAdmin = rawRole === "superadmin" || rawRole === "super_admin";
  const isRoleAuthorized: Record<DashboardPortal, boolean> = {
    admin: isSuperAdmin,
    vendor: rawRole === "vendor",
    professional: rawRole === "professional" || isSuperAdmin,
    consultant: rawRole === "consultant" || isSuperAdmin,
  };

  // 5. Unauthenticated checks & role verification for protected dashboard routes
  if (targetPortal) {
    if (!hasToken || !isRoleAuthorized[targetPortal]) {
      const response = redirectToPortalLogin(targetPortal, request, pathname);
      if (exitedPortal) clearDashboardCookies(response, exitedPortal);
      return response;
    }
  }

  // 6. Strict no-store headers on protected dashboard responses
  const response = NextResponse.next();
  if (exitedPortal) {
    clearDashboardCookies(response, exitedPortal);
  }
  if (targetPortal) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf)$).*)",
  ],
};
