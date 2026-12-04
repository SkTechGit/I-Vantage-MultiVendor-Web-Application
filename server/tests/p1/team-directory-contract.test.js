import request from "supertest";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const cloudinaryMock = vi.hoisted(() => ({
  uploadImage: vi.fn(async () => ({
    secure_url: "https://res.cloudinary.com/ivantage/image/upload/v1/team/saksham.jpg",
    public_id: "ivantage/team/saksham",
    width: 900,
    height: 1200,
    format: "jpg",
  })),
  deleteImage: vi.fn(async () => ({ result: "ok" })),
}));

vi.mock("../../src/utils/cloudinary.js", () => cloudinaryMock);

import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import AuditLog from "../../src/modules/auth/audit-log.model.js";
import TeamMember from "../../src/modules/team/team.model.js";
import { generateAccessToken } from "../../src/utils/jwt.js";

const adminHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
  "x-portal": "admin",
});

async function createPublishedProfile(overrides = {}) {
  const identity = overrides.name || "Aarav Mehta";
  return TeamMember.create({
    name: identity,
    slug: identity.toLowerCase().replace(/\s+/g, "-"),
    designation: "Team Member",
    status: "published",
    displayOrder: 0,
    profileImage: {
      url: "https://res.cloudinary.com/ivantage/image/upload/v1/team/profile.jpg",
      publicId: "ivantage/team/profile",
      altText: `${identity} profile photograph`,
      width: 900,
      height: 1200,
      format: "jpg",
    },
    ...overrides,
  });
}

