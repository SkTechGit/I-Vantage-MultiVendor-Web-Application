import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import app from "../../app.js";
import env from "../../src/config/env.config.js";

describe("i-VC feature flag", () => {
  const originalEnabled = env.ivc.enabled;

  afterAll(() => {
    env.ivc.enabled = originalEnabled;
  });

  it("fails closed for public, console, property, and partner APIs when disabled", async () => {
    env.ivc.enabled = false;
    const results = await Promise.all([
      request(app).get("/api/v1/consultants"),
      request(app).get("/api/v1/consultants/me/overview"),
      request(app).get("/api/v1/properties/admin"),
      request(app).get("/api/v1/partner-pipeline/admin"),
    ]);

    for (const response of results) {
      expect(response.status).toBe(503);
      expect(response.body.code).toBe("IVC_DISABLED");
    }
    env.ivc.enabled = originalEnabled;
  });
});
