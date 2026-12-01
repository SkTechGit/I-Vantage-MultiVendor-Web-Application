"use client";

import { AlertCircle } from "lucide-react";
import { getLogoutReasonMessage } from "@/lib/portal-config";

export default function PortalLogoutNotice({
  reason,
  className = "",
}: {
  reason: string | null;
  className?: string;
}) {
  const message = getLogoutReasonMessage(reason);
  if (!message) return null;

  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 shadow-xs ${className}`}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