describe("Team directory API contract", () => {
  let superAdmin;
  let adminToken;

  beforeAll(async () => {
    await startTestDb();
    await TeamMember.init();
  });

  beforeEach(async () => {
    await clearTestDb();
    cloudinaryMock.uploadImage.mockClear();
    cloudinaryMock.deleteImage.mockClear();

    superAdmin = await Auth.create({
      fullName: "Team CMS Admin",
      email: "team-cms-admin@i-vantage.test",
      password: "TeamCMS!Password123",
      role: "super_admin",
      status: "active",
      isActive: true,
    });
    adminToken = generateAccessToken({
      id: superAdmin._id.toString(),
      email: superAdmin.email,
      role: "super_admin",
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  describe("public directory", () => {
    it("returns an empty published directory using the TeamDirectory response shape", async () => {
      const response = await request(app).get("/api/v1/team");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: [] });
    });

    it("returns published profiles ordered by displayOrder and compatible with TeamDirectory", async () => {
      await createPublishedProfile({
        name: "Second Member",
        slug: "second-member",
        displayOrder: 2,
      });
      await createPublishedProfile({
        name: "First Member",
        slug: "first-member",
        displayOrder: 1,
        isFeatured: true,
        skills: ["Operations", "Client experience"],
        socialLinks: { linkedin: "https://www.linkedin.com/in/first-member" },
      });
      await TeamMember.create({
        name: "Unpublished Draft",
        slug: "unpublished-draft",
        status: "draft",
        displayOrder: 0,
      });

      const response = await request(app).get("/api/v1/team");

      expect(response.status).toBe(200);
      expect(response.body.data.map((member) => member.slug)).toEqual([
        "first-member",
        "second-member",
      ]);
      expect(response.body.data[0]).toMatchObject({
        name: "First Member",
        isFeatured: true,
        skills: ["Operations", "Client experience"],
        profileImage: {
          url: expect.stringContaining("f_auto,q_auto"),
          altText: "First Member profile photograph",
        },
        socialLinks: { linkedin: "https://www.linkedin.com/in/first-member" },
      });
    });

    it("does not expose email, internal notes, seed keys, or admin metadata", async () => {
      await createPublishedProfile({
        name: "Public Profile",
        slug: "public-profile",
        professionalEmail: "private-profile@i-vantage.test",
        seedKey: "internal-only-key",
        createdBy: superAdmin._id,
        updatedBy: superAdmin._id,
      });

      const response = await request(app).get("/api/v1/team");
      const serialized = JSON.stringify(response.body);

      expect(response.status).toBe(200);
      expect(serialized).not.toContain("private-profile@i-vantage.test");
      expect(serialized).not.toContain("internal-only-key");
      expect(response.body.data[0]).not.toHaveProperty("createdBy");
      expect(response.body.data[0]).not.toHaveProperty("updatedBy");
      expect(response.body.data[0]).not.toHaveProperty("status");
    });

    it("returns published profiles by slug and hides draft or archived profiles", async () => {
      await createPublishedProfile({ name: "Public Person", slug: "public-person" });
      await TeamMember.create({
        name: "Draft Person",
        slug: "draft-person",
        status: "draft",
      });
      await TeamMember.create({
        name: "Archived Person",
        slug: "archived-person",
        status: "archived",
      });

      const published = await request(app).get("/api/v1/team/public-person");
      const draft = await request(app).get("/api/v1/team/draft-person");
      const archived = await request(app).get("/api/v1/team/archived-person");

      expect(published.status).toBe(200);
      expect(published.body.data.slug).toBe("public-person");
      expect(draft.status).toBe(404);
      expect(archived.status).toBe(404);
    });
  });

  describe("admin profile management", () => {
    it("requires authentication for admin profile routes", async () => {
      const response = await request(app).get("/api/v1/admin/team");
      expect(response.status).toBe(401);
    });

    it("rejects authenticated non-super-admin users", async () => {
      const staff = await Auth.create({
        fullName: "Team CMS Staff",
        email: "team-cms-staff@i-vantage.test",
        password: "TeamCMS!Password123",
        role: "user",
        permissions: [],
        status: "active",
        isActive: true,
      });
      const staffToken = generateAccessToken({
        id: staff._id.toString(),
        email: staff.email,
        role: "user",
        tokenVersion: 0,
      });

      const response = await request(app)
        .get("/api/v1/admin/team")
        .set(adminHeaders(staffToken));

      expect(response.status).toBe(403);
    });

    it("lists draft, published, and archived profiles with management counts", async () => {
      await TeamMember.create({ name: "Draft Profile", status: "draft", professionalEmail: "draft@i-vantage.test" });
      await createPublishedProfile({ name: "Published Profile", slug: "published-profile" });
      await TeamMember.create({ name: "Archived Profile", status: "archived" });

      const response = await request(app)
        .get("/api/v1/admin/team")
        .set(adminHeaders(adminToken));
      const searchResponse = await request(app)
        .get("/api/v1/admin/team")
        .query({ q: "[" })
        .set(adminHeaders(adminToken));
      const draft = await TeamMember.findOne({ name: "Draft Profile" });
      const detailResponse = await request(app)
        .get(`/api/v1/admin/team/${draft._id}`)
        .set(adminHeaders(adminToken));

      expect(response.status).toBe(200);
      expect(response.body.data.members).toHaveLength(3);
      expect(response.body.data.stats).toMatchObject({
        total: 3,
        drafts: 1,
        published: 1,
        archived: 1,
        featured: 0,
      });
      expect(
        response.body.data.members.find((member) => member.name === "Draft Profile").professionalEmail
      ).toBe("draft@i-vantage.test");
      expect(searchResponse.status).toBe(200);
      expect(searchResponse.body.data.members).toHaveLength(0);
      expect(detailResponse.status).toBe(200);
      expect(detailResponse.body.data.professionalEmail).toBe("draft@i-vantage.test");
    });

    it("creates drafts and ignores client-supplied status and slug", async () => {
      const response = await request(app)
        .post("/api/v1/admin/team")
        .set(adminHeaders(adminToken))
        .send({
          name: "Maya Shah",
          designation: "Operations Lead",
          status: "published",
          slug: "client-forged-slug",
          isFeatured: true,
          profileImage: {
            altText: "Maya Shah portrait",
            focalPosition: { x: 42, y: 36 },
            url: "https://untrusted.example/photo.jpg",
            publicId: "forged",
          },
          socialLinks: { linkedin: "https://www.linkedin.com/in/maya-shah" },
        });

      expect(response.status).toBe(201);
      expect(response.body.data.status).toBe("draft");
      expect(response.body.data.slug).toBe("maya-shah");
      expect(response.body.data.isFeatured).toBe(true);
      expect(response.body.data.profileImage).toMatchObject({
        altText: "Maya Shah portrait",
        focalPosition: { x: 42, y: 36 },
        url: "",
        publicId: "",
      });
      expect(response.body.data.socialLinks.linkedin).toBe("https://www.linkedin.com/in/maya-shah");
      expect(await TeamMember.countDocuments({ status: "published" })).toBe(0);
      expect(await AuditLog.countDocuments({ action: "team_member_created" })).toBe(1);
    });

    it("updates editable profile fields without accepting state, slug, or uploaded URL overrides", async () => {
      const profile = await TeamMember.create({
        name: "Original Name",
        slug: "original-name",
        status: "draft",
      });

      const response = await request(app)
        .patch(`/api/v1/admin/team/${profile._id}`)
        .set(adminHeaders(adminToken))
        .send({
          name: "Updated Name",
          designation: "Studio Lead",
          status: "published",
          slug: "client-selected-slug",
          profileImage: { url: "https://untrusted.example/photo.jpg", publicId: "forged" },
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        name: "Updated Name",
        slug: "original-name",
        designation: "Studio Lead",
        status: "draft",
      });
      expect(response.body.data.profileImage.url).toBe("");
      expect(response.body.data.profileImage.publicId).toBe("");
    });

    it("rejects publishing unless name and a stored profile photograph are present", async () => {
      const incomplete = await TeamMember.create({ name: "", status: "draft" });
      const response = await request(app)
        .post(`/api/v1/admin/team/${incomplete._id}/publish`)
        .set(adminHeaders(adminToken));

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("TEAM_PROFILE_INCOMPLETE");
      expect((await TeamMember.findById(incomplete._id)).status).toBe("draft");
    });

    it("returns 409 when another published profile owns the generated slug", async () => {
      await createPublishedProfile({ name: "Duplicate Name", slug: "duplicate-name" });
      const duplicateDraft = await TeamMember.create({
        name: "Duplicate Name",
        slug: "",
        status: "draft",
        profileImage: {
          url: "https://res.cloudinary.com/ivantage/image/upload/v1/team/duplicate.jpg",
          publicId: "ivantage/team/duplicate",
        },
      });

      const response = await request(app)
        .post(`/api/v1/admin/team/${duplicateDraft._id}/publish`)
        .set(adminHeaders(adminToken));

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("DUPLICATE_TEAM_SLUG");
      expect((await TeamMember.findById(duplicateDraft._id)).status).toBe("draft");
    });

    it("uploads a verified photograph, publishes it, and returns it publicly", async () => {
      const draft = await TeamMember.create({
        name: "Saksham Agrawal",
        recognitionLabel: "DEVELOPED & MANAGED BY",
        status: "draft",
      });
      const validJpeg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
        0x49, 0x46, 0x00, 0x01, 0x00, 0x00,
      ]);

      const uploaded = await request(app)
        .post(`/api/v1/admin/team/${draft._id}/image`)
        .set(adminHeaders(adminToken))
        .field("altText", "Saksham Agrawal")
        .attach("photo", validJpeg, { filename: "saksham.jpg", contentType: "image/jpeg" });

      expect(uploaded.status).toBe(200);
      expect(uploaded.body.data.profileImage.publicId).toBe("ivantage/team/saksham");
      expect(cloudinaryMock.uploadImage).toHaveBeenCalledWith(
        expect.objectContaining({ mimetype: "image/jpeg" }),
        "ivantage/team",
        expect.objectContaining({ resource_type: "image" })
      );

      const published = await request(app)
        .post(`/api/v1/admin/team/${draft._id}/publish`)
        .set(adminHeaders(adminToken));
      expect(published.status).toBe(200);
      expect(published.body.data.status).toBe("published");

      const publicResponse = await request(app).get("/api/v1/team/saksham-agrawal");
      expect(publicResponse.status).toBe(200);
      expect(publicResponse.body.data.recognitionLabel).toBe("DEVELOPED & MANAGED BY");
    });

    it("rejects unsupported MIME types, spoofed file signatures, and images over 5 MB", async () => {
      const draft = await TeamMember.create({ name: "Upload Target", status: "draft" });
      const unsupported = await request(app)
        .post(`/api/v1/admin/team/${draft._id}/image`)
        .set(adminHeaders(adminToken))
        .attach("photo", Buffer.from("svg payload"), {
          filename: "profile.svg",
          contentType: "image/svg+xml",
        });
      const spoofed = await request(app)
        .post(`/api/v1/admin/team/${draft._id}/image`)
        .set(adminHeaders(adminToken))
        .attach("photo", Buffer.from("not a jpeg signature"), {
          filename: "spoofed.jpg",
          contentType: "image/jpeg",
        });
      const oversized = await request(app)
        .post(`/api/v1/admin/team/${draft._id}/image`)
        .set(adminHeaders(adminToken))
        .attach("photo", Buffer.alloc(5 * 1024 * 1024 + 1, 0xff), {
          filename: "large.jpg",
          contentType: "image/jpeg",
        });

      expect(unsupported.status).toBe(415);
      expect(spoofed.status).toBe(400);
      expect(oversized.status).toBe(413);
      expect(cloudinaryMock.uploadImage).not.toHaveBeenCalled();
    });

    it("unpublishes, archives, restores, and deletes with persisted state changes", async () => {
      const profile = await createPublishedProfile({
        name: "Lifecycle Person",
        slug: "lifecycle-person",
      });

      const unpublished = await request(app)
        .post(`/api/v1/admin/team/${profile._id}/unpublish`)
        .set(adminHeaders(adminToken));
      expect(unpublished.status).toBe(200);
      expect(unpublished.body.data.status).toBe("draft");
      expect((await request(app).get("/api/v1/team/lifecycle-person")).status).toBe(404);

      const archived = await request(app)
        .post(`/api/v1/admin/team/${profile._id}/archive`)
        .set(adminHeaders(adminToken));
      expect(archived.status).toBe(200);
      expect(archived.body.data.status).toBe("archived");

      const restored = await request(app)
        .post(`/api/v1/admin/team/${profile._id}/restore`)
        .set(adminHeaders(adminToken));
      expect(restored.status).toBe(200);
      expect(restored.body.data.status).toBe("draft");

      const deleted = await request(app)
        .delete(`/api/v1/admin/team/${profile._id}`)
        .set(adminHeaders(adminToken));
      expect(deleted.status).toBe(200);
      expect(await TeamMember.findById(profile._id)).toBeNull();
      expect(cloudinaryMock.deleteImage).toHaveBeenCalledWith("ivantage/team/profile");
    });

    it("reorders known IDs and rejects duplicate or unknown IDs", async () => {
      const first = await TeamMember.create({ name: "First Draft", status: "draft", displayOrder: 4 });
      const second = await TeamMember.create({ name: "Second Draft", status: "draft", displayOrder: 8 });

      const reordered = await request(app)
        .patch("/api/v1/admin/team/reorder")
        .set(adminHeaders(adminToken))
        .send({ ids: [String(second._id), String(first._id)] });
      const duplicate = await request(app)
        .patch("/api/v1/admin/team/reorder")
        .set(adminHeaders(adminToken))
        .send({ ids: [String(first._id), String(first._id)] });
      const unknown = await request(app)
        .patch("/api/v1/admin/team/reorder")
        .set(adminHeaders(adminToken))
        .send({ ids: [String(first._id), new mongoose.Types.ObjectId().toString()] });

      expect(reordered.status).toBe(200);
      expect(reordered.body.data.map((member) => member.id)).toEqual([
        String(second._id),
        String(first._id),
      ]);
      expect((await TeamMember.findById(second._id)).displayOrder).toBe(0);
      expect((await TeamMember.findById(first._id)).displayOrder).toBe(1);
      expect(duplicate.status).toBe(400);
      expect(unknown.status).toBe(400);
    });
  });
});
