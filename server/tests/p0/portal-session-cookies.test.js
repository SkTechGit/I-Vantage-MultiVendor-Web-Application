import { describe, it, expect, vi } from "vitest";
import {
  SCOPED_COOKIES,
  setAuthCookies,
  clearAuthCookies,
} from "../../src/utils/cookie.js";

function createMockRes() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };
}

describe("Portal Auth Session Cookies", () => {
  it.each([
    ["admin", "super_admin", SCOPED_COOKIES.ADMIN_ACCESS, SCOPED_COOKIES.ADMIN_REFRESH],
    ["vendor", "vendor", SCOPED_COOKIES.VENDOR_ACCESS, SCOPED_COOKIES.VENDOR_REFRESH],
    ["professional", "professional", SCOPED_COOKIES.PRO_ACCESS, SCOPED_COOKIES.PRO_REFRESH],
    ["consultant", "consultant", SCOPED_COOKIES.CONSULTANT_ACCESS, SCOPED_COOKIES.CONSULTANT_REFRESH],
  ])(
    "sets session-only (no maxAge/expires) httpOnly cookies for %s portal",
    (portal, role, accessCookieName, refreshCookieName) => {
      const res = createMockRes();
      setAuthCookies(res, "access-jwt", "refresh-jwt", role, portal);

      expect(res.cookie).toHaveBeenCalledTimes(2);
      const [accessCall, refreshCall] = res.cookie.mock.calls;

      expect(accessCall[0]).toBe(accessCookieName);
      expect(accessCall[1]).toBe("access-jwt");
      expect(accessCall[2].httpOnly).toBe(true);
      expect(accessCall[2].maxAge).toBeUndefined();
      expect(accessCall[2].expires).toBeUndefined();

      expect(refreshCall[0]).toBe(refreshCookieName);
      expect(refreshCall[1]).toBe("refresh-jwt");
      expect(refreshCall[2].httpOnly).toBe(true);
      expect(refreshCall[2].maxAge).toBeUndefined();
      expect(refreshCall[2].expires).toBeUndefined();
    }
  );

  it.each([
    ["admin", SCOPED_COOKIES.ADMIN_ACCESS, SCOPED_COOKIES.ADMIN_REFRESH],
    ["vendor", SCOPED_COOKIES.VENDOR_ACCESS, SCOPED_COOKIES.VENDOR_REFRESH],
    ["professional", SCOPED_COOKIES.PRO_ACCESS, SCOPED_COOKIES.PRO_REFRESH],
    ["consultant", SCOPED_COOKIES.CONSULTANT_ACCESS, SCOPED_COOKIES.CONSULTANT_REFRESH],
  ])(
    "clears scoped cookies cleanly on logout for %s portal",
    (portal, accessCookieName, refreshCookieName) => {
      const res = createMockRes();
      clearAuthCookies(res, portal);

      const clearedNames = res.clearCookie.mock.calls.map((c) => c[0]);
      expect(clearedNames).toContain(accessCookieName);
      expect(clearedNames).toContain(refreshCookieName);
      expect(clearedNames).toContain(SCOPED_COOKIES.GLOBAL_ACCESS);
      expect(clearedNames).toContain(SCOPED_COOKIES.GLOBAL_REFRESH);
    }
  );
});
