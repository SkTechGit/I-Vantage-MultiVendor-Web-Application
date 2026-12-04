"use client";

import { useReportWebVitals } from "next/web-vitals";

type Metric = Parameters<typeof useReportWebVitals>[0] extends (metric: infer T) => void
  ? T
  : never;

type VitalsDataLayer = Window & {
  dataLayer?: Array<Record<string, string | number>>;
};

function reportWebVital(metric: Metric) {
  if (typeof window === "undefined") return;

  const dataLayerWindow = window as VitalsDataLayer;
  const dataLayer = dataLayerWindow.dataLayer ?? (dataLayerWindow.dataLayer = []);
  dataLayer.push({
    event: "web_vital",
    metric_name: metric.name,
    metric_value: Number(metric.value.toFixed(3)),
    metric_delta: Number(metric.delta.toFixed(3)),
    metric_rating: metric.rating,
    navigation_type: metric.navigationType,
    metric_id: metric.id,
    page_path: window.location.pathname.slice(0, 256),
  });
}

export function WebVitalsReporter() {
  useReportWebVitals(reportWebVital);
  return null;
}
