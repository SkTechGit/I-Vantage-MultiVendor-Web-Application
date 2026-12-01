import mongoose from "mongoose";
import ApiError from "../../utils/ApiError.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import { escapeRegex } from "../listings/listing.validation.js";
import { normalizePhoneIN } from "../consultants/consultant.constants.js";
import { sendInternalFormNotification } from "../../utils/email.js";
import {
  deletePrivateDocument,
  getSignedPrivateDocUrl,
  uploadPrivateDocument,
} from "../../utils/cloudinary.js";
import env from "../../config/env.config.js";
import Property from "../properties/property.model.js";
import PartnerSuggestion from "./partnerSuggestion.model.js";
import {
  partnerSuggestionCreateSchema,
  partnerSuggestionListSchema,
  partnerSuggestionStatusSchema,
} from "./partnerSuggestion.validation.js";

const STATUS_TRANSITIONS = {
  submitted: ["under_review", "contacted", "rejected", "on_hold"],
  under_review: ["contacted", "meeting_scheduled", "documents_pending", "onboarding_in_progress", "rejected", "on_hold"],
  contacted: ["meeting_scheduled", "documents_pending", "onboarding_in_progress", "rejected", "on_hold"],
  meeting_scheduled: ["documents_pending", "onboarding_in_progress", "rejected", "on_hold"],
  documents_pending: ["onboarding_in_progress", "rejected", "on_hold"],
  onboarding_in_progress: ["onboarded", "rejected", "on_hold"],
  on_hold: ["under_review", "contacted", "meeting_scheduled", "documents_pending", "onboarding_in_progress", "rejected"],
  onboarded: [],
  rejected: [],
};

