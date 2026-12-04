import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./setup/testDb.js";
import Auth from "../src/modules/auth/auth.model.js";
import AuditLog from "../src/modules/auth/audit-log.model.js";
import { generateAccessToken } from "../src/utils/jwt.js";
import {
  convertAmountToIndianWords,
  dateToComparable,
  getRawNumericValue,
  isValidDateString,
  toDdMmYyyyDateString,
} from "../src/modules/document-generation/documentGeneration.validation.js";

const PDF_SAMPLE_BUFFER = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
const PNG_SAMPLE_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const originalWebhookUrl = process.env.DOCUMENT_GENERATION_WEBHOOK_URL;
const originalTimeoutMs = process.env.DOCUMENT_GENERATION_TIMEOUT_MS;

function restoreWebhookEnv() {
  if (originalWebhookUrl === undefined) {
    delete process.env.DOCUMENT_GENERATION_WEBHOOK_URL;
  } else {
    process.env.DOCUMENT_GENERATION_WEBHOOK_URL = originalWebhookUrl;
  }

  if (originalTimeoutMs === undefined) {
    delete process.env.DOCUMENT_GENERATION_TIMEOUT_MS;
  } else {
    process.env.DOCUMENT_GENERATION_TIMEOUT_MS = originalTimeoutMs;
  }
}

async function createUserWithRole(role, suffix = role) {
  const user = await Auth.create({
    fullName: `DocGen ${suffix}`,
    email: `docgen-${suffix}@example.test`,
    password: "DocGen!Test1234",
    role,
    status: "active",
    isActive: true,
  });

  const token = generateAccessToken({
    id: user._id,
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion || 0,
  });

  return { user, authorization: `Bearer ${token}` };
}

function attachStandardFields(reqBuilder, overrides = {}) {
  const fields = {
    letter_date: "02-12-2026",
    client_person_name: "Aarav Mehta",
    proposed_company_name: "NexaDesk Technologies Pvt Ltd",
    entity_status: "Incorporated",
    entity_type: "Private Limited Company",
    tenure_period: "11",
    service_fee: "Rs. 10,000/-",
    service_fee_word: "Ten Thousand Rupees Only",
    start_date: "01/12/2026",
    end_date: "01/11/2027",
    auto_calc_end_date: "true",
    witness_1_name: "Priya Nair",
    witness_2_name: "Rohan Kapoor",
    licensor_company_name: "Asset Sense Private Limited",
    gen_leave_license: "Yes",
    gen_client_undertaking: "No",
    gen_noc: "Yes",
    ...overrides,
  };

  for (const [key, val] of Object.entries(fields)) {
    if (val !== undefined) {
      reqBuilder.field(key, String(val));
    }
  }
  return reqBuilder;
}

