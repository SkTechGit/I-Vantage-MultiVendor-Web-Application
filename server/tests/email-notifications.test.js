import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const emailCapture = vi.hoisted(() => ({
  messages: [],
  sendMail: vi.fn(async (message) => {
    emailCapture.messages.push(message);
    return {
      messageId: `mock-${emailCapture.messages.length}`,
      accepted: Array.isArray(message.to) ? message.to : [message.to],
      rejected: [],
    };
  }),
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: emailCapture.sendMail })),
  },
}));

import app from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./setup/testDb.js";
import Auth from "../src/modules/auth/auth.model.js";
import Listing from "../src/modules/listings/listing.model.js";
import MarketplaceCategory from "../src/modules/marketplace-categories/category.model.js";
import {
  getSuperAdminEmails,
  sendEmail,
  sendGeneralEnquiryNotification,
  sendNewsletterAdminAlert,
} from "../src/utils/email.js";

const originalEnv = {
  smtpHost: process.env.SMTP_HOST,
  smtpPort: process.env.SMTP_PORT,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
  leadNotificationEmail: process.env.LEAD_NOTIFICATION_EMAIL,
  testDelivery: process.env.EMAIL_TEST_DELIVERY,
};

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

describe("Single-mailbox form notifications", () => {
  let category;
  let listing;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    emailCapture.messages.length = 0;
    emailCapture.sendMail.mockReset();
    emailCapture.sendMail.mockImplementation(async (message) => {
      emailCapture.messages.push(message);
      return {
        messageId: `mock-${emailCapture.messages.length}`,
        accepted: Array.isArray(message.to) ? message.to : [message.to],
        rejected: [],
      };
    });

    process.env.SMTP_HOST = "smtp.mock.invalid";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "info@i-vantage.in";
    process.env.SMTP_PASS = "mock-only-not-a-real-credential";
    process.env.SMTP_FROM = '"i-VANTAGE" <info@i-vantage.in>';
    process.env.EMAIL_TEST_DELIVERY = "true";
    process.env.LEAD_NOTIFICATION_EMAIL = "first@example.test,second@example.test,third@example.test";

    category = await MarketplaceCategory.create({
      name: "Email Test Workspace",
      slug: "email-test-workspace",
      isActive: true,
    });
    listing = await Listing.create({
      title: "Email Test Listing",
      slug: "email-test-listing",
      categoryId: category._id,
      status: "approved",
      isLive: true,
      location: { address: "One Street", area: "Central", city: "gurugram" },
      pricing: { basePrice: 5000 },
      description: "Test listing for mail routing.",
      capacity: 4,
    });
  });

  afterAll(async () => {
    restoreEnv("SMTP_HOST", originalEnv.smtpHost);
    restoreEnv("SMTP_PORT", originalEnv.smtpPort);
    restoreEnv("SMTP_USER", originalEnv.smtpUser);
    restoreEnv("SMTP_PASS", originalEnv.smtpPass);
    restoreEnv("SMTP_FROM", originalEnv.smtpFrom);
    restoreEnv("LEAD_NOTIFICATION_EMAIL", originalEnv.leadNotificationEmail);
    restoreEnv("EMAIL_TEST_DELIVERY", originalEnv.testDelivery);
    await stopTestDb();
  });

  it("ignores configured recipient lists and database admin accounts", async () => {
    await Auth.collection.insertMany(
      Array.from({ length: 250 }, (_, index) => ({
        fullName: `Legacy Admin ${index}`,
        email: `legacy-admin-${index}@example.test`,
        role: "super_admin",
        status: "active",
        password: "unused-test-hash",
      }))
    );

    await expect(getSuperAdminEmails()).resolves.toEqual(["info@i-vantage.in"]);
  });

  it("sends a marketplace enquiry to its client and only one internal mailbox, not all admins", async () => {
    await Auth.collection.insertMany(
      Array.from({ length: 250 }, (_, index) => ({
        fullName: `Legacy Admin ${index}`,
        email: `legacy-admin-${index}@example.test`,
        role: "super_admin",
        status: "active",
        password: "unused-test-hash",
      }))
    );

    const response = await request(app).post("/api/v1/marketplace-leads").send({
      listingId: listing._id.toString(),
      name: "Test Enquirer",
      phone: "9811200100",
      email: "customer@example.test",
      message: "Please share workspace availability.",
    });
    expect(response.status).toBe(201);

    const deadline = Date.now() + 3000;
    while (emailCapture.messages.length < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    expect(emailCapture.messages).toHaveLength(2);
    expect(emailCapture.messages.map((message) => message.to).sort()).toEqual([
      "customer@example.test",
      "info@i-vantage.in",
    ]);
  });

  it("routes general enquiry notifications to the internal mailbox and reports mail acceptance", async () => {
    const result = await sendGeneralEnquiryNotification({
      fullName: "Form Test",
      email: "form-user@example.test",
      mobile: "9811200101",
      serviceName: "Workspace enquiry",
    });

    expect(result).toMatchObject({ clientSent: true, adminSent: true });
    expect(
      emailCapture.messages
        .flatMap((message) => Array.isArray(message.to) ? message.to : [message.to])
        .sort()
    ).toEqual([
      "form-user@example.test",
      "info@i-vantage.in",
    ]);
  });

  it("sends a deduplicated newsletter alert only to the internal mailbox", async () => {
    const first = await sendNewsletterAdminAlert({
      email: "newsletter-user@example.test",
      source: "footer",
      subscriberId: "subscriber-123",
    });
    const retry = await sendNewsletterAdminAlert({
      email: "newsletter-user@example.test",
      source: "footer",
      subscriberId: "subscriber-123",
    });

    expect(first.sent).toBe(true);
    expect(retry.deduplicated).toBe(true);
    expect(emailCapture.messages).toHaveLength(1);
    expect(emailCapture.messages[0].to).toBe("info@i-vantage.in");
  });

  it("does not connect to SMTP during tests unless a mocked transport is explicitly enabled", async () => {
    process.env.EMAIL_TEST_DELIVERY = "false";
    const result = await sendEmail({
      to: "info@i-vantage.in",
      subject: "Test-only transport guard",
      text: "This must never reach an SMTP server.",
    });

    expect(result.sent).toBe(false);
    expect(emailCapture.sendMail).not.toHaveBeenCalled();
    process.env.EMAIL_TEST_DELIVERY = "true";
  });

  it("blocks multi-recipient sends and reports provider rejection as a failed delivery", async () => {
    const fanout = await sendEmail({
      to: ["first@example.test", "second@example.test"],
      subject: "Blocked fan-out",
      text: "No mail should be sent.",
    });
    expect(fanout.sent).toBe(false);
    expect(emailCapture.sendMail).not.toHaveBeenCalled();

    emailCapture.sendMail.mockResolvedValueOnce({
      messageId: "rejected",
      accepted: [],
      rejected: ["info@i-vantage.in"],
    });
    const rejected = await sendEmail({
      to: "info@i-vantage.in",
      subject: "Rejected delivery",
      text: "Provider rejection must be visible.",
    });
    expect(rejected.sent).toBe(false);
    expect(rejected.error).toContain("did not accept");
  });
});
