import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "../setup/testDb.js";
import Auth from "../../src/modules/auth/auth.model.js";
import Blog from "../../src/modules/blog/blog.model.js";
import BlogCategory from "../../src/modules/blog/blog-category.model.js";
import realtimeHub from "../../src/modules/realtime/realtime.hub.js";
import { generateAccessToken } from "../../src/utils/jwt.js";

describe("Blog Admin-Public Synchronization Suite", () => {
  let superAdmin;
  let adminToken;
  let category;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    realtimeHub.eventHistory = [];

    superAdmin = await Auth.create({
      fullName: "Editorial Super Admin",
      email: "editorial@ivantage.test",
      password: "Password@123",
      role: "super_admin",
      status: "active",
      isActive: true,
      tokenVersion: 0,
    });

    adminToken = generateAccessToken({
      id: superAdmin._id.toString(),
      email: superAdmin.email,
      role: "super_admin",
      tokenVersion: 0,
    });

    category = await BlogCategory.create({
      name: "Legal & Trademarks",
      slug: "legal-and-trademarks",
      sortOrder: 1,
      isActive: true,
    });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("synchronizes newly published articles between Admin CMS and Public APIs and emits safe public_blogs invalidation", async () => {
    const createRes = await request(app)
      .post("/api/v1/blogs/cms/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("x-portal", "admin")
      .send({
        title: "Secret Draft Before Publish",
        excerpt: "Draft excerpt summarizing upcoming launch details cleanly for internal editorial verification.",
        content: "<p>Detailed draft article content for startup founders reviewing pre-incorporation steps in India.</p>",
        coverImage: {
          url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
          alt: "Draft cover",
        },
        status: "draft",
        category: category._id.toString(),
      });

    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data._id;

    // Draft creation must NOT leak draft title/slug onto unauthenticated public_blogs stream
    const pollDraft = await request(app).get("/api/v1/realtime/poll?channels=public_blogs&since=0");
    expect(pollDraft.status).toBe(200);
    expect(pollDraft.body.events).toHaveLength(0);

    // Guest access to private admin "blogs" channel remains strictly rejected
    const pollPrivateBlogs = await request(app).get("/api/v1/realtime/poll?channels=blogs&since=0");
    expect(pollPrivateBlogs.status).toBe(401);

    // Public list should have 0 articles while only draft exists, and Admin CMS sees 1
    const [adminBefore, publicBefore] = await Promise.all([
      request(app)
        .get("/api/v1/blogs/cms/list")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("x-portal", "admin"),
      request(app).get("/api/v1/blogs"),
    ]);
    expect(adminBefore.body.data.total).toBe(1);
    expect(publicBefore.body.data.total).toBe(0);
    expect(publicBefore.headers["cache-control"]).toContain("no-store");

    // Publish the article via CMS
    const publishRes = await request(app)
      .patch(`/api/v1/blogs/cms/status/${createdId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .set("x-portal", "admin")
      .send({ status: "published" });
    expect(publishRes.status).toBe(200);

    // Public API and public_blogs realtime invalidation should immediately reflect published article
    const [publicAfter, pollPublished] = await Promise.all([
      request(app).get("/api/v1/blogs"),
      request(app).get("/api/v1/realtime/poll?channels=listings,public_blogs&since=0"),
    ]);

    expect(publicAfter.status).toBe(200);
    expect(publicAfter.body.data.total).toBe(1);
    expect(publicAfter.body.data.blogs[0].slug).toBe("secret-draft-before-publish");
    expect(pollPublished.status).toBe(200);
    expect(pollPublished.body.events.some((evt) => evt.channel === "public_blogs")).toBe(true);
    expect(JSON.stringify(pollPublished.body.events)).not.toContain("Secret Draft Before Publish");
  });

  it("auto-promotes due scheduled articles and filters nonexistent category slugs accurately", async () => {
    await Blog.create({
      title: "Scheduled Launch Guide",
      slug: "scheduled-launch-guide",
      excerpt: "Scheduled excerpt covering due timestamp promotion across admin and public listings.",
      content: "<p>Due scheduled article content automatically transitioning to published state cleanly.</p>",
      coverImage: {
        url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
      },
      status: "scheduled",
      scheduledAt: new Date(Date.now() - 60_000),
      author: superAdmin._id,
      authorRole: "super_admin",
      category: category._id,
    });

    const publicRes = await request(app).get("/api/v1/blogs");
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.total).toBe(1);
    expect(publicRes.body.data.blogs[0].slug).toBe("scheduled-launch-guide");

    const missingCategoryRes = await request(app).get("/api/v1/blogs?category=nonexistent-category");
    expect(missingCategoryRes.status).toBe(200);
    expect(missingCategoryRes.body.data.total).toBe(0);
    expect(missingCategoryRes.body.data.blogs).toEqual([]);
  });
});
