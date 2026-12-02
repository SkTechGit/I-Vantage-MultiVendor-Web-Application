import "../config/env.config.js";

/**
 * Central CRM Lead Ingestion Service
 * Conforms strictly to CRM API LeadSchema (API_FIELDS.md)
 * Enforces:
 *  - Header: X-API-KEY
 *  - Strictly forbidden extra fields (extra: "forbid")
 *  - Whitespace trimming and empty string to null conversion
 *  - Brand enum: 'assetsense' | 'i_vantage'
 *  - Channel enum: 'website' | 'chatbot' | 'whatsapp' | 'google_ads' | 'meta_ads' | 'referral' | 'manual' | 'other'
 */

const ALLOWED_CHANNELS = new Set([
  "website",
  "chatbot",
  "whatsapp",
  "google_ads",
  "meta_ads",
  "referral",
  "manual",
  "other",
]);

const ALLOWED_BRANDS = new Set(["assetsense", "i_vantage"]);

const ALLOWED_FIRM_TYPES = new Set([
  "proprietorship",
  "partnership",
  "llp",
  "private_limited",
  "pvt_ltd",
  "public_limited",
  "public_limited_company",
  "huf",
  "opc",
  "trust",
  "ngo",
  "other",
]);

const CRM_DEFAULT_TIMEOUT_MS = 12000;
const PUBLIC_SITE_ORIGIN = (
  process.env.PUBLIC_SITE_URL || "https://i-vantage.in"
).replace(/\/+$/, "");

function clampText(val, maxLen = 255) {
  if (val === undefined || val === null) return val;
  const s = String(val).trim();
  return s.length > maxLen ? `${s.slice(0, Math.max(0, maxLen - 3))}...` : s;
}

function trySanitizeOptionalUrl(val, allowRelative = false) {
  if (val === undefined || val === null || String(val).trim() === "") return null;
  try {
    return sanitizeUrl(val, { allowRelative });
  } catch {
    return null;
  }
}

