import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import app from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./setup/testDb.js";
import {
  buildCrmLeadPayload,
  dispatchLeadToCRM,
  resolveCrmChannel,
} from "../src/services/crmLeadService.js";
import Service from "../src/modules/services/service.model.js";
import Lead from "../src/modules/leads/lead.model.js";
import Notification from "../src/modules/notifications/notification.model.js";
import ConsultantApplication from "../src/modules/consultants/consultantApplication.model.js";
import Category from "../src/modules/category/category.model.js";
import MarketplaceCategory from "../src/modules/marketplace-categories/category.model.js";
import Listing from "../src/modules/listings/listing.model.js";
import ProfessionalCategory from "../src/modules/professionals/professionals.category.model.js";
import ProfessionalProfile from "../src/modules/professionals/professionals.model.js";
import { PROFILE_STATUS } from "../src/modules/professionals/professionals.constants.js";
import ConsultantProfile from "../src/modules/consultants/consultantProfile.model.js";
import User from "../src/modules/users/user.model.js";
import { publicLeadSchema } from "../src/modules/marketplace-leads/lead.validation.js";

function createFetchMock(status = 201, body = { success: true, data: { lead_id: 101 } }) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }));
}

function getCapturedCrmCalls(fetchMock) {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url,
    headers: init.headers,
    payload: JSON.parse(init.body),
  }));
}

