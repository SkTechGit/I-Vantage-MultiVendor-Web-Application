import React, { memo } from "react";
import { Building2, Award, Compass, ShieldCheck } from "lucide-react";
import { TeamTab } from "./team.types";

export interface TeamMetricsCardsProps {
  totalAdminsCount: number;
  activeAdminsCount: number;
  totalVendorsCount: number;
  activeVendorsCount: number;
  loggedInVendorsCount: number;
  totalProfessionalsCount: number;
  activeProfessionalsCount: number;
  loggedInProfessionalsCount: number;
  totalConsultantsCount: number;
  activeConsultantsCount: number;
  loggedInConsultantsCount: number;
  activeTab: TeamTab;
  onSelectTab: (tab: TeamTab) => void;
}

export default memo(function TeamMetricsCards({
  totalAdminsCount,
  activeAdminsCount,
  totalVendorsCount,
  activeVendorsCount,
  loggedInVendorsCount,
  totalProfessionalsCount,
  activeProfessionalsCount,
  loggedInProfessionalsCount,
  totalConsultantsCount,
  activeConsultantsCount,
  loggedInConsultantsCount,
  activeTab,
  onSelectTab,
}: TeamMetricsCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Super Admins */}
      <button
        type="button"
        onClick={() => onSelectTab("members")}
        className={`group text-left cursor-pointer rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
          activeTab === "members"
            ? "border-[#1E5BFF] ring-2 ring-blue-100"
            : "border-slate-200 hover:border-blue-300"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Super Admins
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E5BFF] transition group-hover:scale-110">
            <ShieldCheck size={18} />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="text-3xl font-extrabold text-[#0A1F66]">{totalAdminsCount}</p>
          <span className="text-xs font-semibold text-slate-400">Role: Admin</span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>{activeAdminsCount} Active Admins</span>
          <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0A1F66]">
            Governance
          </span>
        </div>
      </button>

      {/* 2. Coworking Vendors */}
      <button
        type="button"
        onClick={() => onSelectTab("vendors")}
        className={`group text-left cursor-pointer rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
          activeTab === "vendors"
            ? "border-[#1E5BFF] ring-2 ring-blue-100"
            : "border-slate-200 hover:border-blue-300"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Coworking Vendors
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E5BFF] transition group-hover:scale-110">
            <Building2 size={18} />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="text-3xl font-extrabold text-[#0A1F66]">{totalVendorsCount}</p>
          <span className="text-xs font-semibold text-slate-400">
            ({activeVendorsCount} Active)
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>{loggedInVendorsCount} Logged In</span>
          <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1E5BFF]">
            Partners
          </span>
        </div>
      </button>

      {/* 3. Verified Professionals */}
      <button
        type="button"
        onClick={() => onSelectTab("professionals")}
        className={`group text-left cursor-pointer rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
          activeTab === "professionals"
            ? "border-purple-500 ring-2 ring-purple-100"
            : "border-slate-200 hover:border-purple-300"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Verified Professionals
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-600 transition group-hover:scale-110">
            <Award size={18} />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="text-3xl font-extrabold text-[#0A1F66]">{totalProfessionalsCount}</p>
          <span className="text-xs font-semibold text-slate-400">
            ({activeProfessionalsCount} Active)
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>{loggedInProfessionalsCount} Logged In</span>
          <span className="rounded-md bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
            Advisors
          </span>
        </div>
      </button>

      {/* 4. i-VC Consultants */}
      <button
        type="button"
        onClick={() => onSelectTab("consultants")}
        className={`group text-left cursor-pointer rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
          activeTab === "consultants"
            ? "border-[#F4A900] ring-2 ring-amber-100"
            : "border-slate-200 hover:border-amber-300"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            i-VC Consultants
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#D99000] transition group-hover:scale-110">
            <Compass size={18} />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="text-3xl font-extrabold text-[#0A1F66]">{totalConsultantsCount}</p>
          <span className="text-xs font-semibold text-slate-400">
            ({activeConsultantsCount} Active)
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>{loggedInConsultantsCount} Logged In</span>
          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0A1F66] border border-amber-200/70">
            i-VC Portal
          </span>
        </div>
      </button>
    </div>
  );
});
