"use client";

export interface CrmAttributionMetadata {
  [key: string]: string | undefined;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  landing_page?: string;
}

const UTM_STORAGE_KEY = "iv_crm_utm";

function inferChannel(utmSource: string, utmMedium: string): string {
  const src = utmSource.toLowerCase();
  const med = utmMedium.toLowerCase();

  if (src.includes("google") && (med.includes("cpc") || med.includes("ppc") || med.includes("paid") || src === "google_ads")) {
    return "google_ads";
  }
  if (src.includes("whatsapp") || med.includes("whatsapp")) return "whatsapp";
  if (src.includes("chatbot") || med.includes("chatbot")) return "chatbot";
  if (src === "manual" || med === "manual") return "manual";
  if (
    src.includes("meta") ||
    src.includes("facebook") ||
    src.includes("fb") ||
    src.includes("instagram") ||
    src === "ig"
  ) {
    return "meta_ads";
  }
  if (med === "referral" || src === "referral") return "referral";
  return "website";
}

/**
 * Captures UTM parameters (with sessionStorage fallback across page navigations)
 * and the current landing_page URL for CRM lead attribution.
 */
export function getCrmAttribution(): {
  channel: string;
  metadata: CrmAttributionMetadata | undefined;
} {
  if (typeof window === "undefined") {
    return { channel: "website", metadata: undefined };
  }

  let stored: Record<string, string> = {};
  try {
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) || {};
  } catch {}

  const params = new URLSearchParams(window.location.search);
  const currentUtms: Record<string, string> = {
    utm_source: params.get("utm_source") || "",
    utm_medium: params.get("utm_medium") || "",
    utm_campaign: params.get("utm_campaign") || "",
    utm_term: params.get("utm_term") || "",
    utm_content: params.get("utm_content") || "",
  };

  const merged: Record<string, string> = {
    utm_source: currentUtms.utm_source || stored.utm_source || "",
    utm_medium: currentUtms.utm_medium || stored.utm_medium || "",
    utm_campaign: currentUtms.utm_campaign || stored.utm_campaign || "",
    utm_term: currentUtms.utm_term || stored.utm_term || "",
    utm_content: currentUtms.utm_content || stored.utm_content || "",
  };

  if (Object.values(currentUtms).some(Boolean)) {
    try {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }

  const landingPage = window.location.href;
  const metadata: CrmAttributionMetadata = {
    ...(merged.utm_source ? { utm_source: merged.utm_source } : {}),
    ...(merged.utm_medium ? { utm_medium: merged.utm_medium } : {}),
    ...(merged.utm_campaign ? { utm_campaign: merged.utm_campaign } : {}),
    ...(merged.utm_term ? { utm_term: merged.utm_term } : {}),
    ...(merged.utm_content ? { utm_content: merged.utm_content } : {}),
    ...(landingPage ? { landing_page: landingPage } : {}),
  };

  return {
    channel: inferChannel(merged.utm_source, merged.utm_medium),
    metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
  };
}