describe("Document Generation Module — Parity, RBAC, Validation & n8n Proxy", () => {
  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    process.env.DOCUMENT_GENERATION_WEBHOOK_URL =
      "https://mock-n8n.internal.test/webhook/doc-gen";
    process.env.DOCUMENT_GENERATION_TIMEOUT_MS = "10000";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    restoreWebhookEnv();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  describe("Date & Indian Currency Word Conversion Parity", () => {
    it("validates calendar dates including leap years without timezone shifts", () => {
      expect(isValidDateString("29-02-2024")).toBe(true);
      expect(isValidDateString("29/02/2024")).toBe(true);
      expect(isValidDateString("29-02-2025")).toBe(false);
      expect(isValidDateString("31-04-2026")).toBe(false);
      expect(isValidDateString("not-a-date")).toBe(false);
    });

    it("normalizes supported date formats into DD-MM-YYYY and computes comparable strings", () => {
      expect(toDdMmYyyyDateString("05/12/2026")).toBe("05-12-2026");
      expect(toDdMmYyyyDateString("2026-12-05")).toBe("05-12-2026");
      expect(toDdMmYyyyDateString("05-12-2026")).toBe("05-12-2026");
      expect(dateToComparable("05/12/2026")).toBe("20261205");
    });

    it("extracts numeric service fee and converts Indian numbering amounts accurately", () => {
      expect(getRawNumericValue("Rs. 10,000/-")).toBe(10000);
      expect(getRawNumericValue("Rs. 1,23,456.50/-")).toBe(123456.5);
      expect(convertAmountToIndianWords("Rs. 10,000/-")).toBe(
        "Ten Thousand Rupees Only"
      );
      expect(convertAmountToIndianWords("Rs. 1,23,456.50/-")).toBe(
        "One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees and Fifty Paise Only"
      );
      expect(convertAmountToIndianWords("Rs. 1/-")).toBe("One Rupee Only");
      expect(convertAmountToIndianWords("Rs. 1,00,00,000/-")).toBe(
        "One Crore Rupees Only"
      );
      expect(convertAmountToIndianWords("0")).toBe("Zero Rupees Only");
    });
  });

  describe("Super Admin Authorization & Access Control", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app)
        .post("/api/v1/document-generation/submit")
        .send({});

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("rejects non-super-admin authenticated roles with 403", async () => {
      const { authorization: userAuth } = await createUserWithRole("user");
      const { authorization: vendorAuth } = await createUserWithRole("vendor");

      const userReq = attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", userAuth)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "kyc.pdf",
        contentType: "application/pdf",
      });

      const vendorReq = attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", vendorAuth)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "kyc.pdf",
        contentType: "application/pdf",
      });

      const [userRes, vendorRes] = await Promise.all([userReq, vendorReq]);
      expect(userRes.status).toBe(403);
      expect(vendorRes.status).toBe(403);
    });
  });

  describe("Payload & File Security Validation", () => {
    it("rejects invalid date range (end_date earlier than start_date)", async () => {
      const { authorization } = await createUserWithRole("super_admin", "date");

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization),
        { start_date: "15-12-2026", end_date: "10-12-2026" }
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "id-proof.pdf",
        contentType: "application/pdf",
      });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/End date cannot be earlier/i);
    });

    it("rejects when no document generation option is selected (all 'No')", async () => {
      const { authorization } = await createUserWithRole("super_admin", "nodoc");

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization),
        {
          gen_leave_license: "No",
          gen_client_undertaking: "No",
          gen_noc: "No",
        }
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "id-proof.pdf",
        contentType: "application/pdf",
      });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/at least one document to generate/i);
    });

    it("rejects non-positive service_fee or missing supporting files", async () => {
      const { authorization } = await createUserWithRole("super_admin", "fee");

      const zeroFeeRes = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization),
        { service_fee: "Rs. 0/-" }
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "id-proof.pdf",
        contentType: "application/pdf",
      });
      expect(zeroFeeRes.status).toBe(400);

      const noFileRes = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      );
      expect(noFileRes.status).toBe(400);
      expect(noFileRes.body.message).toMatch(/At least one supporting document/i);
    });

    it("rejects spoofed file signatures disguised with a valid .pdf extension", async () => {
      const { authorization } = await createUserWithRole("super_admin", "spoof");
      const spoofedPayload = Buffer.from("<script>alert(1)</script>");

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      ).attach("user_documents", spoofedPayload, {
        filename: "malicious.pdf",
        contentType: "application/pdf",
      });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/security signature verification/i);
    });
  });

  describe("Outbound 17-Part FormData Contract & n8n Response Handling", () => {
    it("forwards exact 17-part multipart FormData in sequence, preserves optional empties, excludes auto_calc_end_date, and logs sanitized audit", async () => {
      const { authorization } = await createUserWithRole("super_admin", "ok");
      let capturedUrl = null;
      let capturedEntries = [];

      const fetchMock = vi.fn(async (url, init) => {
        capturedUrl = url;
        capturedEntries = Array.from(init.body.entries());
        return new Response(JSON.stringify({ status: "success", jobId: "n8n-42" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });
      vi.stubGlobal("fetch", fetchMock);

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization),
        {
          tenure_period: "",
          start_date: "",
          end_date: "",
          witness_1_name: "",
          witness_2_name: "",
        }
      )
        .attach("user_documents", PDF_SAMPLE_BUFFER, {
          filename: "Incorporation Cert.pdf",
          contentType: "application/pdf",
        })
        .attach("user_documents", PNG_SAMPLE_BUFFER, {
          filename: "pan_card.png",
          contentType: "image/png",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.fileCount).toBe(2);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(capturedUrl).toBe("https://mock-n8n.internal.test/webhook/doc-gen");

      const keys = capturedEntries.map(([key]) => key);
      expect(keys).toEqual([
        "letter_date",
        "client_person_name",
        "proposed_company_name",
        "entity_status",
        "entity_type",
        "tenure_period",
        "service_fee",
        "service_fee_word",
        "start_date",
        "end_date",
        "witness_1_name",
        "witness_2_name",
        "licensor_company_name",
        "gen_leave_license",
        "gen_client_undertaking",
        "gen_noc",
        "user_documents",
        "user_documents",
      ]);

      expect(keys).not.toContain("auto_calc_end_date");

      const scalarMap = Object.fromEntries(
        capturedEntries.slice(0, 16).map(([k, v]) => [k, v])
      );
      expect(scalarMap.service_fee).toBe("Rs. 10,000/-");
      expect(scalarMap.service_fee_word).toBe("Ten Thousand Rupees Only");
      expect(scalarMap.tenure_period).toBe("");
      expect(scalarMap.start_date).toBe("");
      expect(scalarMap.end_date).toBe("");
      expect(scalarMap.witness_1_name).toBe("");
      expect(scalarMap.gen_leave_license).toBe("Yes");
      expect(scalarMap.gen_client_undertaking).toBe("No");
      expect(scalarMap.gen_noc).toBe("Yes");

      const uploadedBlobs = capturedEntries.slice(16).map(([, value]) => value);
      expect(uploadedBlobs[0].name).toBe("Incorporation Cert.pdf");
      expect(uploadedBlobs[1].name).toBe("pan_card.png");

      const auditEntry = await AuditLog.findOne({
        action: "document_generation_submitted",
      }).lean();
      expect(auditEntry).toBeTruthy();
      expect(auditEntry.metadata.fileCount).toBe(2);
      expect(auditEntry.metadata.client_person_name).toBeUndefined();
      expect(auditEntry.metadata.webhookUrl).toBeUndefined();
    });

    it("supports plain-text and empty HTTP 200 workflow responses cleanly", async () => {
      const { authorization } = await createUserWithRole("super_admin", "text");

      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("Workflow accepted", { status: 200 }))
      );

      const textRes = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "doc1.pdf",
        contentType: "application/pdf",
      });

      expect(textRes.status).toBe(200);
      expect(textRes.body.data.workflowResponse).toBe("Workflow accepted");

      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("", { status: 200 }))
      );

      const emptyRes = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "doc2.pdf",
        contentType: "application/pdf",
      });

      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data.workflowResponse).toBeNull();
    });

    it("surfaces HTTP 200 workflow application-level failure payloads as 502 and logs failure", async () => {
      const { authorization } = await createUserWithRole("super_admin", "fail200");

      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              status: "failed",
              message: "Google Docs template missing",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
      );

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "doc.pdf",
        contentType: "application/pdf",
      });

      expect(res.status).toBe(502);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain("Google Docs template missing");

      const failAudit = await AuditLog.findOne({
        action: "document_generation_failed",
      }).lean();
      expect(failAudit).toBeTruthy();
      expect(failAudit.metadata.errorCode).toBe("WORKFLOW_PROCESSING_FAILED");
    });

    it("returns 503 without calling fetch when webhook env var is missing or placeholder", async () => {
      const { authorization } = await createUserWithRole("super_admin", "noenv");
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);
      delete process.env.DOCUMENT_GENERATION_WEBHOOK_URL;

      const res = await attachStandardFields(
        request(app)
          .post("/api/v1/document-generation/submit")
          .set("Authorization", authorization)
      ).attach("user_documents", PDF_SAMPLE_BUFFER, {
        filename: "doc.pdf",
        contentType: "application/pdf",
      });

      expect(res.status).toBe(503);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});
