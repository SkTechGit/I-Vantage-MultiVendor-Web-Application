import mongoose from "mongoose";
import env from "../../config/env.config.js";
import {
  getSuperAdminEmails,
  sendEmail,
  sendIdempotentEmail,
} from "../../utils/email.js";
import ApiError from "../../utils/ApiError.js";
import { dispatchLeadToCRMSafely } from "../../services/crmLeadService.js";
import Listing from "../listings/listing.model.js";
import { resolveEffectiveConsultantId } from "../listings/listingContact.service.js";
import User from "../users/user.model.js";
import { createNotification, publishNotification } from "../notifications/notification.service.js";
import realtimeHub from "../realtime/realtime.hub.js";
import LeadDedupeLock from "./leadDedupeLock.model.js";
import MarketplaceLead from "./lead.model.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function getBusinessHours() {
  const value = String(env.ivc?.businessHours || "Mon-Sat 10:00-19:00 IST");
  const match = value.match(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)-(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s+IST$/i);
  if (!match) throw new Error("BUSINESS_HOURS must use the format 'Mon-Sat 10:00-19:00 IST'.");
  const startDay = WEEKDAY[match[1][0].toUpperCase() + match[1].slice(1, 3).toLowerCase()];
  const endDay = WEEKDAY[match[2][0].toUpperCase() + match[2].slice(1, 3).toLowerCase()];
  const startMinute = Number(match[3]) * 60 + Number(match[4]);
  const endMinute = Number(match[5]) * 60 + Number(match[6]);
  if (startMinute < 0 || startMinute >= endMinute || endMinute > 24 * 60) {
    throw new Error("BUSINESS_HOURS must define a valid daily time range.");
  }
  return { startDay, endDay, startMinute, endMinute };
}

function isBusinessDay(day, { startDay, endDay }) {
  return startDay <= endDay
    ? day >= startDay && day <= endDay
    : day >= startDay || day <= endDay;
}

export function normalisePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length === 10 ? digits : "";
}

function isMobileIN(phone) {
  return /^[6-9]\d{9}$/.test(phone);
}

export function addBusinessMinutes(start, minutes) {
  const businessHours = getBusinessHours();
  const due = new Date(start);
  due.setSeconds(0, 0);
  let remaining = Math.max(1, minutes);
  for (let scanned = 0; remaining && scanned < 1000; scanned += 1) {
    const ist = new Date(due.getTime() + 330 * 60_000);
    const day = ist.getUTCDay();
    const minuteOfDay = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    if (!isBusinessDay(day, businessHours) || minuteOfDay >= businessHours.endMinute) {
      do {
        ist.setUTCDate(ist.getUTCDate() + 1);
      } while (!isBusinessDay(ist.getUTCDay(), businessHours));
      ist.setUTCHours(Math.floor(businessHours.startMinute / 60), businessHours.startMinute % 60, 0, 0);
      due.setTime(ist.getTime() - 330 * 60_000);
      continue;
    }
    if (minuteOfDay < businessHours.startMinute) {
      ist.setUTCHours(Math.floor(businessHours.startMinute / 60), businessHours.startMinute % 60, 0, 0);
      due.setTime(ist.getTime() - 330 * 60_000);
      continue;
    }
    const available = businessHours.endMinute - minuteOfDay;
    const interval = Math.min(remaining, available);
    due.setTime(due.getTime() + interval * 60_000);
    remaining -= interval;
  }
  if (remaining) throw new Error("Unable to calculate SLA deadline within business hours.");
  return due;
}

export function computeSlaDue(start = new Date()) {
  const minutes = Math.max(1, Number(env.ivc?.leadSlaMinutes) || 15);
  return addBusinessMinutes(start, minutes);
}

function getId(value) {
  return value ? String(value._id || value) : null;
}

async function activeConsultant(id, session) {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  const user = await User.findOne({ _id: id, role: "consultant", status: "active" })
    .select("_id")
    .session(session)
    .lean();
  return user?._id || null;
}

async function resolveSource(input, session) {
  if (input.listingId) {
    const listing = await Listing.findOne({
      _id: input.listingId,
      status: "approved",
      isLive: true,
    })
      .populate("vendorId", "email businessName fullName name")
      .session(session)
      .lean();
    if (!listing) throw new ApiError(404, "The listing you are enquiring about is no longer active.");
    const candidateId = await resolveEffectiveConsultantId(listing);
    return {
      listingId: listing._id,
      propertyId: listing.propertyId || null,
      vendorId: getId(listing.vendorId),
      consultantId: await activeConsultant(candidateId, session),
      source: "marketplace_enquiry",
      spaceTitle: listing.title || "Workspace Enquiry",
      spaceLocation: [
        listing.location?.address,
        listing.location?.city,
        listing.location?.state,
      ].filter(Boolean).join(", "),
      city: String(listing.location?.city || "").trim(),
      listing,
    };
  }

  return {
    listingId: null,
    propertyId: null,
    vendorId: null,
    consultantId: null,
    source: "general_enquiry",
    spaceTitle: "Workspace Enquiry",
    spaceLocation: "",
    city: "",
    listing: null,
  };
}

