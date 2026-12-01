type AnalyticsValue = string | number | boolean;
export type IvcEvent =
  | "page_view"
  | "apply_click"
  | "form_start"
  | "form_submit"
  | "email_verified"
  | "registration_completed";

type IvcEventParams = {
  placement?:
    | "hero"
    | "how_it_works"
    | "short_form"
    | "registration_form"
    | "journey"
    | "platform"
    | "who"
    | "sticky";
  channel?: string;
};

declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
    gtag?: (
      command: "event",
      eventName: string,
      params?: Record<string, AnalyticsValue>
    ) => void;
    fbq?: (
      action: "track",
      eventName: string,
      params?: Record<string, AnalyticsValue>
    ) => void;
  }
}

const META_EVENTS: Partial<Record<IvcEvent, string>> = {
  page_view: "PageView",
  form_submit: "Lead",
  registration_completed: "CompleteRegistration",
};

export function trackIvcEvent(eventName: IvcEvent, params: IvcEventParams = {}) {
  if (typeof window === "undefined") return;

  const eventParams: Record<string, AnalyticsValue> = {
    program: "i_vantage_consultants",
    ...params,
  };
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: eventName, ...eventParams });
  window.gtag?.("event", eventName, eventParams);

  const metaEvent = META_EVENTS[eventName];
  if (metaEvent) window.fbq?.("track", metaEvent, eventParams);
}