function normalizedAddress(value) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizedWebsite(value) {
  if (!value) return "";
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function buildDedupeKeys(partner, phone) {
  return [
    phone ? `phone:${phone}` : "",
    normalizedWebsite(partner.website) ? `website:${normalizedWebsite(partner.website)}` : "",
    `address:${normalizedAddress(`${partner.city} ${partner.address}`)}`,
  ].filter(Boolean);
}

function mapDuplicateError(error) {
  if (error?.code === 11000) {
    return new ApiError(409, "This phone, website, or address already exists in the partner pipeline.");
  }
  return error;
}

export async function createMyPartnerSuggestion(req, input) {
  const parsed = partnerSuggestionCreateSchema.parse(input);
  const phone = parsed.phone ? normalizePhoneIN(parsed.phone) : "";
  const dedupeKeys = buildDedupeKeys(parsed, phone);
  const session = await mongoose.startSession();
  let suggestion;
  try {
    await session.withTransaction(async () => {
      const duplicate = await PartnerSuggestion.findOne({ dedupeKeys: { $in: dedupeKeys } }).session(session);
      if (duplicate) throw new ApiError(409, "This phone, website, or address already exists in the partner pipeline.");

      [suggestion] = await PartnerSuggestion.create(
        [{
          ...parsed,
          phone,
          referredBy: req.user._id,
          status: "submitted",
          dedupeKeys,
          statusHistory: [{
            status: "submitted",
            reason: "Partner referral submitted.",
            actorId: req.user._id,
            actorType: "consultant",
          }],
        }],
        { session }
      );
      await recordAuditLog({
        action: "partner_suggested",
        portal: "consultant_portal",
        performedBy: req.user._id,
        req,
        metadata: {
          suggestionId: suggestion._id.toString(),
          partnerType: suggestion.partnerType,
          city: suggestion.city,
        },
        session,
      });
    });
  } catch (error) {
    throw mapDuplicateError(error);
  } finally {
    await session.endSession();
  }

  sendInternalFormNotification({
    eventKey: `partner-suggestion:${suggestion._id}:submitted`,
    subject: "New consultant-referred workspace partner",
    fields: [
      { label: "Company", value: suggestion.companyName },
      { label: "Contact", value: suggestion.contactName },
      { label: "Email", value: suggestion.email },
      { label: "Phone", value: suggestion.phone },
      { label: "Address", value: `${suggestion.address}, ${suggestion.area}, ${suggestion.city}` },
      { label: "Type", value: suggestion.partnerType },
      { label: "Services", value: suggestion.services.join(", ") },
      { label: "Website", value: suggestion.website },
      { label: "Notes", value: suggestion.notes },
      { label: "Referred by consultant ID", value: suggestion.referredBy.toString() },
    ],
  }).then((result) => {
    if (!result.sent) {
      console.error("[Partner Pipeline] Internal email notification failed:", result.error || result.reason || "unknown error");
    }
  }).catch((error) => {
    console.error("[Partner Pipeline] Internal email notification failed:", error.message);
  });
  return suggestion;
}

export async function listMyPartnerSuggestions(req) {
  return PartnerSuggestion.find({ referredBy: req.user._id })
    .select("-documents")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
}

export async function listPartnerSuggestionsAdmin(query = {}) {
  const parsed = partnerSuggestionListSchema.parse(query);
  const filter = {};
  if (parsed.status) filter.status = parsed.status;
  if (parsed.search) {
    const searchRegex = new RegExp(escapeRegex(parsed.search), "i");
    filter.$or = [
      { companyName: searchRegex },
      { contactName: searchRegex },
      { city: searchRegex },
      { area: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
      { address: searchRegex },
    ];
  }

  const skip = (parsed.page - 1) * parsed.limit;
  const [suggestions, total] = await Promise.all([
    PartnerSuggestion.find(filter)
      .populate("referredBy", "name email")
      .populate("statusChangedBy", "fullName email")
      .populate("onboardingOwner", "fullName email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parsed.limit)
      .lean(),
    PartnerSuggestion.countDocuments(filter),
  ]);
  return {
    suggestions: suggestions.map((suggestion) => ({
      ...suggestion,
      documents: (suggestion.documents || []).map(({ _id, fileName, uploadedAt }) => ({
        _id,
        fileName,
        uploadedAt,
      })),
    })),
    pagination: {
      total,
      page: parsed.page,
      limit: parsed.limit,
      pages: Math.ceil(total / parsed.limit),
    },
  };
}

export async function uploadPartnerDocument(id, file, admin, req = null) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid partner suggestion ID.");
  if (!file || !file.size) throw new ApiError(400, "Choose a non-empty partner document.");

  let uploaded;
  try {
    uploaded = await uploadPrivateDocument(file, "ivc-private-partner-docs");
  } catch (error) {
    throw new ApiError(400, error.message || "The uploaded partner document is invalid.");
  }
  if (!uploaded?.public_id) throw new ApiError(502, "Private partner document upload failed.");

  const session = await mongoose.startSession();
  let document;
  try {
    await session.withTransaction(async () => {
      const suggestion = await PartnerSuggestion.findById(id).session(session);
      if (!suggestion) throw new ApiError(404, "Partner suggestion not found.");
      suggestion.documents.push({
        publicId: uploaded.public_id,
        resourceType: uploaded.resource_type || (file.mimetype === "application/pdf" ? "raw" : "image"),
        format: uploaded.format || (file.mimetype === "application/pdf" ? "pdf" : file.mimetype.split("/")[1]),
        fileName: String(file.originalname || "partner-document").slice(0, 180),
        uploadedBy: admin._id,
      });
      document = suggestion.documents[suggestion.documents.length - 1];
      await suggestion.save({ session });
      await recordAuditLog({
        action: "partner_document_uploaded",
        portal: "admin_portal",
        performedBy: admin._id,
        targetUser: suggestion.referredBy,
        req,
        session,
        metadata: {
          suggestionId: suggestion._id.toString(),
          documentId: document._id.toString(),
          resourceType: document.resourceType,
        },
      });
    });
  } catch (error) {
    await deletePrivateDocument(uploaded.public_id, uploaded.resource_type || "raw").catch(() => {});
    throw error;
  } finally {
    await session.endSession();
  }
  return { _id: document._id.toString(), fileName: document.fileName, uploadedAt: document.uploadedAt };
}

export async function getPartnerDocumentUrl(suggestionId, documentId) {
  if (!mongoose.isValidObjectId(suggestionId) || !mongoose.isValidObjectId(documentId)) {
    throw new ApiError(400, "Invalid partner document ID.");
  }
  const suggestion = await PartnerSuggestion.findById(suggestionId).select("documents").lean();
  const document = suggestion?.documents?.find((item) => item._id.toString() === documentId);
  if (!document) throw new ApiError(404, "Partner document not found.");
  const ttl = Math.min(600, Math.max(60, Number(env.ivc.resourceLinkTtlSeconds || 300)));
  return {
    url: getSignedPrivateDocUrl(document.publicId, document.resourceType, ttl, document.format),
    expiresInSeconds: ttl,
  };
}

export async function updatePartnerSuggestionStatus(id, input, req) {
  const parsed = partnerSuggestionStatusSchema.parse(input);
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid partner suggestion ID.");

  const session = await mongoose.startSession();
  let suggestion;
  try {
    await session.withTransaction(async () => {
      suggestion = await PartnerSuggestion.findById(id).session(session);
      if (!suggestion) throw new ApiError(404, "Partner suggestion not found.");
      if (suggestion.status === parsed.status) return;
      if (!STATUS_TRANSITIONS[suggestion.status]?.includes(parsed.status)) {
        throw new ApiError(409, `Cannot move a ${suggestion.status} suggestion to ${parsed.status}.`);
      }

      const previousStatus = suggestion.status;
      suggestion.status = parsed.status;
      suggestion.statusReason = parsed.reason;
      suggestion.statusChangedBy = req.user._id;
      suggestion.statusChangedAt = new Date();
      suggestion.statusHistory.push({
        status: parsed.status,
        reason: parsed.reason,
        actorId: req.user._id,
        actorType: "admin",
        changedAt: suggestion.statusChangedAt,
      });
      if (parsed.onboardingOwner) {
        if (!mongoose.isValidObjectId(parsed.onboardingOwner)) throw new ApiError(400, "Invalid onboarding owner.");
        suggestion.onboardingOwner = parsed.onboardingOwner;
      } else if (parsed.status === "onboarding_in_progress" && !suggestion.onboardingOwner) {
        suggestion.onboardingOwner = req.user._id;
      }

      if (parsed.status === "onboarded" && !suggestion.propertyId) {
        if (!suggestion.address || !suggestion.area) {
          throw new ApiError(400, "Partner address and area are required before onboarding can be completed.");
        }
        const [property] = await Property.create(
          [{
            name: suggestion.companyName,
            address: suggestion.address,
            city: suggestion.city.toLowerCase(),
            area: suggestion.area,
            partner: {
              name: suggestion.companyName,
              phone: suggestion.phone,
              email: suggestion.email,
            },
            consultantId: null,
            status: "unassigned",
            referredBy: suggestion.referredBy,
            manualReviewRequired: true,
            notes: `Created from partner onboarding. ${suggestion.notes}`.trim(),
          }],
          { session }
        );
        suggestion.propertyId = property._id;
        suggestion.onboardedAt = new Date();
        await recordAuditLog({
          action: "property_created",
          portal: "admin_portal",
          performedBy: req.user._id,
          targetUser: suggestion.referredBy,
          req,
          session,
          metadata: {
            propertyId: property._id.toString(),
            source: "partner_onboarding",
            partnerSuggestionId: suggestion._id.toString(),
          },
        });
      }

      await suggestion.save({ session });
      await recordAuditLog({
        action: "partner_status_changed",
        portal: "admin_portal",
        performedBy: req.user._id,
        targetUser: suggestion.referredBy,
        req,
        metadata: {
          suggestionId: suggestion._id.toString(),
          fromStatus: previousStatus,
          toStatus: suggestion.status,
          reason: parsed.reason,
          propertyId: suggestion.propertyId?.toString() || null,
        },
        session,
      });
    });
    return suggestion;
  } finally {
    await session.endSession();
  }
}
