import ApiError from "../utils/ApiError.js";

const WEBHOOK_HOST = "ai.assetsense.in";
const DEFAULT_TIMEOUT_MS = 12_000;

function getContactFormWebhookUrl() {
  const rawUrl = String(process.env.CONTACT_FORM_WEBHOOK_URL || "").trim();
  if (!rawUrl) {
    throw new ApiError(
      503,
      "Contact form delivery is not configured on the server."
    );
  }

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ApiError(500, "Contact form webhook configuration is invalid.");
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== WEBHOOK_HOST ||
    !url.pathname.startsWith("/webhook/") ||
    url.search ||
    url.hash
  ) {
    throw new ApiError(500, "Contact form webhook configuration is invalid.");
  }

  return url.toString();
}

export async function submitContactFormWebhook({
  lead,
  sourceForm,
  channel,
  city,
  interestedIn,
  interestedServices,
  preferredContactMethod,
  metadata,
}) {
  const webhookUrl = getContactFormWebhookUrl();
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    DEFAULT_TIMEOUT_MS
  );

  const payload = {
    fullName: lead.fullName || lead.name,
    name: lead.fullName || lead.name,
    phone: lead.mobile || lead.phone,
    mobile: lead.mobile || lead.phone,
    email: lead.email,
    serviceRequirement: interestedIn,
    interestedIn,
    interestedServices,
    preferredContactMethod,
    message: lead.message,
    location: lead.location || null,
    city: city || null,
    sourceForm,
    channel: channel || "website",
    source: {
      brand: "i_vantage",
      channel: channel || "website",
      source_form: sourceForm,
      external_id: lead._id.toString(),
    },
    metadata: metadata || null,
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: "error",
    });

    if (!response.ok) {
      console.error(
        `[ContactFormWebhook] Delivery rejected with HTTP ${response.status}.`
      );
      throw new ApiError(
        502,
        `Contact form delivery failed (HTTP ${response.status}). Please try again or contact us directly.`
      );
    }

    return { status: response.status };
  } catch (error) {
    if (error instanceof ApiError) throw error;

    const reason =
      error?.name === "AbortError" ? "request timed out" : "request failed";
    console.error(`[ContactFormWebhook] Delivery ${reason}.`);
    throw new ApiError(
      502,
      "Contact form delivery failed. Please try again or contact us directly."
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
