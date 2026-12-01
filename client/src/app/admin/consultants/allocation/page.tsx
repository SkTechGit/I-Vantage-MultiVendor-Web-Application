"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Layers,
  Building2,
  Users,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { propertiesApi, AllocationMatrixData } from "@/lib/properties.api";

export default function AdminConsultantAllocationPage() {
  const [data, setData] = useState<AllocationMatrixData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    propertiesApi
      .getAllocationMatrix()
      .then((res) => setData(res))
      .catch((err) => setError(err?.response?.data?.message || "Failed loading allocation matrix"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 text-sm">Loading allocation matrix...</div>;
  }

  if (error || !data) {
    return <div className="p-8 text-center text-rose-600 text-sm">{error || "No data available"}</div>;
  }

  const { summary, consultants } = data;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-7 h-7 text-[#1E5BFF]" />
            i-VC Property Allocation Matrix
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time portfolio load distribution across active independent consultants.
          </p>
        </div>

        <Link
          href="/admin/properties"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition shadow-sm"
        >
          <Building2 className="w-4 h-4 text-slate-500" />
          View All Properties
        </Link>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Properties</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalProperties}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Assigned to i-VCs</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{summary.assignedCount}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Unassigned (Pool)</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{summary.unassignedCount}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Consultants</p>
          <p className="text-2xl font-extrabold text-[#1E5BFF] mt-1">{summary.activeConsultantsCount}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm col-span-2 md:col-span-1">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Target Cap / i-VC</p>
          <p className="text-2xl font-extrabold text-slate-700 mt-1">{summary.capacityTargetDefault}</p>
        </div>
      </div>

      {/* Unassigned Warning Banner */}
      {summary.unassignedCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                {summary.unassignedCount} Commercial Properties Currently in Unassigned Pool
              </p>
              <p className="text-xs text-amber-700">
                These properties have no designated consultant handler. Enquiries fall back to the Superadmin pool.
              </p>
            </div>
          </div>
          <Link
            href="/admin/properties?status=unassigned"
            className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition shrink-0"
          >
            Assign Now
          </Link>
        </div>
      )}

      {/* Consultants Distribution Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Consultant Load Distribution</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Breakdown of properties and active leads assigned to each i-VC consultant.
            </p>
          </div>
        </div>

        {consultants.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-sm">No active consultants found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Consultant</th>
                  <th className="px-5 py-3">Assigned Properties</th>
                  <th className="px-5 py-3">Capacity Progress</th>
                  <th className="px-5 py-3 text-center">Open Leads</th>
                  <th className="px-5 py-3">Operating Cities</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consultants.map((c) => {
                  const pct = Math.min(100, c.capacityPercentage);
                  const isHigh = c.assignedPropertyCount >= c.capacityTarget;

                  return (
                    <tr key={c.consultantId} className="hover:bg-slate-50/75 transition">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-100 text-[#1E5BFF] flex items-center justify-center font-bold text-sm shrink-0">
                            {c.fullName?.[0] || "C"}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 leading-tight">{c.fullName}</p>
                            <p className="text-xs text-slate-400">{c.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-bold text-slate-900 text-base">
                        {c.assignedPropertyCount}{" "}
                        <span className="text-xs text-slate-400 font-normal">/ {c.capacityTarget} target</span>
                      </td>

                      <td className="px-5 py-4 w-60">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={`font-semibold ${
                                isHigh ? "text-amber-600" : "text-emerald-600"
                              }`}
                            >
                              {c.capacityPercentage}%
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {isHigh ? "At Capacity" : "Available"}
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isHigh ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-center font-bold text-slate-700">
                        {c.openLeadCount}
                      </td>

                      <td className="px-5 py-4">
                        {c.cities?.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {c.cities.map((city, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded text-[10px] font-medium capitalize bg-slate-100 text-slate-700"
                              >
                                {city}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">None assigned</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/admin/properties?consultantId=${c.consultantId}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E5BFF] hover:underline"
                        >
                          View Properties
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
