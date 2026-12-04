import Lead from "./lead.model.js";
import Service from "../services/service.model.js";
import ApiError from "../../utils/ApiError.js";
import { LEAD_MESSAGES } from "./lead.constants.js";
import { realtimeHub } from "../realtime/realtime.hub.js";
import { sendGeneralEnquiryNotification } from "../../utils/email.js";
import { createNotification } from "../notifications/notification.service.js";
import { dispatchLeadToCRMSafely } from "../../services/crmLeadService.js";
import { submitContactFormWebhook } from "../../services/contactFormWebhook.service.js";

function inferLeadCity(locationStr) {
  const clean = String(locationStr || "").trim();
  if (!clean) return null;
  if (/gurugram|gurgaon|sohna road|welldone tech park|cyber city/i.test(clean)) {
    return "Gurugram";
  }
  if (/noida/i.test(clean)) return "Noida";
  if (/delhi/i.test(clean)) return "Delhi";
  const dashSplit = clean.replace(/^Partner Onboarding:\s*/i, "").split(/\s*-\s*/);
  return dashSplit[0]?.trim() || null;
}

function parseLabeledMessageField(messageStr, labelPrefix) {
  const m = String(messageStr || "").match(
    new RegExp(`^${labelPrefix}:\\s*(.+)$`, "im")
  );
  return m?.[1]?.trim() || null;
}

export const createLead = async (data, options = {}) => {
  const {
    sourceForm,
    city,
    propertyLocation,
    propertyDetails,
    preferredContactMethod,
    interestedIn,
    interestedServiceNames,
    serviceType,
    serviceDetails,
    channel,
    metadata,
    ...leadPayload
  } = data;

  let serviceIds = Array.isArray(leadPayload.services) ? [...leadPayload.services] : [];
  let services = [];

  if (serviceIds.length === 0) {
    const generalEnquiryService = await Service.findOne({
      name: "General Enquiry",
    }).select("_id name");

    if (generalEnquiryService) {
      serviceIds = [generalEnquiryService._id];
      services = [generalEnquiryService];
    }
  } else {
    services = await Service.find({
      _id: { $in: serviceIds },
    });

    if (services.length !== serviceIds.length) {
      throw new ApiError(
        404,
        "One or more selected services not found."
      );
    }
  }

  const lead = await Lead.create({
    ...leadPayload,
    services: serviceIds,
  });

  try {
    realtimeHub.broadcast("leads", "LEAD_CREATED", {
      leadId: lead._id.toString(),
      name: lead.fullName || lead.name,
      email: lead.email,
      phone: lead.mobile || lead.phone,
      status: lead.status || "NEW",
      createdAt: lead.createdAt,
      timestamp: Date.now(),
    });

    createNotification({
      title: `New Enquiry: ${lead.fullName || lead.name || "Client Prospect"}`,
      message: `${lead.fullName || lead.name} (${lead.mobile || lead.email}) enquired for ${lead.location || "Workspace Solutions"}.`,
      category: "lead",
      priority: "high",
      actionUrl: "/admin/leads",
      metadata: { leadId: lead._id.toString(), email: lead.email, phone: lead.mobile },
    }).catch((notifErr) => console.error("Admin notification error:", notifErr.message));
  } catch (rtErr) {
    console.error("Realtime lead broadcast error:", rtErr);
  }

  try {
    const firstService =
      interestedIn ||
      (services.length > 0 ? services[0].name : null) ||
      "Business & Workspace Solutions";
    sendGeneralEnquiryNotification({
      fullName: lead.fullName || lead.name,
      email: lead.email,
      mobile: lead.mobile || lead.phone,
      serviceName: firstService,
      location: lead.location || "Gurugram - Welldone Tech Park",
      message: lead.message,
    }).then((result) => {
      if (!result.adminSent) {
        console.error("General lead notification was not delivered to the team inbox.");
      }
    }).catch((mailErr) => console.error("General lead notification error:", mailErr.message));
  } catch (mailErr) {
    console.error("Error triggering general lead email:", mailErr.message);
  }

  if (!options.skipCrmDispatch) {
    const isPartnerOnboarding = String(lead.location || "").startsWith("Partner Onboarding");
    const parsedRequirement = parseLabeledMessageField(lead.message, "Requirement");
    const parsedContactMethod = parseLabeledMessageField(lead.message, "Preferred Contact Method");
    const parsedOperatorBrand = parseLabeledMessageField(lead.message, "Operator / Brand Name");
    const isContactPage = Boolean(parsedRequirement && !isPartnerOnboarding);

    const resolvedSourceForm =
      sourceForm ||
      (isPartnerOnboarding
        ? "list_your_space_partner_form"
        : isContactPage
        ? "contact_page_form"
        : "website_general_lead_form");

    const dbServiceNames = services.map((s) => s.name).filter(Boolean);
    const mergedInterestedServices =
      Array.isArray(interestedServiceNames) && interestedServiceNames.length > 0
        ? interestedServiceNames
        : dbServiceNames.length > 0
        ? dbServiceNames
        : parsedRequirement
        ? [parsedRequirement]
        : ["General Enquiry"];

    const resolvedInterestedIn =
      interestedIn ||
      parsedRequirement ||
      (mergedInterestedServices.length > 0 ? mergedInterestedServices.join(", ") : "General Enquiry");

    const isVoRequest =
      serviceType === "virtual_office" ||
      (!serviceType &&
        (/virtual\s*office/i.test(resolvedInterestedIn || "") ||
          mergedInterestedServices.some((n) => /virtual\s*office/i.test(n))));

    const crmPayload = {
        channel: channel || undefined,
        sourceForm: resolvedSourceForm,
        name: lead.fullName || lead.name,
        phone: lead.mobile || lead.phone,
        email: lead.email,
        companyName: lead.companyName || parsedOperatorBrand || null,
        city: city || inferLeadCity(lead.location),
        location: lead.location || null,
        propertyLocation: propertyLocation || lead.location || null,
        propertyDetails: propertyDetails || (isPartnerOnboarding ? lead.message : null),
        interestedIn: resolvedInterestedIn,
        preferredContactMethod: preferredContactMethod || parsedContactMethod || null,
        message: lead.message,
        website: lead.companyWebsite || null,
        serviceType: isVoRequest ? "virtual_office" : "general",
        serviceDetails: isVoRequest ? serviceDetails : null,
        businessDetails: {
          role: lead.role,
          industry: lead.industry,
          businessSize: lead.businessSize,
          referralSource: lead.hearAboutUs,
        },
        interestedServices: mergedInterestedServices,
        metadata: metadata || null,
        externalId: lead._id ? lead._id.toString() : null,
      };

    if (resolvedSourceForm === "contact_page_form") {
      await submitContactFormWebhook({
        lead,
        sourceForm: resolvedSourceForm,
        channel,
        city: city || inferLeadCity(lead.location),
        interestedIn: resolvedInterestedIn,
        interestedServices: mergedInterestedServices,
        preferredContactMethod: preferredContactMethod || parsedContactMethod,
        metadata,
      });
    } else {
      await dispatchLeadToCRMSafely(crmPayload, "LeadService");
    }
  }

  return lead;
};