describe("Central CRM Lead Ingestion — All Website Forms", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    process.env.CRM_BASE_URL = "https://crm.assetsense.in";
    process.env.CRM_API_KEY = "test_crm_api_key_64_chars_minimum_check";
    process.env.CRM_BRAND = "i_vantage";
    process.env.CRM_ALLOW_TEST_DISPATCH = "true";
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.CRM_BASE_URL = originalEnv.CRM_BASE_URL;
    process.env.CRM_API_KEY = originalEnv.CRM_API_KEY;
    process.env.CRM_BRAND = originalEnv.CRM_BRAND;
    delete process.env.CRM_ALLOW_TEST_DISPATCH;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("Unit: buildCrmLeadPayload enforces LeadSchema keys, normalizes URLs, and infers channel", () => {
    const payload = buildCrmLeadPayload({
      sourceForm: "lead_form",
      externalId: "crm-test-lead-1",
      name: "  Aarav Mehta  ",
      phone: "+91 98765-43210",
      email: "AARAV@example.com",
      website: "www.acme.in",
      serviceType: "virtual_office",
      interestedServices: ["Virtual Office", "GST Registration"],
      metadata: {
        utm_source: "google",
        utm_medium: "cpc",
        landing_page: "/services",
      },
    });

    expect(Object.keys(payload).sort()).toEqual([
      "business_details",
      "contact",
      "lead_details",
      "metadata",
      "service",
      "source",
    ]);
    expect(payload.source.channel).toBe("google_ads");
    expect(payload.source.brand).toBe("i_vantage");
    expect(payload.source.external_id).toBe("crm-test-lead-1");
    expect(payload.contact).toEqual({
      name: "Aarav Mehta",
      phone: "+919876543210",
      email: "aarav@example.com",
    });
    expect(payload.lead_details.website).toBe("https://www.acme.in/");
    expect(payload.metadata.landing_page).toBe("https://i-vantage.in/services");
    expect(payload.service).toEqual({
      type: "virtual_office",
      details: null,
      interested_services: ["Virtual Office", "GST Registration"],
    });
    expect(resolveCrmChannel(undefined, { utm_source: "meta_ads" })).toBe("meta_ads");
    expect(resolveCrmChannel(undefined, { utm_medium: "chatbot" })).toBe("chatbot");
    expect(() => buildCrmLeadPayload({
      externalId: "crm-test-invalid-email",
      name: "Aarav Mehta",
      phone: "9876543210",
      email: "invalid-email",
    })).toThrow(/contact.email must be a valid email/);
  });

  it("maps the canonical nested schema and every Virtual Office detail without dropping fields", () => {
    const payload = buildCrmLeadPayload({
      source: {
        channel: "whatsapp",
        brand: "assetsense",
        source_form: "virtual_office_form",
        external_id: "asw-lead-2001",
      },
      contact: { name: "  Rajesh Sharma  ", email: "rajesh@example.com" },
      lead_details: {
        company_name: "Sharma Enterprise LLP",
        city: "Delhi",
        location: "Connaught Place",
        property_location: "12 Parliament Street",
        property_details: "Renewing a 10-seat virtual office package.",
        interested_in: "Virtual Office Renewal",
        preferred_contact_method: "email",
        message: "Please share renewal terms.",
        website: "sharma.example",
      },
      service: {
        type: "virtual_office",
        details: {
          arn: "GST-ARN-100",
          firm_type: "llp",
          gst_no: "07AAAAA0000A1Z5",
          pan_card_no: "ABCDE1234F",
          company_pan_card_no: "AABCS1234D",
          entity_1_name: "Rajesh Sharma",
          entity_1_phone: "+91 98765 43210",
          entity_2_name: "Mina Sharma",
          entity_2_phone: "9876543211",
          renewal_id: "renewal-100",
          renewal_remark: "Update billing contact.",
          renewal_start_date: "2026-12-01",
          renewal_end_date: "2027-11-30",
        },
        interested_services: ["GST registration", "Mail handling"],
      },
      business_details: {
        role: "Founder",
        industry: "Consulting",
        business_size: "11-50 employees",
        referral_source: "Partner referral",
      },
      metadata: {
        utm_source: "partner",
        utm_medium: "referral",
        utm_campaign: "virtual-office-renewal",
        utm_term: "registered office",
        utm_content: "renewal form",
        landing_page: "/virtual-office",
      },
    });

    expect(payload).toEqual({
      source: {
        channel: "whatsapp",
        brand: "assetsense",
        source_form: "virtual_office_form",
        external_id: "asw-lead-2001",
      },
      contact: { name: "Rajesh Sharma", phone: null, email: "rajesh@example.com" },
      lead_details: {
        company_name: "Sharma Enterprise LLP",
        city: "Delhi",
        location: "Connaught Place",
        property_location: "12 Parliament Street",
        property_details: "Renewing a 10-seat virtual office package.",
        interested_in: "Virtual Office Renewal",
        preferred_contact_method: "email",
        message: "Please share renewal terms.",
        website: "https://sharma.example/",
      },
      service: {
        type: "virtual_office",
        details: {
          arn: "GST-ARN-100",
          firm_type: "llp",
          gst_no: "07AAAAA0000A1Z5",
          pan_card_no: "ABCDE1234F",
          company_pan_card_no: "AABCS1234D",
          entity_1_name: "Rajesh Sharma",
          entity_1_phone: "+919876543210",
          entity_2_name: "Mina Sharma",
          entity_2_phone: "9876543211",
          renewal_id: "renewal-100",
          renewal_remark: "Update billing contact.",
          renewal_start_date: "2026-12-01",
          renewal_end_date: "2027-11-30",
        },
        interested_services: ["GST registration", "Mail handling"],
      },
      business_details: {
        role: "Founder",
        industry: "Consulting",
        business_size: "11-50 employees",
        referral_source: "Partner referral",
      },
      metadata: {
        utm_source: "partner",
        utm_medium: "referral",
        utm_campaign: "virtual-office-renewal",
        utm_term: "registered office",
        utm_content: "renewal form",
        landing_page: "https://i-vantage.in/virtual-office",
      },
    });
  });

  it("rejects missing identity/contact fields and schema-invalid enum, date, and service-list values", () => {
    expect(() => buildCrmLeadPayload({ name: "Asha", phone: "9876543210" }))
      .toThrow(/external_id is required/);
    expect(() => buildCrmLeadPayload({ externalId: "id-1", name: "Asha" }))
      .toThrow(/contact.phone or contact.email is required/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", channel: "bad-channel",
      serviceType: "general", interestedServices: [" "],
    })).toThrow(/empty items/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", serviceType: "virtual_office",
      serviceDetails: { firmType: "corporation" },
    })).toThrow(/firm_type is not an allowed value/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", serviceType: "virtual_office",
      serviceDetails: { renewal_start_date: "2026-02-30" },
    })).toThrow(/valid calendar date/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", interestedServices: Array(21).fill("Workspace"),
    })).toThrow(/more than 20 items/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", serviceType: "general", serviceDetails: {},
    })).toThrow(/General service cannot contain service details/);
    expect(() => buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", website: "/company",
    })).toThrow(/absolute HTTP or HTTPS/);
    expect(buildCrmLeadPayload({
      externalId: "id-1", name: "Asha", phone: "9876543210", channel: "unknown-channel",
    }).source.channel).toBe("other");
    expect(resolveCrmChannel("whatsapp", { utm_source: "google", utm_medium: "cpc" })).toBe("whatsapp");
  });

  it("normalizes a CRM base URL that already includes /api/v1", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;
    process.env.CRM_BASE_URL = "https://crm.assetsense.in/api/v1/";

    const result = await dispatchLeadToCRM({
      name: "Endpoint Test",
      phone: "9876543210",
      externalId: "endpoint-crm-lead-1",
    });

    expect(result.success).toBe(true);
    expect(getCapturedCrmCalls(fetchMock)[0].url).toBe("https://crm.assetsense.in/api/v1/leads");
  });

  it("accepts all CRM acquisition channels in the public marketplace API schema", () => {
    const base = { name: "Asha Mehta", phone: "9876543210" };
    for (const channel of ["website", "chatbot", "whatsapp", "google_ads", "meta_ads", "referral", "manual", "other"]) {
      expect(publicLeadSchema.safeParse({ ...base, channel }).success).toBe(true);
    }
  });

  it("Unit: dispatchLeadToCRM retries once on HTTP 500 and never throws on CRM outage", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, text: async () => "Upstream Busy" })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ success: true, data: { lead_id: 202 } }),
      });
    global.fetch = fetchMock;

    const result = await dispatchLeadToCRM({
      name: "Retry Test",
      phone: "9876543210",
      sourceForm: "retry_check",
      externalId: "retry-crm-lead-1",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.success).toBe(true);
    expect(result.status).toBe(201);
    expect(getCapturedCrmCalls(fetchMock).map((call) => call.payload.source.external_id))
      .toEqual(["retry-crm-lead-1", "retry-crm-lead-1"]);
  });

  it("does not retry a 409 idempotency conflict", async () => {
    const fetchMock = createFetchMock(409, { message: "External ID already exists with different payload." });
    global.fetch = fetchMock;

    const result = await dispatchLeadToCRM({
      name: "Conflict Test",
      phone: "9876543210",
      externalId: "conflict-crm-lead-1",
    });

    expect(result).toMatchObject({ success: false, status: 409 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("POST /api/v1/leads: accepts empty businessSize='', missing General Enquiry service doc, ContactForm, and ListYourSpaceView", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    // 1. Hero / Services LeadForm WITHOUT "General Enquiry" seeded in DB and WITH businessSize: ""
    const leadFormRes = await request(app).post("/api/v1/leads").send({
      fullName: "Riya Kapoor",
      email: "riya@example.com",
      mobile: "9811122334",
      companyWebsite: "riyaventures.in",
      businessSize: "",
      role: "",
      industry: "",
      hearAboutUs: "",
      location: "Gurugram",
      services: [],
      message: "Looking for 12 coworking seats in Sohna Road.",
      sourceForm: "website_vip_tour_lead_form",
      channel: "meta_ads",
      metadata: {
        utm_source: "meta_ads",
        utm_campaign: "gurugram_vip",
        landing_page: "https://i-vantage.in/",
      },
    });
    expect(leadFormRes.status).toBe(201);

    // 2. ContactForm for Virtual Office
    const contactRes = await request(app).post("/api/v1/leads").send({
      fullName: "Vikram Seth",
      email: "vikram@example.com",
      mobile: "+91 98222 33445",
      services: [],
      location: "Gurgaon - Welldone Tech Park",
      city: "Gurugram",
      preferredContactMethod: "phone",
      interestedIn: "Virtual Office",
      interestedServiceNames: ["Virtual Office"],
      serviceType: "virtual_office",
      sourceForm: "contact_page_form",
      message: "Requirement: Virtual Office\nPreferred Contact Method: Phone\nMessage: Need GST registration address.",
    });
    expect(contactRes.status).toBe(201);

    // 3. ListYourSpaceView partner onboarding form
    const spaceRes = await request(app).post("/api/v1/leads").send({
      fullName: "Ananya Verma",
      email: "ananya@spaceops.in",
      mobile: "9833344556",
      companyName: "WorkLoft Suites",
      city: "Noida",
      location: "Partner Onboarding: Noida - Sector 62",
      propertyLocation: "Plot 14, Sector 62, Noida",
      interestedIn: "Private Executive Cabins, Dedicated Desks",
      interestedServiceNames: ["Private Executive Cabins", "Dedicated Desks"],
      sourceForm: "list_your_space_partner_form",
      message: "Operator / Brand Name: WorkLoft Suites\nTotal Available Seats: 120",
    });
    expect(spaceRes.status).toBe(201);

    // 4. Inbound Webhook creates local lead + dispatches ONCE (no duplicate CRM post)
    const cat = await Category.create({ name: "Growth", slug: "growth" });
    await Service.create({
      category: cat._id,
      name: "General Enquiry",
      slug: "general-enquiry",
      shortDescription: "General",
    });

    const webhookRes = await request(app).post("/api/v1/leads/webhook").send({
      channel: "chatbot",
      name: "WhatsApp Lead",
      phone: "9844455667",
      email: "whatsapp.lead@example.com",
      message: "Need meeting room tomorrow",
    });
    expect(webhookRes.status).toBe(200);

    const crmCalls = getCapturedCrmCalls(fetchMock);
    expect(crmCalls).toHaveLength(4);
    expect(crmCalls[0].url).toBe("https://crm.assetsense.in/api/v1/leads");
    expect(crmCalls[0].headers["X-API-KEY"]).toBe("test_crm_api_key_64_chars_minimum_check");
    expect(crmCalls[0].payload.source).toMatchObject({
      channel: "meta_ads",
      brand: "i_vantage",
      source_form: "website_vip_tour_lead_form",
    });
    expect(crmCalls[0].payload.lead_details.website).toBe("https://riyaventures.in/");
    expect(crmCalls[1].payload.service.type).toBe("virtual_office");
    expect(crmCalls[1].payload.lead_details.preferred_contact_method).toBe("phone");
    expect(crmCalls[2].payload.lead_details).toMatchObject({
      company_name: "WorkLoft Suites",
      city: "Noida",
      property_location: "Plot 14, Sector 62, Noida",
    });
    expect(crmCalls[3].payload.source.channel).toBe("chatbot");
    expect(crmCalls[3].payload.source.external_id).toBe(webhookRes.body.data.localLeadId);
  });

  it("POST /api/v1/marketplace-leads: dispatches listing enquiry & consultant profile assistance with city & metadata", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const mCat = await MarketplaceCategory.create({
      name: "Coworking Seat",
      slug: "coworking-seat",
      description: "Seats",
    });
    const listing = await Listing.create({
      title: "i-VANTAGE Welldone Tech Park",
      slug: "ivantage-welldone-tech-park",
      description: "Flagship hub",
      categoryId: mCat._id,
      location: { city: "gurugram", area: "Sector 48", address: "Welldone Tech Park" },
      pricing: { basePrice: 8000, unit: "per-seat" },
      status: "approved",
      isLive: true,
    });

    const listingLeadRes = await request(app).post("/api/v1/marketplace-leads").send({
      listingId: listing._id.toString(),
      name: "Neha Gupta",
      phone: "9855566778",
      email: "neha@corp.in",
      message: "Need 4 desks from Monday",
      channel: "whatsapp",
      city: "Gurugram",
      spaceLocation: "Sector 48",
      sourceForm: "marketplace_listing_enquiry_form",
      metadata: { landing_page: "https://i-vantage.in/gurugram/coworking-seat/ivantage-welldone-tech-park" },
    });
    expect(listingLeadRes.status).toBe(201);

    const consultantUser = await User.create({
      name: "Arjun Advisor",
      email: "arjun.advisor@i-vantage.in",
      phone: "9866677889",
      passwordHash: "hashed",
      role: "consultant",
      status: "active",
    });
    const cProfile = await ConsultantProfile.create({
      userId: consultantUser._id,
      slug: "arjun-advisor",
      fullName: "Arjun Advisor",
      headline: "Workspace Specialist",
      city: "Gurugram",
      status: PROFILE_STATUS.PUBLISHED,
      publicVisible: true,
    });

    const consultantLeadRes = await request(app).post("/api/v1/marketplace-leads").send({
      consultantId: cProfile._id.toString(),
      name: "Saurabh Jain",
      phone: "9877788990",
      message: "Need managed cabin options",
      channel: "chatbot",
      city: "Delhi",
      spaceLocation: "Connaught Place",
      sourceForm: "consultant_profile_enquiry_form",
    });
    expect(consultantLeadRes.status).toBe(201);

    const crmCalls = getCapturedCrmCalls(fetchMock);
    expect(crmCalls).toHaveLength(2);
    expect(crmCalls[0].payload.source.source_form).toBe("marketplace_listing_enquiry_form");
    expect(crmCalls[0].payload.source.channel).toBe("whatsapp");
    expect(crmCalls[0].payload.lead_details.city).toBe("gurugram");
    expect(crmCalls[0].payload.lead_details.location).toBe("Sector 48");
    expect(crmCalls[0].payload.lead_details.property_location).toBe("Welldone Tech Park, Sector 48, gurugram");
    expect(crmCalls[1].payload.source.source_form).toBe("consultant_profile_enquiry_form");
    expect(crmCalls[1].payload.source.channel).toBe("chatbot");
    expect(crmCalls[1].payload.lead_details).toMatchObject({
      city: "Delhi",
      location: "Connaught Place",
      property_location: "Connaught Place",
    });
  });

  it("POST /api/v1/leads/webhook: maps the canonical nested CRM schema field by field", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const response = await request(app).post("/api/v1/leads/webhook").send({
      source: {
        channel: "whatsapp",
        brand: "assetsense",
        source_form: "partner_virtual_office_form",
        external_id: "partner-lead-123",
      },
      contact: { name: "  Kavita Rao  ", email: "kavita@example.com", phone: "9876543210" },
      lead_details: {
        company_name: "Rao Consulting",
        city: "Pune",
        location: "Koregaon Park",
        property_location: "Business Bay, Tower 2",
        property_details: "Registered office for a 6-person team",
        interested_in: "Virtual Office",
        preferred_contact_method: "email",
        message: "Please share registration plans.",
        website: "rao-consulting.example",
      },
      service: {
        type: "virtual_office",
        details: { firm_type: "llp", gst_no: "27AAAAA0000A1Z5", renewal_start_date: "2026-12-01" },
        interested_services: ["GST registration", "Mail handling"],
      },
      business_details: { role: "Partner", industry: "Consulting", business_size: "1-10", referral_source: "Accountant" },
      metadata: {
        utm_source: "partner",
        utm_medium: "referral",
        utm_campaign: "vo-registration",
        utm_term: "registered office",
        utm_content: "partner form",
        landing_page: "https://i-vantage.in/virtual-office",
      },
    });

    expect(response.status).toBe(200);
    const calls = getCapturedCrmCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(calls[0].payload).toMatchObject({
      source: {
        channel: "whatsapp",
        brand: "assetsense",
        source_form: "partner_virtual_office_form",
        external_id: "partner-lead-123",
      },
      contact: { name: "Kavita Rao", email: "kavita@example.com", phone: "9876543210" },
      lead_details: {
        company_name: "Rao Consulting",
        city: "Pune",
        location: "Koregaon Park",
        property_location: "Business Bay, Tower 2",
        property_details: "Registered office for a 6-person team",
        interested_in: "Virtual Office",
        preferred_contact_method: "email",
        message: "Please share registration plans.",
        website: "https://rao-consulting.example/",
      },
      service: {
        type: "virtual_office",
        details: {
          firm_type: "llp",
          gst_no: "27AAAAA0000A1Z5",
          renewal_start_date: "2026-12-01",
        },
        interested_services: ["GST registration", "Mail handling"],
      },
      business_details: {
        role: "Partner",
        industry: "Consulting",
        business_size: "1-10",
        referral_source: "Accountant",
      },
      metadata: {
        utm_source: "partner",
        utm_medium: "referral",
        utm_campaign: "vo-registration",
        utm_term: "registered office",
        utm_content: "partner form",
        landing_page: "https://i-vantage.in/virtual-office",
      },
    });
  });

  it("POST /api/v1/leads/webhook: requires contact.name instead of inventing a fallback", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const response = await request(app).post("/api/v1/leads/webhook").send({
      phone: "9876543210",
      external_id: "name-required-check",
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("contact.name is required.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST /api/v1/leads/webhook: rejects a blank external ID before saving or dispatching", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const response = await request(app).post("/api/v1/leads/webhook").send({
      source: { external_id: "   " },
      contact: { name: "Asha Mehta", email: "asha@example.com", phone: "9876543210" },
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/source.external_id/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST /api/v1/professionals/:slug/enquiries, /newsletter/subscribe, /consultants/applications/start, and /auth/register all populate CRM", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const pCat = await ProfessionalCategory.create({
      slug: "chartered-accountant",
      name: "Chartered Accountants",
      label: "Chartered Accountant",
    });
    await ProfessionalProfile.create({
      categoryId: pCat._id,
      slug: "ca-rohit-sharma",
      fullName: "CA Rohit Sharma",
      headline: "Tax & GST Specialist",
      city: "Gurugram",
      contactEmail: "rohit.ca@example.com",
      status: PROFILE_STATUS.PUBLISHED,
    });

    // 1. Professional Consultation Form (supports frontend clientName/clientPhone/AUDIO aliases)
    const proRes = await request(app)
      .post("/api/v1/professionals/ca-rohit-sharma/enquiries")
      .send({
        clientName: "Manish Tiwari",
        clientEmail: "manish@startup.in",
        clientPhone: "9888899001",
        clientCompany: "StartFlow Labs",
        mode: "AUDIO",
        serviceTitle: "GST Advisory",
        preferredSlot: "AFTERNOON",
        message: "Need urgent assistance with GST notice reply.",
        sourceForm: "professional_consultation_form",
      });
    expect(proRes.status).toBe(201);

    // 2. Footer Newsletter Subscription
    const subRes = await request(app).post("/api/v1/newsletter/subscribe").send({
      email: "subscriber@corp.in",
      source: "footer",
      sourceForm: "footer_newsletter_form",
      metadata: { landing_page: "https://i-vantage.in/" },
    });
    expect(subRes.status).toBe(201);

    // 3. Consultant Application Start
    const appStartRes = await request(app).post("/api/v1/consultants/applications/start").send({
      fullName: "Kabir Malhotra",
      email: "kabir@advisor.in",
      phone: "9899900112",
      city: "Delhi",
      utm: { source: "google_ads", medium: "cpc", landing_page: "https://i-vantage.in/join-as-consultant" },
      sourceForm: "consultant_application_start",
    });
    expect(appStartRes.status).toBe(201);

    // 4. Partner / Vendor Signup
    const regRes = await request(app).post("/api/v1/auth/register").send({
      name: "Pooja Nair",
      email: "pooja@hubspace.in",
      phone: "9812345678",
      password: "Password@123!",
      businessName: "HubSpace Co",
      role: "vendor",
      sourceForm: "vendor_partner_signup_form",
    });
    expect(regRes.status).toBe(201);

    const crmCalls = getCapturedCrmCalls(fetchMock);
    expect(crmCalls).toHaveLength(4);
    expect(crmCalls.map((c) => c.payload.source.source_form)).toEqual([
      "professional_consultation_form",
      "footer_newsletter_form",
      "consultant_application_start",
      "vendor_partner_signup_form",
    ]);
    expect(crmCalls[0].payload.lead_details.company_name).toBe("StartFlow Labs");
    expect(crmCalls[1].payload.contact).toEqual({
      name: "Newsletter Subscriber",
      phone: null,
      email: "subscriber@corp.in",
    });
    expect(crmCalls[2].payload.source.channel).toBe("google_ads");
    expect(crmCalls[3].payload.lead_details.company_name).toBe("HubSpace Co");
  });

  it("newsletter, consultant application, and partner signup dispatch stable CRM identities", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const subscriberRes = await request(app).post("/api/v1/newsletter/subscribe").send({
      email: "subscriber-only@corp.in",
      source: "footer",
      sourceForm: "footer_newsletter_form",
      metadata: { landing_page: "https://i-vantage.in/" },
    });
    expect(subscriberRes.status).toBe(201);

    const consultantRes = await request(app).post("/api/v1/consultants/applications/start").send({
      fullName: "Kabir Malhotra",
      email: "kabir@advisor.in",
      phone: "9899900112",
      city: "Delhi",
      utm: { source: "google_ads", medium: "cpc", landing_page: "https://i-vantage.in/join-as-consultant" },
      sourceForm: "consultant_application_start",
    });
    expect(consultantRes.status).toBe(201);

    const signupRes = await request(app).post("/api/v1/auth/register").send({
      name: "Pooja Nair",
      email: "pooja@hubspace.in",
      phone: "9812345678",
      password: "Password@123!",
      businessName: "HubSpace Co",
      role: "vendor",
      sourceForm: "vendor_partner_signup_form",
    });
    expect(signupRes.status).toBe(201);

    const crmCalls = getCapturedCrmCalls(fetchMock);
    expect(crmCalls).toHaveLength(3);
    expect(crmCalls.map((call) => call.payload.source.source_form)).toEqual([
      "footer_newsletter_form",
      "consultant_application_start",
      "vendor_partner_signup_form",
    ]);
    expect(crmCalls.every((call) => Boolean(call.payload.source.external_id))).toBe(true);
    expect(crmCalls[0].payload.contact).toEqual({
      name: "Newsletter Subscriber",
      phone: null,
      email: "subscriber-only@corp.in",
    });
    expect(crmCalls[1].payload.source.channel).toBe("google_ads");
    expect(crmCalls[2].payload.lead_details.company_name).toBe("HubSpace Co");
  });

  it("Resilience: website form submissions still succeed (HTTP 201) if CRM API fails with 500 or network error", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });

    const res = await request(app).post("/api/v1/newsletter/subscribe").send({
      email: "resilient@corp.in",
      source: "footer",
    });
    expect(res.status).toBe(201);
  });

  it("Resilience: dispatchLeadToCRM still delivers when optional website/landing_page are malformed and ContactForm stays general_enquiry", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const leadRes = await request(app).post("/api/v1/leads").send({
      fullName: "Karan Contact",
      email: "karan@contact.in",
      mobile: "9811198111",
      companyWebsite: "not a valid url",
      services: [],
      location: "Gurgaon - Welldone Tech Park",
      city: "Gurugram",
      preferredContactMethod: "phone",
      interestedIn: "Virtual Office",
      interestedServiceNames: ["Virtual Office"],
      serviceType: "general",
      sourceForm: "contact_page_form",
      message: "Requirement: Virtual Office\nMessage: Please advise general business setup options.",
      metadata: { landing_page: "http://localhost:3000/contact" },
    });
    expect(leadRes.status).toBe(201);

    const calls = getCapturedCrmCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(calls[0].payload.source.source_form).toBe("contact_page_form");
    expect(calls[0].payload.service.type).toBe("general");
    expect(calls[0].payload.lead_details.interested_in).toBe("Virtual Office");
    expect(calls[0].payload.lead_details.website).toBeNull();
  });

  it("Join-As-Consultant (/join-as-consultant): stores application + qualification + Lead + Notification + CRM on create and update", async () => {
    const fetchMock = createFetchMock(201);
    global.fetch = fetchMock;

    const joinPayload = {
      fullName: "Priya Sharma",
      email: "priya.join@example.com",
      phone: "9876543219",
      city: "Gurugram",
      utm: { source: "meta_ads", campaign: "ivc_join", landing_page: "https://i-vantage.in/join-as-consultant" },
      qualification: {
        education: "Graduate",
        graduationYear: "2022",
        currentStatus: "Working Professional",
        experience: "1–3 years",
        commissionComfortable: "yes",
        openToTravel: "yes",
        motivation: "Want to build commercial leasing advisory career",
        consentAccepted: true,
      },
      sourceForm: "join_as_consultant",
      channel: "meta_ads",
    };

    const res1 = await request(app).post("/api/v1/consultants/applications/start").send(joinPayload);
    expect(res1.status).toBe(201);
    expect(res1.body.refNo).toMatch(/^IVC-\d{4}-\d{6}$/);

    const savedApp = await ConsultantApplication.findById(res1.body.applicationId).lean();
    expect(savedApp.applicationSource).toBe("join_as_consultant");
    expect(savedApp.steps.step1.education).toBe("Graduate");
    expect(savedApp.steps.step2.experienceBand).toBe("1–3 years");
    expect(savedApp.steps.step3.commissionComfortable).toBe("yes");
    expect(savedApp.utm.landing_page).toBe("https://i-vantage.in/join-as-consultant");

    const storedLead = await Lead.findOne({ email: "priya.join@example.com" }).lean();
    expect(storedLead).toBeTruthy();
    expect(storedLead.message).toContain("Education: Graduate");

    const adminNotif = await Notification.findOne({ audience: "admin", "metadata.applicationId": res1.body.applicationId }).lean();
    expect(adminNotif).toBeTruthy();

    // Resubmitting / updating the form updates qualification answers and dispatches to CRM again
    const res2 = await request(app).post("/api/v1/consultants/applications/start").send({
      ...joinPayload,
      qualification: { ...joinPayload.qualification, experience: "3–5 years" },
    });
    expect(res2.status).toBe(200);
    expect(res2.body.status).toBe("existing_resumed");

    const updatedApp = await ConsultantApplication.findById(res1.body.applicationId).lean();
    expect(updatedApp.steps.step2.experienceBand).toBe("3–5 years");

    const crmCalls = getCapturedCrmCalls(fetchMock);
    expect(crmCalls).toHaveLength(2);
    expect(crmCalls[0].payload.source.source_form).toBe("join_as_consultant");
    expect(crmCalls[0].payload.source.channel).toBe("meta_ads");
    expect(crmCalls[0].payload.metadata.landing_page).toBe("https://i-vantage.in/join-as-consultant");
    expect(crmCalls[1].payload.source.external_id).not.toBe(crmCalls[0].payload.source.external_id);
  });
});
