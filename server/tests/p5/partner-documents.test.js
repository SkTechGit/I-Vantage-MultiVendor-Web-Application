import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/cloudinary.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    uploadPrivateDocument: vi.fn(async (file) => {
      const validPdf = file.mimetype === "application/pdf" && file.buffer.subarray(0, 4).toString("ascii") === "%PDF";
      if (!validPdf) {
        throw new Error("Invalid or spoofed private document signature.");
      }
      return {
        public_id: "ivc-private-partner-docs/test-document",
        resource_type: file.mimetype === "application/pdf" ? "raw" : "image",
        format: file.mimetype === "application/pdf" ? "pdf" : "jpg",
      };
    }),
    getSignedPrivateDocUrl: vi.fn(() => "https://private.example/signed-document"),
    deletePrivateDocument: vi.fn(async () => ({ result: "ok" })),
  };
});

import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import PartnerSuggestion from "../../src/modules/partner-pipeline/partnerSuggestion.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";

describe("Phase 5 private partner documents", () => {
  let consultant;
  let adminToken;
  let consultantToken;
  let suggestion;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    consultant = await User.create({
      name: "Partner Document Consultant",
      email: "partner-docs-consultant@example.com",
      phone: "9811200401",
      passwordHash: "hash",
      role: "consultant",
      status: "active",
    });
    consultantToken = generateAccessToken({
      id: consultant._id.toString(),
      email: consultant.email,
      role: "consultant",
      tokenVersion: 0,
    });
    const admin = await Auth.create({
      fullName: "Partner Document Admin",
      email: "partner-docs-admin@example.com",
      password: "Password@123!",
      role: "super_admin",
      status: "active",
      isActive: true,
    });
    adminToken = generateAccessToken({
      id: admin._id.toString(),
      email: admin.email,
      role: "super_admin",
      tokenVersion: 0,
    });
    suggestion = await PartnerSuggestion.create({
      companyName: "Private Document Workspace",
      contactName: "Asha Rao",
      phone: "9811200402",
      address: "10 Central Road",
      city: "Gurugram",
      area: "Cyber City",
      partnerType: "coworking_operator",
      referredBy: consultant._id,
    });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("uploads a signed private document, exposes safe metadata, and limits temporary URLs to admins", async () => {
    const upload = await request(app)
      .post(`/api/v1/partner-pipeline/admin/${suggestion._id}/documents`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .attach("file", Buffer.from("%PDF-1.7 private partner document"), {
        filename: "agreement.pdf",
        contentType: "application/pdf",
      });

    expect(upload.status).toBe(201);
    expect(upload.body.data).toMatchObject({ fileName: "agreement.pdf" });
    expect(upload.body.data).not.toHaveProperty("publicId");
    const stored = await PartnerSuggestion.findById(suggestion._id).lean();
    expect(stored.documents).toHaveLength(1);
    expect(stored.documents[0]).toMatchObject({
      publicId: "ivc-private-partner-docs/test-document",
      resourceType: "raw",
      format: "pdf",
    });

    const adminList = await request(app)
      .get("/api/v1/partner-pipeline/admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data[0].documents[0]).toMatchObject({
      _id: upload.body.data._id,
      fileName: "agreement.pdf",
    });
    expect(JSON.stringify(adminList.body)).not.toContain("ivc-private-partner-docs");

    const signedUrl = await request(app)
      .get(`/api/v1/partner-pipeline/admin/${suggestion._id}/documents/${upload.body.data._id}/url`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(signedUrl.status).toBe(200);
    expect(signedUrl.body.data).toEqual({
      url: "https://private.example/signed-document",
      expiresInSeconds: 300,
    });

    const consultantUrl = await request(app)
      .get(`/api/v1/partner-pipeline/admin/${suggestion._id}/documents/${upload.body.data._id}/url`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${consultantToken}`);
    expect(consultantUrl.status).toBe(403);

    const consultantList = await request(app)
      .get("/api/v1/partner-pipeline/me")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${consultantToken}`);
    expect(consultantList.status).toBe(200);
    expect(consultantList.body.data[0]).not.toHaveProperty("documents");
    expect(await AuditLog.countDocuments({ action: "partner_document_uploaded" })).toBe(1);
  });

  it("rejects spoofed document signatures and unauthenticated downloads", async () => {
    const invalidUpload = await request(app)
      .post(`/api/v1/partner-pipeline/admin/${suggestion._id}/documents`)
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .attach("file", Buffer.from("not a pdf"), {
        filename: "spoofed.pdf",
        contentType: "application/pdf",
      });
    expect(invalidUpload.status).toBe(400);

    const unauthenticated = await request(app)
      .get(`/api/v1/partner-pipeline/admin/${suggestion._id}/documents/507f1f77bcf86cd799439011/url`);
    expect(unauthenticated.status).toBe(401);
  });
});