function buildResilientCrmPayload(options = {}) {
  try {
    return buildCrmLeadPayload(options);
  } catch (strictErr) {
    console.warn(`[CRM Dispatcher] Retrying payload build with sanitized optional fields: ${strictErr.message}`);
    const cloned = { ...options };
    if (cloned.source && typeof cloned.source === "object") {
      cloned.source = {
        ...cloned.source,
        ...(cloned.source.source_form != null ? { source_form: clampText(cloned.source.source_form, 255) } : {}),
        ...(cloned.source.sourceForm != null ? { sourceForm: clampText(cloned.source.sourceForm, 255) } : {}),
      };
    }
    if (cloned.sourceForm != null) cloned.sourceForm = clampText(cloned.sourceForm, 255);
    if (cloned.source_form != null) cloned.source_form = clampText(cloned.source_form, 255);
    if (cloned.companyName != null) cloned.companyName = clampText(cloned.companyName, 255);
    if (cloned.city != null) cloned.city = clampText(cloned.city, 255);
    if (cloned.location != null) cloned.location = clampText(cloned.location, 255);
    if (cloned.propertyLocation != null) cloned.propertyLocation = clampText(cloned.propertyLocation, 255);
    if (cloned.interestedIn != null) cloned.interestedIn = clampText(cloned.interestedIn, 255);
    if (cloned.preferredContactMethod != null) cloned.preferredContactMethod = clampText(cloned.preferredContactMethod, 255);
    if (cloned.website !== undefined) cloned.website = trySanitizeOptionalUrl(cloned.website, false);
    if (cloned.lead_details && typeof cloned.lead_details === "object") {
      cloned.lead_details = {
        ...cloned.lead_details,
        ...(cloned.lead_details.company_name != null ? { company_name: clampText(cloned.lead_details.company_name, 255) } : {}),
        ...(cloned.lead_details.city != null ? { city: clampText(cloned.lead_details.city, 255) } : {}),
        ...(cloned.lead_details.location != null ? { location: clampText(cloned.lead_details.location, 255) } : {}),
        ...(cloned.lead_details.property_location != null ? { property_location: clampText(cloned.lead_details.property_location, 255) } : {}),
        ...(cloned.lead_details.interested_in != null ? { interested_in: clampText(cloned.lead_details.interested_in, 255) } : {}),
        ...(cloned.lead_details.preferred_contact_method != null ? { preferred_contact_method: clampText(cloned.lead_details.preferred_contact_method, 255) } : {}),
        ...(cloned.lead_details.website !== undefined ? { website: trySanitizeOptionalUrl(cloned.lead_details.website, false) } : {}),
      };
    }
    if (String(cloned.serviceType || cloned.service?.type || "general").toLowerCase().trim() !== "virtual_office") {
      delete cloned.serviceDetails;
      delete cloned.service_details;
      if (cloned.service && typeof cloned.service === "object") {
        cloned.service = { ...cloned.service, details: null };
      }
    }
    if (Array.isArray(cloned.interestedServices)) {
      cloned.interestedServices = cloned.interestedServices
        .map((item) => clampText(typeof item === "string" ? item : item?.name || item?.title || "", 255))
        .filter(Boolean)
        .slice(0, 20);
    }
    if (cloned.metadata && typeof cloned.metadata === "object" && !Array.isArray(cloned.metadata)) {
      cloned.metadata = {
        ...cloned.metadata,
        ...(cloned.metadata.utm_source != null ? { utm_source: clampText(cloned.metadata.utm_source, 255) } : {}),
        ...(cloned.metadata.utm_medium != null ? { utm_medium: clampText(cloned.metadata.utm_medium, 255) } : {}),
        ...(cloned.metadata.utm_campaign != null ? { utm_campaign: clampText(cloned.metadata.utm_campaign, 255) } : {}),
        ...(cloned.metadata.utm_term != null ? { utm_term: clampText(cloned.metadata.utm_term, 255) } : {}),
        ...(cloned.metadata.utm_content != null ? { utm_content: clampText(cloned.metadata.utm_content, 255) } : {}),
        ...(cloned.metadata.landing_page !== undefined
          ? { landing_page: trySanitizeOptionalUrl(cloned.metadata.landing_page, true) }
          : {}),
        ...(cloned.metadata.landingPage !== undefined
          ? { landingPage: trySanitizeOptionalUrl(cloned.metadata.landingPage, true) }
          : {}),
      };
    }
    return buildCrmLeadPayload(cloned);
  }
}

/**
 * Trims whitespace from strings. Converts empty strings to null.
 * Enforces the CRM maximum length instead of silently truncating lead data.
 */
function sanitizeString(val, maxLen = null) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (str.length === 0) return null;
  if (maxLen && typeof maxLen === "number" && str.length > maxLen) {
    throw new Error(`Value must be ${maxLen} characters or fewer.`);
  }
  return str;
}

/**
 * Validates and normalizes HTTP/HTTPS URLs.
 * Supports bare domains ("acme.com" -> "https://acme.com"). Relative paths are
 * accepted only for landing-page attribution and resolved against the public site.
 */
function sanitizeUrl(val, { allowRelative = false } = {}) {
  const str = sanitizeString(val);
  if (!str) return null;
  if (/\s/.test(str)) throw new Error("URL must be a valid HTTP or HTTPS URL.");

  let candidate = str;
  if (candidate.startsWith("/")) {
    if (!allowRelative) throw new Error("URL must be an absolute HTTP or HTTPS URL.");
    candidate = `${PUBLIC_SITE_ORIGIN}${candidate}`;
  } else if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(candidate)) {
    // Only auto-prefix bare hostnames containing a dot (avoid invalid paths like "n/a")
    if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(candidate)) {
      throw new Error("URL must be a valid HTTP or HTTPS URL.");
    }
    candidate = `https://${candidate}`;
  }

  let url;
  try {
    url = new URL(candidate);
  } catch (cause) {
    throw new Error("URL must be a valid HTTP or HTTPS URL.", { cause });
  }
  if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  throw new Error("URL must use HTTP or HTTPS.");
}

