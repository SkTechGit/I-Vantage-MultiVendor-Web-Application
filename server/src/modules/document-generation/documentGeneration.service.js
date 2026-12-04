import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { DEFAULT_DOCUMENT_GENERATION_WEBHOOK_URL } from "../../config/env.config.js";
import ApiError from "../../utils/ApiError.js";
import { recordAuditLog } from "../../utils/auditLogger.js";
import {
  documentGenerationSchema,
  validateUploadedDocuments,
} from "./documentGeneration.validation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENV_PATH = path.resolve(__dirname, "../../../.env");
const DEFAULT_WEBHOOK_TIMEOUT_MS = 60_000;

function resolveConfiguredWebhookUrl() {
  const isTestRuntime =
    process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

  let rawUrl = String(process.env.DOCUMENT_GENERATION_WEBHOOK_URL || "").trim();

  // Outside test suites, sync server/.env (supporting live dev updates) and fall back to the configured production webhook URL.
  if (!isTestRuntime) {
    dotenv.config({
      path: SERVER_ENV_PATH,
      override: process.env.NODE_ENV !== "production",
      quiet: true,
    });
    rawUrl =
      String(process.env.DOCUMENT_GENERATION_WEBHOOK_URL || "").trim() ||
      DEFAULT_DOCUMENT_GENERATION_WEBHOOK_URL;
  }

  if (
    !rawUrl ||
    rawUrl.includes("your-n8n-instance.com") ||
    rawUrl.includes("document-generation-placeholder")
  ) {
    throw new ApiError(
      503,
      "Document generation workflow webhook is not configured on the server."
    );
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(500, "Configured document generation webhook URL is invalid.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ApiError(500, "Document generation webhook URL must use HTTP or HTTPS.");
  }

  return parsed.toString();
}

function parseWebhookBody(rawBody) {
  if (!rawBody || rawBody.trim() === "") return null;
  try {
    return JSON.parse(rawBody);
  } catch {
    return rawBody;
  }
}

function extractResponseMessage(responseData, fallbackMessage) {
  if (typeof responseData === "string") {
    return responseData.trim() || fallbackMessage;
  }
  if (responseData && typeof responseData === "object") {
    if (typeof responseData.message === "string" && responseData.message.trim()) {
      return responseData.message.trim();
    }
    if (typeof responseData.error === "string" && responseData.error.trim()) {
      return responseData.error.trim();
    }
    if (Array.isArray(responseData.detail)) {
      return JSON.stringify(responseData.detail);
    }
    if (typeof responseData.detail === "string" && responseData.detail.trim()) {
      return responseData.detail.trim();
    }
    return JSON.stringify(responseData);
  }
  return fallbackMessage;
}

/**
 * Constructs outbound multipart FormData matching the exact downstream contract and field order.
 */
export function buildOutboundDocumentFormData(validatedFields, validatedFiles) {
  const formData = new FormData();

  formData.append("letter_date", validatedFields.letter_date);
  formData.append("client_person_name", validatedFields.client_person_name);
  formData.append("proposed_company_name", validatedFields.proposed_company_name);
  formData.append("entity_status", validatedFields.entity_status);
  formData.append("entity_type", validatedFields.entity_type);
  formData.append("tenure_period", validatedFields.tenure_period);
  formData.append("service_fee", validatedFields.service_fee);
  formData.append("service_fee_word", validatedFields.service_fee_word);
  formData.append("start_date", validatedFields.start_date);
  formData.append("end_date", validatedFields.end_date);
  formData.append("witness_1_name", validatedFields.witness_1_name);
  formData.append("witness_2_name", validatedFields.witness_2_name);
  formData.append("licensor_company_name", validatedFields.licensor_company_name);
  formData.append("gen_leave_license", validatedFields.gen_leave_license);
  formData.append("gen_client_undertaking", validatedFields.gen_client_undertaking);
  formData.append("gen_noc", validatedFields.gen_noc);

  for (const doc of validatedFiles) {
    const blob = new Blob([doc.buffer], { type: doc.mimetype });
    formData.append("user_documents", blob, doc.safeName);
  }

  return formData;
}

export async function submitDocumentGeneration(rawBody, uploadedFiles, adminUser, req = null) {
  const validatedFields = documentGenerationSchema.parse(rawBody || {});
  const { files: validatedFiles, totalBytes } = validateUploadedDocuments(uploadedFiles);
  const webhookUrl = resolveConfiguredWebhookUrl();
  const outboundFormData = buildOutboundDocumentFormData(validatedFields, validatedFiles);

  const requestId = crypto.randomUUID();
  const parsedTimeout = Number(process.env.DOCUMENT_GENERATION_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? parsedTimeout
      : DEFAULT_WEBHOOK_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  const auditMetadataBase = {
    requestId,
    entityStatus: validatedFields.entity_status,
    entityType: validatedFields.entity_type,
    licensor: validatedFields.licensor_company_name,
    docsSelected: {
      leaveLicense: validatedFields.gen_leave_license === "Yes",
      clientUndertaking: validatedFields.gen_client_undertaking === "Yes",
      noc: validatedFields.gen_noc === "Yes",
    },
    fileCount: validatedFiles.length,
    totalBytes,
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      body: outboundFormData,
      signal: controller.signal,
    });

    // Read downstream body exactly once (supporting JSON, plain text, or empty responses).
    const rawResponseBody = await response.text();
    const responseData = parseWebhookBody(rawResponseBody);
    const durationMs = Date.now() - startedAt;

    if (!response.ok) {
      const errorDetails = extractResponseMessage(
        responseData,
        "The document workflow server returned an error without a response body."
      );
      if (
        response.status === 404 &&
        response.redirected &&
        errorDetails.toLowerCase().includes("not registered for get")
      ) {
        throw new ApiError(
          502,
          "n8n Webhook redirected the POST request to GET. Update DOCUMENT_GENERATION_WEBHOOK_URL to the direct HTTPS endpoint without HTTP redirects.",
          "WORKFLOW_REDIRECT_METHOD_ERROR"
        );
      }
      throw new ApiError(
        response.status >= 500 ? 502 : response.status,
        `n8n Webhook returned HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ""}. Details: ${errorDetails}`,
        "WORKFLOW_HTTP_ERROR"
      );
    }

    if (
      responseData &&
      typeof responseData === "object" &&
      (responseData.status === "error" ||
        responseData.status === "failed" ||
        responseData.success === false)
    ) {
      const errorDetails = extractResponseMessage(
        responseData,
        "The workflow reported that processing failed."
      );
      throw new ApiError(502, errorDetails, "WORKFLOW_PROCESSING_FAILED");
    }

    await recordAuditLog({
      action: "document_generation_submitted",
      portal: "admin_portal",
      performedBy: adminUser?._id || null,
      req,
      metadata: {
        ...auditMetadataBase,
        httpStatus: response.status,
        durationMs,
      },
    });

    console.info(
      `[DocumentGeneration] Success requestId=${requestId} status=${response.status} files=${validatedFiles.length} totalBytes=${totalBytes} durationMs=${durationMs}`
    );

    return {
      requestId,
      workflowStatus: response.status,
      fileCount: validatedFiles.length,
      totalBytes,
      workflowResponse: responseData,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const isAbort = error?.name === "AbortError";
    const apiErr =
      error instanceof ApiError
        ? error
        : new ApiError(
            502,
            isAbort
              ? "Document generation workflow request timed out before confirmation."
              : error?.message || "Unable to reach document generation workflow.",
            isAbort ? "WORKFLOW_TIMEOUT" : "WORKFLOW_NETWORK_ERROR"
          );

    await recordAuditLog({
      action: "document_generation_failed",
      portal: "admin_portal",
      performedBy: adminUser?._id || null,
      req,
      metadata: {
        ...auditMetadataBase,
        durationMs,
        errorCode: apiErr.code || "WORKFLOW_ERROR",
        statusCode: apiErr.statusCode,
      },
    }).catch(() => {});

    console.error(
      `[DocumentGeneration] Failed requestId=${requestId} status=${apiErr.statusCode} code=${apiErr.code || "ERR"} durationMs=${durationMs}`
    );

    throw apiErr;
  } finally {
    clearTimeout(timeoutId);
  }
}