function dedupeKey(phoneNorm, listingId) {
  return listingId ? `${listingId}:${phoneNorm}` : null;
}

async function mergeDedupe(leadId, message, session = null) {
  if (!message) return MarketplaceLead.findById(leadId).session(session);
  return MarketplaceLead.findByIdAndUpdate(leadId, {
    $push: {
      notes: {
        authorId: null,
        authorName: "System (dedupe merge)",
        text: `[Re-enquiry] ${message}`,
        createdAt: new Date(),
      },
    },
  }, {
    returnDocument: "after",
    session,
    runValidators: true,
  });
}

async function persistLeadAndNotifications(input, reqMeta, phoneNorm, cleanEmail) {
  await LeadDedupeLock.init();
  const session = await mongoose.startSession();
  let result = null;
  let resolution = null;
  const notifications = [];
  const now = new Date();
  let key = null;

  try {
    await session.withTransaction(async () => {
      notifications.length = 0;
      result = null;
      resolution = await resolveSource(input, session);
      key = dedupeKey(phoneNorm, resolution.listingId);
      if (key) {
        const existingLock = await LeadDedupeLock.findOne({
          key,
          expiresAt: { $gt: now },
        }).session(session);
        if (existingLock) {
          const existingLead = await mergeDedupe(existingLock.leadId, input.message, session);
          if (existingLead) {
            result = { lead: existingLead, dedupeMerged: true };
            return;
          }
        }
      }

      const lead = new MarketplaceLead({
        listingId: resolution.listingId,
        propertyId: resolution.propertyId,
        vendorId: resolution.vendorId,
        assignedConsultantId: resolution.consultantId,
        originalConsultantId: resolution.consultantId,
        phoneNorm,
        name: input.name,
        phone: phoneNorm,
        email: cleanEmail,
        message: input.message,
        source: resolution.source,
        channel: input.channel || "web",
        pageUrl: input.pageUrl || input.metadata?.landing_page || reqMeta.pageUrl || "",
        attribution: {
          sourceForm: input.sourceForm || "",
          utmSource: input.metadata?.utm_source || "",
          utmMedium: input.metadata?.utm_medium || "",
          utmCampaign: input.metadata?.utm_campaign || "",
          utmTerm: input.metadata?.utm_term || "",
          utmContent: input.metadata?.utm_content || "",
        },
        spaceTitle: resolution.spaceTitle,
        spaceLocation: resolution.spaceLocation,
        contactSnapshot: { name: input.name, phone: phoneNorm, email: cleanEmail },
        slaDueAt: computeSlaDue(now),
        slaStage: "ok",
        status: "new",
      });
      await lead.save({ session });

      if (key) {
        await LeadDedupeLock.findOneAndUpdate(
          { key, expiresAt: { $lte: now } },
          { $set: { leadId: lead._id, expiresAt: new Date(now.getTime() + DAY_MS) } },
          { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session },
        );
      }

      if (resolution.consultantId) {
        notifications.push(await createNotification({
          title: "New Lead Assigned",
          message: `New enquiry for "${resolution.spaceTitle}"`,
          category: "lead",
          priority: "high",
          actionUrl: `/consultants/dashboard/leads/${lead._id}`,
          recipientId: resolution.consultantId,
          audience: "consultant",
          metadata: { leadId: lead._id.toString() },
          session,
          broadcast: false,
        }));
      }
      notifications.push(await createNotification({
        title: "New Marketplace Lead",
        message: `A new enquiry was received for "${resolution.spaceTitle}"`,
        category: "lead",
        priority: "normal",
        actionUrl: "/admin/crm",
        audience: "admin",
        metadata: { leadId: lead._id.toString(), source: resolution.source },
        session,
        broadcast: false,
      }));
      result = { lead, dedupeMerged: false };
    });
  } catch (error) {
    if (error?.code === 11000 && key) {
      const activeLock = await LeadDedupeLock.findOne({ key, expiresAt: { $gt: new Date() } }).lean();
      if (activeLock) {
        const merged = await mergeDedupe(activeLock.leadId, input.message);
        if (merged) return { lead: merged, dedupeMerged: true, notifications: [] };
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return { ...result, notifications, resolution };
}

async function sendLeadEmails(lead, resolution) {
  const recipients = [];
  if (lead.email) recipients.push({ recipient: lead.email, kind: "client" });
  if (resolution.consultantId) {
    const consultant = await User.findById(resolution.consultantId).select("email").lean();
    if (consultant?.email) recipients.push({ recipient: consultant.email, kind: "consultant" });
  }
  const adminEmails = await getSuperAdminEmails();
  for (const recipient of adminEmails) {
    recipients.push({ recipient, kind: "admin" });
  }
  const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

  await Promise.all(recipients.map(async ({ recipient, kind }) => {
    try {
      const result = await sendIdempotentEmail({
        eventKey: `marketplace-lead:${lead._id}:${kind}`,
        recipient,
        subject: `New i-VANTAGE enquiry: ${lead.spaceTitle}`,
        text: [
          `A new ${kind} enquiry was recorded.`,
          `Lead reference: ${lead._id}`,
          `Name: ${lead.name}`,
          `Phone: ${lead.phone}`,
          lead.email ? `Email: ${lead.email}` : "",
          `Enquiry: ${lead.message || "(No message provided)"}`,
        ].filter(Boolean).join("\n"),
        html: `<p>A new ${escapeHtml(kind)} enquiry was recorded.</p><p>Lead reference: ${escapeHtml(lead._id)}</p><p>Name: ${escapeHtml(lead.name)}<br>Phone: ${escapeHtml(lead.phone)}<br>Email: ${escapeHtml(lead.email || "Not provided")}</p><p>${escapeHtml(lead.message || "No message provided")}</p>`,
        sendFn: sendEmail,
      });
      if (!result.sent) {
        console.error(`[LeadRouting] ${kind} email delivery failed:`, result.error || result.reason || "unknown error");
      }
    } catch (error) {
      console.error(`[LeadRouting] ${kind} email delivery failed:`, error.message);
    }
  }));
}

function runSideEffect(name, callback) {
  Promise.resolve().then(callback).catch((error) => {
    console.warn(`[LeadRouting] ${name} side effect failed:`, error.message);
  });
}

export async function createEnquiry(input, reqMeta = {}) {
  if (input.honeypot) return { lead: null, dedupeMerged: false, honeyPotFired: true };
  const phoneNorm = normalisePhone(input.phone);
  if (!isMobileIN(phoneNorm)) throw new ApiError(400, "Please enter a valid 10-digit mobile number.");
  const cleanEmail = String(input.email || "").trim().toLowerCase();
  if (cleanEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
    throw new ApiError(400, "Please enter a valid email address.");
  }
  const normalizedInput = {
    ...input,
    name: input.name.trim(),
    message: String(input.message || "").trim(),
  };

  const persisted = await persistLeadAndNotifications(
    normalizedInput,
    reqMeta,
    phoneNorm,
    cleanEmail,
  );
  const resolution = persisted.resolution;
  const lead = persisted.lead;
  const leadId = lead._id.toString();

  for (const notification of persisted.notifications || []) {
    runSideEffect("notification publish", () => publishNotification(notification));
  }
  if (!persisted.dedupeMerged) {
    runSideEffect("realtime broadcast", () => {
      const payload = { leadId, timestamp: Date.now() };
      if (resolution.consultantId) {
        realtimeHub.broadcastToUser(resolution.consultantId, "leads", "NEW_LEAD", payload);
      }
      realtimeHub.broadcastToRoles(["super_admin"], "leads", "NEW_LEAD", payload);
      realtimeHub.broadcastToRoles(["super_admin"], "dashboard", "METRIC_UPDATE", {
        type: "lead",
        action: "created",
        leadId,
        timestamp: Date.now(),
      });
    });
    runSideEffect("email", () => sendLeadEmails(lead, resolution));
    const listingLocation = resolution.listing?.location || {};
    const crmPropertyLocation = [
      listingLocation.address,
      listingLocation.area,
      listingLocation.city || resolution.city,
      listingLocation.state,
    ].filter(Boolean).join(", ") || input.spaceLocation || input.city || null;
    runSideEffect("CRM dispatch", () => dispatchLeadToCRMSafely(
      {
        channel: input.channel || undefined,
        name: lead.name,
        phone: lead.phone,
        email: lead.email || undefined,
        city: resolution.city || input.city || undefined,
        location: listingLocation.area || input.spaceLocation || input.city || resolution.city || null,
        propertyLocation: crmPropertyLocation,
        message: lead.message || `Enquiry for ${lead.spaceTitle}`,
        interestedIn: lead.spaceTitle,
        serviceType: "general",
        metadata: input.metadata || null,
        sourceForm: input.sourceForm || "",
        externalId: leadId,
      },
      "MarketplaceLead",
    ));
  }
  return { lead, dedupeMerged: persisted.dedupeMerged, honeyPotFired: false };
}