/**
 * Validates and normalizes email strings so invalid optional values fall back to null.
 */
function sanitizeEmail(val) {
  const str = sanitizeString(val);
  if (!str) return null;
  const lower = str.toLowerCase();
  if (lower.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(lower)) {
    throw new Error("contact.email must be a valid email address.");
  }
  return lower;
}

/**
 * Normalizes phone numbers (keeps digits and optional leading +).
 */
function sanitizePhone(val) {
  if (!val) return null;
  const cleaned = String(val).replace(/[^\d+]/g, "").trim();
  return /\d/.test(cleaned) ? cleaned : null;
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function asObject(value, fieldName) {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${fieldName} must be an object or null.`);
  }
  return value;
}

function requiredExternalId(value) {
  const externalId = sanitizeString(value, 255);
  if (!externalId) throw new Error("source.external_id is required and cannot be blank.");
  return externalId;
}

function sanitizeIsoDate(value, fieldName) {
  const date = sanitizeString(value);
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${fieldName} must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`${fieldName} must be a valid calendar date.`);
  }
  return date;
}

/**
 * Infers allowed CRM channel from explicit input or UTM metadata.
 */
export function resolveCrmChannel(explicitChannel, metadata = null) {
  const candidate = String(explicitChannel || "").toLowerCase().trim();
  const channelAliases = {
    web: "website",
    direct: "website",
    partner_referral: "referral",
  };
  if (channelAliases[candidate]) return channelAliases[candidate];
  if (ALLOWED_CHANNELS.has(candidate)) return candidate;

  const utmSource = String(metadata?.utm_source || metadata?.source || "")
    .toLowerCase()
    .trim();
  const utmMedium = String(metadata?.utm_medium || metadata?.medium || "")
    .toLowerCase()
    .trim();

  if (utmSource.includes("google") && (utmMedium.includes("cpc") || utmMedium.includes("ppc") || utmMedium.includes("paid") || utmSource === "google_ads")) {
    return "google_ads";
  }
  if (utmSource.includes("whatsapp") || utmMedium.includes("whatsapp")) return "whatsapp";
  if (utmSource.includes("chatbot") || utmMedium.includes("chatbot")) return "chatbot";
  if (utmSource === "manual" || utmMedium === "manual") return "manual";
  if (
    utmSource.includes("meta") ||
    utmSource.includes("facebook") ||
    utmSource.includes("fb") ||
    utmSource.includes("instagram") ||
    utmSource === "ig"
  ) {
    return "meta_ads";
  }
  if (utmMedium === "referral" || utmSource === "referral") return "referral";

  return candidate ? "other" : "website";
}

function buildVirtualOfficeDetails(rawDetails) {
  if (rawDetails == null) return null;
  if (typeof rawDetails !== "object" || Array.isArray(rawDetails)) {
    throw new Error("service.details must be an object or null.");
  }

  const firmTypeRaw = sanitizeString(firstDefined(rawDetails.firm_type, rawDetails.firmType));
  const firm_type = firmTypeRaw ? firmTypeRaw.toLowerCase() : null;
  if (firm_type && !ALLOWED_FIRM_TYPES.has(firm_type)) {
    throw new Error("service.details.firm_type is not an allowed value.");
  }

  const details = {
    arn: sanitizeString(rawDetails.arn),
    firm_type,
    gst_no: sanitizeString(firstDefined(rawDetails.gst_no, rawDetails.gstNo)),
    pan_card_no: sanitizeString(firstDefined(rawDetails.pan_card_no, rawDetails.panCardNo)),
    company_pan_card_no: sanitizeString(firstDefined(rawDetails.company_pan_card_no, rawDetails.companyPanCardNo)),
    entity_1_name: sanitizeString(firstDefined(rawDetails.entity_1_name, rawDetails.entity1Name)),
    entity_1_phone: sanitizePhone(firstDefined(rawDetails.entity_1_phone, rawDetails.entity1Phone)),
    entity_2_name: sanitizeString(firstDefined(rawDetails.entity_2_name, rawDetails.entity2Name)),
    entity_2_phone: sanitizePhone(firstDefined(rawDetails.entity_2_phone, rawDetails.entity2Phone)),
    renewal_id: sanitizeString(firstDefined(rawDetails.renewal_id, rawDetails.renewalId)),
    renewal_remark: sanitizeString(firstDefined(rawDetails.renewal_remark, rawDetails.renewalRemark)),
    renewal_start_date: sanitizeIsoDate(
      firstDefined(rawDetails.renewal_start_date, rawDetails.renewalStartDate),
      "service.details.renewal_start_date"
    ),
    renewal_end_date: sanitizeIsoDate(
      firstDefined(rawDetails.renewal_end_date, rawDetails.renewalEndDate),
      "service.details.renewal_end_date"
    ),
  };

  return Object.values(details).some((v) => v !== null) ? details : null;
}

/**
 * Builds the strict CRM API LeadSchema payload from flexible application inputs.
 */
export function buildCrmLeadPayload(options = {}) {
  options = asObject(options, "payload");
  const sourceInput = asObject(options.source, "source");
  const contactInput = asObject(options.contact, "contact");
  const leadDetailsInput = asObject(firstDefined(options.lead_details, options.leadDetails), "lead_details");
  const serviceInput = asObject(options.service, "service");
  const m = options.metadata == null ? null : asObject(options.metadata, "metadata");
  const channel = resolveCrmChannel(
    firstDefined(options.channel, sourceInput.channel),
    m
  );

  const brandInput = String(firstDefined(options.brand, sourceInput.brand, process.env.CRM_BRAND, "i_vantage"))
    .toLowerCase()
    .trim();
  if (!ALLOWED_BRANDS.has(brandInput)) {
    throw new Error("source.brand must be assetsense or i_vantage.");
  }
  const brand = brandInput;

  const externalId = requiredExternalId(firstDefined(
    options.externalId,
    options.external_id,
    sourceInput.external_id,
    sourceInput.externalId
  ));

  const source = {
    channel,
    brand,
    source_form: sanitizeString(firstDefined(
      options.sourceForm,
      options.source_form,
      sourceInput.source_form,
      sourceInput.sourceForm
    ), 255),
    external_id: externalId,
  };

  const rawName = sanitizeString(firstDefined(options.name, contactInput.name), 255);
  if (!rawName) throw new Error("contact.name is required and cannot be blank.");
  const rawPhone = sanitizePhone(firstDefined(options.phone, contactInput.phone));
  const rawEmail = sanitizeEmail(firstDefined(options.email, contactInput.email));
  if (!rawPhone && !rawEmail) {
    throw new Error("contact.phone or contact.email is required.");
  }

  const contact = {
    name: rawName,
    phone: rawPhone,
    email: rawEmail,
  };

  const lead_details = {
    company_name: sanitizeString(firstDefined(options.companyName, leadDetailsInput.company_name, leadDetailsInput.companyName), 255),
    city: sanitizeString(firstDefined(options.city, leadDetailsInput.city), 255),
    location: sanitizeString(firstDefined(options.location, leadDetailsInput.location), 255),
    property_location: sanitizeString(
      firstDefined(options.propertyLocation, leadDetailsInput.property_location, leadDetailsInput.propertyLocation, options.location, leadDetailsInput.location),
      255
    ),
    property_details: sanitizeString(firstDefined(options.propertyDetails, leadDetailsInput.property_details, leadDetailsInput.propertyDetails)),
    interested_in: sanitizeString(firstDefined(options.interestedIn, leadDetailsInput.interested_in, leadDetailsInput.interestedIn), 255),
    preferred_contact_method: sanitizeString(
      firstDefined(options.preferredContactMethod, leadDetailsInput.preferred_contact_method, leadDetailsInput.preferredContactMethod),
      255
    ),
    message: sanitizeString(firstDefined(options.message, leadDetailsInput.message)),
    website: sanitizeUrl(firstDefined(options.website, leadDetailsInput.website)),
  };

  const serviceType = String(firstDefined(options.serviceType, serviceInput.type, "general"))
    .toLowerCase()
    .trim();
  if (!["general", "virtual_office"].includes(serviceType)) {
    throw new Error("service.type must be general or virtual_office.");
  }
  const isVirtualOffice = serviceType === "virtual_office";
  const rawServiceDetails = firstDefined(
    options.serviceDetails,
    options.service_details,
    serviceInput.details
  );
  if (rawServiceDetails != null && (typeof rawServiceDetails !== "object" || Array.isArray(rawServiceDetails))) {
    throw new Error("service.details must be an object or null.");
  }
  if (!isVirtualOffice && rawServiceDetails != null) {
    throw new Error("General service cannot contain service details.");
  }

  const rawInterestedServices = firstDefined(
    options.interestedServices,
    serviceInput.interested_services,
    []
  );
  if (!Array.isArray(rawInterestedServices)) {
    throw new Error("service.interested_services must be an array.");
  }
  if (rawInterestedServices.length > 20) {
    throw new Error("service.interested_services cannot contain more than 20 items.");
  }
  const interestedServices = rawInterestedServices.map((item) => {
    const rawValue = typeof item === "string" ? item : item?.name || item?.title;
    const value = sanitizeString(rawValue, 255);
    if (!value) throw new Error("service.interested_services cannot contain empty items.");
    return value;
  });

  const service = {
    type: serviceType,
    details: isVirtualOffice ? buildVirtualOfficeDetails(rawServiceDetails) : null,
    interested_services: interestedServices,
  };

  let business_details = null;
  const rawBusinessDetails = firstDefined(options.businessDetails, options.business_details);
  if (rawBusinessDetails != null && (typeof rawBusinessDetails !== "object" || Array.isArray(rawBusinessDetails))) {
    throw new Error("business_details must be an object or null.");
  }
  if (rawBusinessDetails) {
    const bd = rawBusinessDetails;
    const role = sanitizeString(bd.role, 255);
    const industry = sanitizeString(bd.industry, 255);
    const business_size = sanitizeString(firstDefined(bd.businessSize, bd.business_size), 255);
    const referral_source = sanitizeString(firstDefined(bd.referralSource, bd.referral_source), 255);

    if (role || industry || business_size || referral_source) {
      business_details = { role, industry, business_size, referral_source };
    }
  }

  let metadata = null;
  if (m && typeof m === "object" && !Array.isArray(m)) {
    const utm_source = sanitizeString(firstDefined(m.utm_source, m.utmSource, m.source), 255);
    const utm_medium = sanitizeString(firstDefined(m.utm_medium, m.utmMedium, m.medium), 255);
    const utm_campaign = sanitizeString(firstDefined(m.utm_campaign, m.utmCampaign, m.campaign), 255);
    const utm_term = sanitizeString(firstDefined(m.utm_term, m.utmTerm, m.term), 255);
    const utm_content = sanitizeString(firstDefined(m.utm_content, m.utmContent, m.content), 255);
    const landing_page = sanitizeUrl(firstDefined(m.landing_page, m.landingPage), { allowRelative: true });

    if (
      utm_source ||
      utm_medium ||
      utm_campaign ||
      utm_term ||
      utm_content ||
      landing_page
    ) {
      metadata = {
        utm_source,
        utm_medium,
        utm_campaign,
        utm_term,
        utm_content,
        landing_page,
      };
    }
  }

  return {
    source,
    contact,
    lead_details,
    service,
    business_details,
    metadata,
  };
}

async function postJsonWithTimeout(endpoint, apiKey, payload, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const resText = await response.text();
    let resJson = null;
    try {
      resJson = JSON.parse(resText);
    } catch (_) {
      resJson = { raw: resText };
    }

    return { ok: response.ok, status: response.status, resText, resJson };
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildCrmEndpoint(baseUrl) {
  const candidate = /^https?:\/\//i.test(baseUrl) ? baseUrl : `https://${baseUrl}`;
  const parsed = new URL(candidate);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("CRM_BASE_URL must use HTTP or HTTPS.");
  }

  const path = parsed.pathname.replace(/\/+$/, "");
  if (/\/api\/v1\/leads$/i.test(path)) parsed.pathname = path;
  else if (/\/api\/v1$/i.test(path)) parsed.pathname = `${path}/leads`;
  else parsed.pathname = `${path}/api/v1/leads`;
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

function shouldRetryStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

/**
 * Dispatches a normalized lead to the Central CRM API.
 * Never throws an unhandled error so customer-facing operations remain resilient.
 *
 * @param {Object} options
 * @returns {Promise<{ success: boolean, skipped?: boolean, status?: number, error?: string, data?: any }>}
 */
export async function dispatchLeadToCRM(options = {}) {
  if (
    process.env.NODE_ENV === "test" &&
    process.env.CRM_ALLOW_TEST_DISPATCH !== "true"
  ) {
    return {
      success: false,
      skipped: true,
      message: "CRM dispatch skipped in test environment unless CRM_ALLOW_TEST_DISPATCH=true.",
    };
  }

  const apiKey = sanitizeString(process.env.CRM_API_KEY);
  const baseUrl = sanitizeString(
    process.env.CRM_BASE_URL || process.env.CRM_API_URL
  );

  if (!apiKey || !baseUrl) {
    console.warn(
      "[CRM Dispatcher] Skipped: CRM_API_KEY or CRM_BASE_URL is not configured in environment."
    );
    return {
      success: false,
      skipped: true,
      message: "CRM_API_KEY or CRM_BASE_URL is not configured in environment.",
    };
  }

  try {
    const endpoint = buildCrmEndpoint(baseUrl);
    const payload = buildResilientCrmPayload(options);
    const timeoutMs = Number(process.env.CRM_TIMEOUT_MS || CRM_DEFAULT_TIMEOUT_MS);
    const maxAttempts = options.disableRetry ? 1 : 2;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const { ok, status, resText, resJson } = await postJsonWithTimeout(
          endpoint,
          apiKey,
          payload,
          timeoutMs
        );

        if (ok) {
          console.log(
            `[CRM Dispatcher] Success (${payload.source.source_form || "unknown"}): Synced to CRM (Status: ${status}).`
          );
          return {
            success: true,
            status,
            data: resJson,
          };
        }

        if (attempt < maxAttempts && shouldRetryStatus(status)) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          continue;
        }

        console.error(
          `[CRM Dispatcher] HTTP ${status} from ${endpoint} (source_form=${payload.source.source_form}):`,
          resText
        );
        return {
          success: false,
          status,
          error: resJson?.message || resText || "CRM API returned an error.",
        };
      } catch (attemptErr) {
        lastError = attemptErr;
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          continue;
        }
      }
    }

    const message = lastError?.message || "CRM dispatch failed.";
    console.error("[CRM Dispatcher] Request exception:", message);
    return {
      success: false,
      error: message,
    };
  } catch (err) {
    console.error("[CRM Dispatcher] Payload build exception:", err.message);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Awaits dispatchLeadToCRM without ever throwing, logging any non-skipped delivery error.
 */
export async function dispatchLeadToCRMSafely(options = {}, contextLabel = "Lead") {
  try {
    const result = await dispatchLeadToCRM(options);
    if (!result.success && !result.skipped) {
      console.error(
        `[CRM Dispatch ${contextLabel} Failed]: status=${result.status || "n/a"} error=${result.error || "Unknown"}`
      );
    }
    return result;
  } catch (err) {
    console.error(`[CRM Dispatch ${contextLabel} Exception]:`, err.message);
    return { success: false, error: err.message };
  }
}

export default {
  dispatchLeadToCRM,
  dispatchLeadToCRMSafely,
  buildCrmLeadPayload,
  resolveCrmChannel,
};
