"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  UserCheck,
  History,
  Layers,
  Users,
  AlertTriangle,
  Clock,
  ExternalLink,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { propertiesApi, Property, AllocationConsultant } from "@/lib/properties.api";

export default function AdminPropertyDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Assign Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [consultants, setConsultants] = useState<AllocationConsultant[]>([]);
  const [consultantsLoading, setConsultantsLoading] = useState(true);
  const [consultantsError, setConsultantsError] = useState("");
  const [consultantsReload, setConsultantsReload] = useState(0);
  const [selectedConsultantId, setSelectedConsultantId] = useState("");
  const [assignReason, setAssignReason] = useState("");
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState("");

  const loadProperty = useCallback(async () => {
    if (!id) return;
    try {
      const data = await propertiesApi.getAdminPropertyById(id);
      setProperty(data);
      const currentCId =
        typeof data.consultantId === "object" && data.consultantId?._id
          ? data.consultantId._id
          : "";
      setSelectedConsultantId(currentCId);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed loading property details");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    propertiesApi
      .getAdminPropertyById(id)
      .then((data) => {
        if (!ignore) {
          setProperty(data);
          const currentCId =
            typeof data.consultantId === "object" && data.consultantId?._id
              ? data.consultantId._id
              : "";
          setSelectedConsultantId(currentCId);
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!ignore) {
          setError(err?.response?.data?.message || "Failed loading property details");
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    propertiesApi
      .getAllocationMatrix()
      .then((data) => {
        if (!Array.isArray(data?.consultants)) {
          throw new Error("The consultant allocation response was not in the expected format.");
        }
        if (active) {
          setConsultants(data.consultants);
          setConsultantsError("");
        }
      })
      .catch((err: unknown) => {
        const requestError = err as { response?: { data?: { message?: string } } };
        if (active) {
          setConsultantsError(
            requestError.response?.data?.message ||
              (err instanceof Error ? err.message : "Could not load active consultants.")
          );
        }
      })
      .finally(() => {
        if (active) setConsultantsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [consultantsReload]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setAssignSubmitting(true);
    setAssignError("");

    try {
      await propertiesApi.assignProperty(id, {
        consultantId: selectedConsultantId || null,
        reason: assignReason,
      });
      setAssignModalOpen(false);
      setAssignReason("");
      await loadProperty();
    } catch (err: any) {
      setAssignError(err?.response?.data?.message || "Failed reassigning property");
    } finally {
      setAssignSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-slate-500 text-sm">Loading property details...</div>;
  }

  if (error || !property) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-rose-600 font-medium text-sm">{error || "Property not found"}</p>
        <Link
          href="/admin/properties"
          className="inline-flex items-center gap-1.5 text-xs text-[#1E5BFF] hover:underline"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Properties
        </Link>
      </div>
    );
  }

  const consultant = typeof property.consultantId === "object" ? property.consultantId : null;
  const partner = property.partner || {};
  const selectedConsultantObj = consultants.find((c) => c.consultantId === selectedConsultantId);
  const isOverCapacity =
    selectedConsultantObj && selectedConsultantObj.assignedPropertyCount >= selectedConsultantObj.capacityTarget;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Back button & Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/admin/properties"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Property Portfolio
        </Link>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
            property.status === "assigned"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : property.status === "unassigned"
              ? "bg-amber-50 text-amber-700 border border-amber-200"
              : "bg-slate-100 text-slate-700 border border-slate-200"
          }`}
        >
          {property.status}
        </span>
      </div>

      {/* Main Header Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-7 h-7 text-[#1E5BFF]" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{property.name}</h1>
          </div>
          <p className="text-sm text-slate-500 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            {property.address}, {property.area}, <span className="capitalize">{property.city}</span>
          </p>
        </div>

        {/* Assigned Consultant Box */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-4 min-w-[280px]">
          <div className="w-12 h-12 rounded-full bg-blue-100 text-[#1E5BFF] flex items-center justify-center font-bold text-base shrink-0">
            {consultant ? consultant.fullName?.[0] || "C" : "?"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Assigned i-VC
            </p>
            {consultant ? (
              <>
                <p className="text-sm font-bold text-slate-900 truncate">{consultant.fullName}</p>
                <p className="text-xs text-slate-500 truncate">{consultant.email}</p>
              </>
            ) : (
              <p className="text-xs font-semibold text-amber-700">Unassigned (Superadmin Pool)</p>
            )}
          </div>
          <button
            onClick={() => {
              setAssignReason("");
              setAssignError("");
              setAssignModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1E5BFF] text-white hover:bg-blue-600 transition shadow-sm shrink-0"
          >
            Change
          </button>
        </div>
      </div>

      {/* Partner & Operational Notes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Partner Info */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#1E5BFF]" />
            Landlord / Partner Contact
          </h2>
          {partner.name || partner.phone || partner.email ? (
            <div className="space-y-1.5 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">{partner.name || "N/A"}</p>
              {partner.phone && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {partner.phone}
                </p>
              )}
              {partner.email && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  {partner.email}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No partner contact recorded.</p>
          )}
        </div>

        {/* Operational Notes */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3 md:col-span-2">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Operational & Access Notes
          </h2>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">
            {property.notes || "No notes recorded for this property."}
          </p>
        </div>
      </div>

      {/* Append-only Assignment History Timeline */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <History className="w-5 h-5 text-[#1E5BFF]" />
          Append-only Assignment History
        </h2>
        <p className="text-xs text-slate-500">
          Permanent chronological log of all consultant assignments and reassignments with reason and actor.
        </p>

        {!property.assignmentHistory || property.assignmentHistory.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No historical assignment events recorded.</p>
        ) : (
          <div className="space-y-3 pt-2">
            {property.assignmentHistory.map((hist, idx) => {
              const histC = typeof hist.consultantId === "object" ? hist.consultantId : null;
              const histActor = typeof hist.assignedBy === "object" ? hist.assignedBy : null;
              const isActive = !hist.to;

              return (
                <div
                  key={hist._id || idx}
                  className={`p-4 rounded-xl border transition ${
                    isActive
                      ? "bg-blue-50/40 border-blue-200"
                      : "bg-slate-50/50 border-slate-200"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-2.5 h-2.5 rounded-full ${
                          isActive ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      />
                      <span className="text-sm font-bold text-slate-900">
                        {histC ? histC.fullName : "Consultant"}
                      </span>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Active Current Handler
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {new Date(hist.from).toLocaleDateString()}
                        {" → "}
                        {hist.to ? new Date(hist.to).toLocaleDateString() : "Present"}
                      </span>
                    </div>
                  </div>

                  {hist.reason && (
                    <p className="text-xs text-slate-600 mt-2 pl-4 border-l-2 border-slate-300 italic">
                      &ldquo;{hist.reason}&rdquo;
                    </p>
                  )}

                  {histActor && (
                    <p className="text-[11px] text-slate-400 mt-2">
                      Assigned by: <span className="font-medium text-slate-600">{histActor.fullName || histActor.email}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Linked Listings Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#1E5BFF]" />
              Linked Marketplace Listings ({property.listings?.length || 0})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Listings hosted inside this commercial property. Reassigning this property updates effective handler for listings without manual override.
            </p>
          </div>
        </div>

        {!property.listings || property.listings.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No listings currently mapped to this property.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Listing Title</th>
                  <th className="px-4 py-2.5">Base Price</th>
                  <th className="px-4 py-2.5">Live Status</th>
                  <th className="px-4 py-2.5">Availability</th>
                  <th className="px-4 py-2.5">Advisor Mapping</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {property.listings.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <Link
                        href={`/admin/listings`}
                        className="hover:text-[#1E5BFF] transition flex items-center gap-1"
                      >
                        {l.title}
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      ₹{l.pricing?.basePrice?.toLocaleString()} / {l.pricing?.unit}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          l.isLive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {l.isLive ? "LIVE" : "OFFLINE"}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize">{l.availability}</td>
                    <td className="px-4 py-3">
                      {l.consultantOverrideId ? (
                        <span className="text-amber-700 font-semibold text-[11px] bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          Manual Override Set
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[11px]">Inherited from Property</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Linked Open Leads Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Users className="w-5 h-5 text-[#1E5BFF]" />
          Recent Open Leads ({property.openLeads?.length || 0})
        </h2>
        <p className="text-xs text-slate-500">
          Active prospective clients for this property. When property is reassigned, these open leads automatically transfer to the new consultant handler while original attribution remains intact.
        </p>

        {!property.openLeads || property.openLeads.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No active open leads currently on this property.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Client Name</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5">Lead Status</th>
                  <th className="px-4 py-2.5">Received Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {property.openLeads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">{lead.name}</td>
                    <td className="px-4 py-3 text-slate-500">
                      <p>{lead.phone}</p>
                      <p className="text-[10px] text-slate-400">{lead.email}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">{lead.source?.replace("_", " ")}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign / Change Consultant Modal */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="my-auto bg-white rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-modal-in">
            <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Assign / Change Consultant</h3>
                <p className="text-xs text-slate-500 truncate">{property.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAssignModalOpen(false)}
                className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
              {assignError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {assignError}
                </div>
              )}

              {consultantsLoading && (
                <p className="text-xs text-slate-500">Loading active consultants...</p>
              )}
              {consultantsError && (
                <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <p>{consultantsError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setConsultantsLoading(true);
                      setConsultantsError("");
                      setConsultantsReload((attempt) => attempt + 1);
                    }}
                    className="mt-2 font-semibold underline"
                  >
                    Retry consultant list
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target Consultant Handler
                </label>
                <select
                  value={selectedConsultantId}
                  onChange={(e) => setSelectedConsultantId(e.target.value)}
                  disabled={consultantsLoading || Boolean(consultantsError)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Unassigned (Return to Superadmin Pool)</option>
                  {consultants.map((c) => (
                    <option key={c.consultantId} value={c.consultantId}>
                      {c.fullName} ({c.assignedPropertyCount} / {c.capacityTarget} properties)
                    </option>
                  ))}
                </select>
              </div>

              {isOverCapacity && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Capacity Target Exceeded
                  </div>
                  <p>
                    {selectedConsultantObj.fullName} currently handles {selectedConsultantObj.assignedPropertyCount} properties
                    (target: {selectedConsultantObj.capacityTarget}). A justification reason is required to reassign this property.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Justification / Reassignment Reason {isOverCapacity && <span className="text-rose-500">*</span>}
                </label>
                <textarea
                  rows={3}
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  placeholder={
                    isOverCapacity
                      ? "Explain why this property is being assigned over target capacity..."
                      : "Optional note or reason for history log..."
                  }
                  required={isOverCapacity}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-lg text-xs text-slate-500 space-y-1">
                <p className="font-semibold text-slate-700">Transactional Commit Operations:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Append-only history closes current row and opens new row</li>
                  <li>Linked listings without manual override are re-pointed</li>
                  <li>Open active leads transfer to new handler automatically</li>
                  <li>Original consultant attribution is preserved permanently</li>
                </ul>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    assignSubmitting ||
                    consultantsLoading ||
                    Boolean(consultantsError) ||
                    (isOverCapacity && !assignReason.trim())
                  }
                  className="px-4 py-2 rounded-lg bg-[#1E5BFF] text-white text-sm font-medium hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {assignSubmitting ? "Applying..." : "Confirm Reassignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
