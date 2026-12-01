"use client";

import { useState } from "react";
import CRMTable from "@/modules/crm/components/CRMTable";
import MarketplaceLeadAssignments from "@/modules/crm/components/MarketplaceLeadAssignments";

export default function CRMPage() {
  const [view, setView] = useState<"crm" | "marketplace">("crm");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setView("crm")}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${view === "crm" ? "bg-blue-700 text-white" : "border bg-white text-slate-700"}`}
        >
          CRM
        </button>
        <button
          type="button"
          onClick={() => setView("marketplace")}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${view === "marketplace" ? "bg-blue-700 text-white" : "border bg-white text-slate-700"}`}
        >
          i-VC Lead Assignments
        </button>
      </div>
      {view === "crm" ? <CRMTable /> : <MarketplaceLeadAssignments />}
    </div>
  );
}
