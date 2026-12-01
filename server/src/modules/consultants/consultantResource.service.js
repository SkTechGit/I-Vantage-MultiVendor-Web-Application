import mongoose from "mongoose";
import ApiError from "../../utils/ApiError.js";
import {
  deletePrivateDocument,
  getSignedPrivateDocUrl,
  uploadPrivateDocument,
} from "../../utils/cloudinary.js";
import env from "../../config/env.config.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import ConsultantResource from "./consultantResource.model.js";
import { consultantResourceCreateSchema } from "./consultantResource.validation.js";

function toPublicResource(resource) {
  return {
    _id: resource._id.toString(),
    title: resource.title,
    description: resource.description,
    category: resource.category,
    createdAt: resource.createdAt,
  };
}

export async function listConsultantResources() {
  const resources = await ConsultantResource.find({ active: true })
    .select("title description category createdAt")
    .sort({ category: 1, createdAt: -1 })
    .lean();
  return resources.map(toPublicResource);
}

export async function createConsultantResource(input, file, admin, req = null) {
  const parsed = consultantResourceCreateSchema.parse(input);
  if (!file || file.mimetype !== "application/pdf" || !file.size) {
    throw new ApiError(400, "Upload a non-empty PDF training resource.");
  }

  let uploaded;
  try {
    uploaded = await uploadPrivateDocument(file, "ivc-private-resources");
  } catch (error) {
    throw new ApiError(400, error.message || "The uploaded PDF is invalid.");
  }
  if (!uploaded?.public_id) throw new ApiError(502, "Private resource upload failed.");

  const session = await mongoose.startSession();
  let resource;
  try {
    await session.withTransaction(async () => {
      [resource] = await ConsultantResource.create(
        [{
          ...parsed,
          publicId: uploaded.public_id,
          resourceType: "raw",
          format: "pdf",
          bytes: Number(file.size || uploaded.bytes),
          createdBy: admin._id,
        }],
        { session }
      );
      await recordAuditLog({
        action: "consultant_resource_created",
        portal: "admin_portal",
        performedBy: admin._id,
        req,
        session,
        metadata: { resourceId: resource._id.toString(), category: resource.category },
      });
    });
  } catch (error) {
    await deletePrivateDocument(uploaded.public_id, "raw").catch(() => {});
    throw error;
  } finally {
    await session.endSession();
  }
  return toPublicResource(resource);
}

export async function getConsultantResourceUrl(resourceId) {
  if (!mongoose.isValidObjectId(resourceId)) throw new ApiError(400, "Invalid resource ID.");
  const resource = await ConsultantResource.findOne({ _id: resourceId, active: true }).lean();
  if (!resource) throw new ApiError(404, "Resource not found.");
  const ttl = Math.min(600, Math.max(60, Number(env.ivc.resourceLinkTtlSeconds || 300)));
  return {
    url: getSignedPrivateDocUrl(resource.publicId, resource.resourceType, ttl, resource.format),
    expiresInSeconds: ttl,
  };
}

export async function deactivateConsultantResource(resourceId, admin, req = null) {
  if (!mongoose.isValidObjectId(resourceId)) throw new ApiError(400, "Invalid resource ID.");
  const resource = await ConsultantResource.findOneAndUpdate(
    { _id: resourceId, active: true },
    { $set: { active: false } },
    { new: true }
  );
  if (!resource) throw new ApiError(404, "Resource not found.");
  await recordAuditLog({
    action: "consultant_resource_deactivated",
    portal: "admin_portal",
    performedBy: admin._id,
    req,
    metadata: { resourceId: resource._id.toString() },
  });
  return toPublicResource(resource);
}
