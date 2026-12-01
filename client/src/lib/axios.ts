import axios from "axios";
import {
  clearPortalClientArtifacts,
  getDashboardPortal,
  getPortalFromContext,
  grantPortalTabSession,
  PORTAL_DEFINITIONS,
  resolvePortalFromRole,
} from "./portal-config";

export { getPortalFromContext } from "./portal-config";

const getBaseURL = () => {
  if (typeof window !== "undefined") {
    return "/api/v1";
  }
  const envUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:5000/api/v1";
  return envUrl.replace("//localhost", "//127.0.0.1");
};

const axiosInstance = axios.create({
  baseURL: getBaseURL(),
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache, no-store, must-revalidate",
    Pragma: "no-cache",
  },
});

// Refresh token state
let isRefreshing = false;

let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: unknown) => {
  failedQueue.forEach((promise) => {
    if (error) {
      promise.reject(error);
    } else {
      promise.resolve();
    }
  });

  failedQueue = [];
};

axiosInstance.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const path = window.location.pathname;
    const url = config.url || "";
    if (!config.headers["x-portal"]) {
      const portal = getPortalFromContext(path, url);
      if (portal !== "all") {
        config.headers["x-portal"] = portal;
      }
    }
  }
  return config;
});

const AUTH_SESSION_ENDPOINTS = [
  "/auth/login",
  "/auth/signup",
  "/auth/register",
  "/auth/consultant/login",
  "/auth/consultant/set-password",
  "/auth/invitation/accept",
  "/auth/invitation/register",
];

axiosInstance.interceptors.response.use(
  (response) => {
    if (typeof window !== "undefined") {
      const reqUrl = response.config?.url || "";
      const isAuthGrantRequest = AUTH_SESSION_ENDPOINTS.some((ep) =>
        reqUrl.includes(ep)
      );
      if (isAuthGrantRequest) {
        const resBody = response.data as {
          role?: string;
          user?: { role?: string };
          data?: { role?: string; user?: { role?: string } };
        };
        const responseRole =
          resBody?.data?.user?.role ||
          resBody?.data?.role ||
          resBody?.user?.role ||
          resBody?.role;
        const headerPortal = response.config?.headers?.["x-portal"];
        const resolvedPortal =
          resolvePortalFromRole(responseRole) ||
          (typeof headerPortal === "string" && headerPortal !== "all"
            ? resolvePortalFromRole(headerPortal) || headerPortal
            : null) ||
          getPortalFromContext(window.location.pathname, reqUrl);

        if (resolvedPortal && resolvedPortal !== "all") {
          grantPortalTabSession(
            resolvedPortal as "admin" | "vendor" | "professional" | "consultant"
          );
        } else {
          grantPortalTabSession("all");
        }
      }
    }
    return response;
  },

  async (error) => {
    const originalRequest = error.config;
    const isTokenVersionMismatch =
      error.response?.status === 401 &&
      error.response?.data?.code === "TOKEN_VERSION_MISMATCH";

    const clearClientSession = () => {
      if (typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        const reqUrl = originalRequest?.url || "";
        const portal = getPortalFromContext(currentPath, reqUrl);

        clearPortalClientArtifacts(portal);

        // NEVER redirect away from public pages (e.g. /professionals, /, /about, /services, etc.)
        const activeDashboard = getDashboardPortal(currentPath);
        if (activeDashboard && portal === activeDashboard) {
          window.location.href = `${PORTAL_DEFINITIONS[activeDashboard].loginPath}?reason=session_invalidated`;
        }
      }
    };

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry
    ) {
      if (isTokenVersionMismatch) {
        clearClientSession();
        return Promise.reject(error);
      }

      const url = originalRequest.url || "";

      // Never try refresh for auth endpoints
      if (
        url.includes("/auth/login") ||
        url.includes("/auth/signup") ||
        url.includes("/auth/register") ||
        url.includes("/auth/refresh-token")
      ) {
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve,
            reject,
          });
        })
          .then(() => axiosInstance(originalRequest))
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      let portal = "all";
      if (typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        portal = getPortalFromContext(currentPath, url);
      }

      try {
        await axiosInstance.post(
          `/auth/refresh-token?portal=${portal}`,
          { portal },
          { headers: { "x-portal": portal } }
        );

        processQueue(null);

        return axiosInstance(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError);
        clearClientSession();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
