import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDb, startTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import User from "../../src/modules/users/user.model.js";
import ConsultantResource from "../../src/modules/consultants/consultantResource.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { SCOPED_COOKIES } from "../../src/utils/cookie.js";

const cloudinaryMocks = vi.hoisted(() => ({
  uploadPrivateDocument: vi.fn(),
  getSignedPrivateDocUrl: vi.fn(),
  deletePrivateDocument: vi.fn(),
}));

vi.mock("../../src/utils/cloudinary.js", async (importOriginal) => ({
  ...(await importOriginal()),
  uploadPrivateDocument: cloudinaryMocks.uploadPrivateDocument,
  getSignedPrivateDocUrl: cloudinaryMocks.getSignedPrivateDocUrl,
  deletePrivateDocument: cloudinaryMocks.deletePrivateDocument,
}));

const { default: app } = await import("../../app.js");

describe("i-VC private consultant resources", () => {
  let consultant;
  let consultantToken;
  let adminToken;

  beforeAll(async () => startTestDb());
  afterAll(async () => stopTestDb());
  beforeEach(async () => {
    await clearTestDb();
    cloudinaryMocks.uploadPrivateDocument.mockReset().mockImplementation(async (file) => {
      if (file.buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
        throw new Error("Invalid or spoofed private document signature.");
      }
      return { public_id: "ivc-private-resources/operations-handbook", bytes: file.size };
    });
    cloudinaryMocks.getSignedPrivateDocUrl.mockReset().mockReturnValue("https://secure.example/signed.pdf");
    cloudinaryMocks.deletePrivateDocument.mockReset().mockResolvedValue({ result: "ok" });

    consultant = await User.create({
      name: "Resource Consultant",
      email: "resource-consultant@example.com",
      phone: "9811200500",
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
      fullName: "Resource Admin",
      email: "resource-admin@example.com",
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
  });

  it("uploads PDFs privately and only gives consultants short-lived signed links", async () => {
    const upload = await request(app)
      .post("/api/v1/consultants/admin/resources")
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .field("title", "Operations Handbook")
      .field("description", "Lead response and workspace operations.")
      .field("category", "operations")
      .attach("file", Buffer.from("%PDF-1.4\nprivate handbook"), {
        filename: "operations.pdf",
        contentType: "application/pdf",
      });

    expect(upload.status).toBe(201);
    expect(upload.body.data.title).toBe("Operations Handbook");
    expect(upload.body.data.publicId).toBeUndefined();
    expect(await ConsultantResource.countDocuments({ active: true })).toBe(1);

    const list = await request(app)
      .get("/api/v1/consultants/me/resources")
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${consultantToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toContain("operations-handbook");

    const signed = await request(app)
      .get(`/api/v1/consultants/me/resources/${upload.body.data._id}/url`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${consultantToken}`);
    expect(signed.status).toBe(200);
    expect(signed.body.data).toEqual({ url: "https://secure.example/signed.pdf", expiresInSeconds: 300 });
    expect(cloudinaryMocks.getSignedPrivateDocUrl).toHaveBeenCalledWith(
      "ivc-private-resources/operations-handbook", "raw", 300, "pdf"
    );

    const deactivated = await request(app)
      .delete(`/api/v1/consultants/admin/resources/${upload.body.data._id}`)
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`);
    expect(deactivated.status).toBe(200);
    const unavailable = await request(app)
      .get(`/api/v1/consultants/me/resources/${upload.body.data._id}/url`)
      .set("x-portal", "consultant")
      .set("Cookie", `${SCOPED_COOKIES.CONSULTANT_ACCESS}=${consultantToken}`);
    expect(unavailable.status).toBe(404);
  });

  it("rejects a PDF whose content does not match its declared type", async () => {
    const response = await request(app)
      .post("/api/v1/consultants/admin/resources")
      .set("x-portal", "admin")
      .set("Cookie", `${SCOPED_COOKIES.ADMIN_ACCESS}=${adminToken}`)
      .field("title", "Spoofed file")
      .attach("file", Buffer.from("not a pdf"), {
        filename: "spoofed.pdf",
        contentType: "application/pdf",
      });
    expect(response.status).toBe(400);
    expect(await ConsultantResource.countDocuments()).toBe(0);
  });
});