export const getAllLeads = async () => {
  return await Lead.find()
    .populate({
      path: "services",
      select: "name slug",
      populate: {
        path: "category",
        select: "name slug",
      },
    })
    .sort({
      createdAt: -1,
    });
};

export const getLeadById = async (id) => {
  const lead = await Lead.findById(id).populate({
    path: "services",
    select: "name slug",
    populate: {
      path: "category",
      select: "name slug",
    },
  });

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  return lead;
};

export const updateLead = async (id, data) => {
  const lead = await Lead.findById(id);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  Object.assign(lead, data);

  await lead.save();

  return lead;
};

export const deleteLead = async (id) => {
  const lead = await Lead.findById(id);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  await lead.deleteOne();

  try {
    realtimeHub.broadcast("leads", "LEAD_DELETED", {
      leadId: id.toString(),
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime lead delete broadcast error:", rtErr);
  }
};

export const updateLeadStatus = async (id, status) => {
  const lead = await Lead.findById(id);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  lead.status = status;

  await lead.save();

  try {
    realtimeHub.broadcast("leads", "LEAD_STATUS_CHANGED", {
      leadId: lead._id.toString(),
      status: lead.status,
      timestamp: Date.now(),
    });
  } catch (rtErr) {
    console.error("Realtime lead status broadcast error:", rtErr);
  }

  return lead;
};

export const addLeadNote = async (id, note) => {
  const lead = await Lead.findById(id);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  lead.notes.push({
    note,
    createdAt: new Date(),
  });

  await lead.save();

  return lead;
};

export const addFollowUp = async (
  id,
  followUpDate,
  remark
) => {
  const lead = await Lead.findById(id);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  lead.followUps.push({
    followUpDate,
    remark,
  });

  await lead.save();

  return lead;
};

export const completeFollowUp = async (
  leadId,
  followUpId
) => {
  const lead = await Lead.findById(leadId);

  if (!lead) {
    throw new ApiError(404, LEAD_MESSAGES.NOT_FOUND);
  }

  const followUp = lead.followUps.id(
    followUpId
  );

  if (!followUp) {
    throw new ApiError(
      404,
      "Follow up not found."
    );
  }

  followUp.completed = true;

  followUp.completedAt = new Date();

  await lead.save();

  return lead;
};
