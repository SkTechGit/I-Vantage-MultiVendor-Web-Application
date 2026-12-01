import asyncHandler from "../../utils/asyncHandler.js";

import {
  createLeadSchema,
  updateLeadSchema,
} from "./lead.schema.js";

import * as leadService from "./lead.service.js";
import { dispatchLeadToCRM } from "../../services/crmLeadService.js";

import { LEAD_MESSAGES } from "./lead.constants.js";

export const createLead = asyncHandler(async (req, res) => {
  

  const validatedData = createLeadSchema.parse(req.body);
  const lead = await leadService.createLead(validatedData);

  res.status(201).json({
    success: true,
    message: LEAD_MESSAGES.CREATED,
    data: lead,
  });
});

export const getAllLeads = asyncHandler(async (req, res) => {
  const leads = await leadService.getAllLeads();

  res.status(200).json({
    success: true,
    message: LEAD_MESSAGES.FETCHED,
    data: leads,
  });
});

export const getLeadById = asyncHandler(async (req, res) => {
  const lead = await leadService.getLeadById(req.params.id);

  res.status(200).json({
    success: true,
    message: LEAD_MESSAGES.FETCHED_ONE,
    data: lead,
  });
});

export const updateLead = asyncHandler(async (req, res) => {
  const validatedData = updateLeadSchema.parse(req.body);

  const lead = await leadService.updateLead(
    req.params.id,
    validatedData
  );

  res.status(200).json({
    success: true,
    message: LEAD_MESSAGES.UPDATED,
    data: lead,
  });
});

export const deleteLead = asyncHandler(async (req, res) => {
  await leadService.deleteLead(req.params.id);

  res.status(200).json({
    success: true,
    message: LEAD_MESSAGES.DELETED,
  });
});

export const updateLeadStatus =
  asyncHandler(async (req, res) => {
    const lead =
      await leadService.updateLeadStatus(
        req.params.id,
        req.body.status
      );

    res.json({
      success: true,
      message: "Lead status updated.",
      data: lead,
    });
  });

  export const addLeadNote =
  asyncHandler(async (req, res) => {
    const lead =
      await leadService.addLeadNote(
        req.params.id,
        req.body.note
      );

    res.json({
      success: true,
      message: "Note added.",
      data: lead,
    });
  });

  export const addFollowUp =
  asyncHandler(async (req, res) => {
    const lead =
      await leadService.addFollowUp(
        req.params.id,
        req.body.followUpDate,
        req.body.remark
      );

    res.json({
      success: true,
      message: "Follow up added.",
      data: lead,
    });
  });

  export const completeFollowUp =
  asyncHandler(async (req, res) => {
    const lead =
      await leadService.completeFollowUp(
        req.params.id,
        req.params.followUpId
      );

    res.json({
      success: true,
      message: "Follow up completed.",
      data: lead,
    });
  });

/**
 * Public Webhook: POST /api/v1/leads/webhook
 * Ingests inbound leads from external sources (WhatsApp BSP, Meta Ads, Google Ads, or other partner sites)
 * Automatically normalizes data and dispatches to Central CRM with local database backup.
 */
export const handleInboundWebhook = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const source = body.source && typeof body.source === "object" ? body.source : {};
  const contact = body.contact && typeof body.contact === "object" ? body.contact : {};
  const leadDetails = body.lead_details || body.leadDetails || {};
  const service = body.service && typeof body.service === "object" ? body.service : {};
  const channel = source.channel || body.channel || "other";
  const brand = source.brand || body.brand || "i_vantage";
  const leadName = contact.name || body.name || body.fullName || "";
  const leadPhone = contact.phone || body.phone || body.mobile || null;
  const leadEmail = contact.email || body.email || null;
  const message = leadDetails.message || body.message || null;
  const city = leadDetails.city || body.city || null;
  const location = leadDetails.location || body.location || city;
  const companyName = leadDetails.company_name || body.companyName || body.company_name || null;
  const interestedIn = leadDetails.interested_in || body.interestedIn || body.interested_in || null;
  const sourceForm = source.source_form || body.sourceForm || body.source_form;
  const externalId = source.external_id ?? source.externalId ?? body.externalId ?? body.external_id;
  const metadata = body.metadata || null;
  const businessDetails = body.business_details || body.businessDetails || null;
  const interestedServices = service.interested_services || body.services || [];

  if (!String(leadName).trim()) {
    return res.status(400).json({
      success: false,
      message: "contact.name is required.",
    });
  }
  if (externalId != null && (!String(externalId).trim() || String(externalId).trim().length > 255)) {
    return res.status(400).json({
      success: false,
      message: "source.external_id must contain 1 to 255 characters when provided.",
    });
  }
  if (!leadPhone && !leadEmail) {
    return res.status(400).json({
      success: false,
      message: "At least phone or email is required.",
    });
  }

  // Create local lead in MongoDB (skip duplicate CRM dispatch since webhook dispatches below)
  let localLead = null;
  try {
    localLead = await leadService.createLead(
      {
        fullName: leadName,
        name: leadName,
        mobile: leadPhone,
        phone: leadPhone,
        email: leadEmail || undefined,
        message: message || `Inbound lead from ${channel}`,
        location: location || city || `Inbound: ${channel}`,
        companyName: companyName || undefined,
        services: [],
      },
      { skipCrmDispatch: true }
    );
  } catch (dbErr) {
    console.warn("[Inbound Webhook] Could not save to local lead DB:", dbErr.message);
  }

  const resolvedExternalId = externalId ?? (localLead ? localLead._id.toString() : null);
  if (!resolvedExternalId) {
    return res.status(400).json({
      success: false,
      message: "source.external_id is required when a local lead ID cannot be created.",
    });
  }

  // Dispatch to Central CRM
  const crmResult = await dispatchLeadToCRM({
    channel,
    brand,
    sourceForm: sourceForm || `inbound_webhook_${channel}`,
    externalId: resolvedExternalId,
    name: leadName,
    phone: leadPhone,
    email: leadEmail,
    companyName,
    city: city || null,
    location: location || null,
    propertyLocation: leadDetails.property_location || body.propertyLocation || null,
    propertyDetails: leadDetails.property_details || body.propertyDetails || null,
    interestedIn,
    preferredContactMethod: leadDetails.preferred_contact_method || body.preferredContactMethod || null,
    website: leadDetails.website || body.website || null,
    message,
    serviceType: service.type || body.serviceType || "general",
    serviceDetails: service.details || body.serviceDetails || null,
    interestedServices: Array.isArray(interestedServices) ? interestedServices : [],
    businessDetails,
    metadata,
  });

  res.status(200).json({
    success: true,
    message: "Inbound lead processed successfully.",
    data: {
      localLeadId: localLead ? localLead._id : null,
      crm: crmResult,
    },
  });
});
