"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  Filter,
  Plus,
  UserCheck,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  CheckCircle2,
  Clock,
  Layers,
  Users,
} from "lucide-react";
import { propertiesApi, Property, AllocationConsultant } from "@/lib/properties.api";

export default function AdminPropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [debouncedCity, setDebouncedCity] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setDebouncedCity(cityFilter);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, cityFilter]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Assign Modal State
  const [assignModalProperty, setAssignModalProperty] = useState<Property | null>(null);
  const [consultants, setConsultants] = useState<AllocationConsultant[]>([]);
  const [selectedConsultantId, setSelectedConsultantId] = useState<string>("");
  const [assignReason, setAssignReason] = useState("");
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState("");

  // Create Property Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    address: "",
    city: "",
    area: "",
    partnerName: "",
    partnerPhone: "",
    partnerEmail: "",
    notes: "",
  });
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState("");

  const fetchProperties = useCallback(async () => {
    try {
      const res = await propertiesApi.getAdminProperties({
        page,
        limit: 15,
        search: debouncedSearch,
        status: statusFilter,
        city: debouncedCity,
      });
      setProperties(res.properties || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalCount(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed loading properties");
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, debouncedCity]);

  useEffect(() => {
    let ignore = false;
    propertiesApi
      .getAdminProperties({
        page,
        limit: 15,
        search: debouncedSearch,
        status: statusFilter,
        city: debouncedCity,
      })
      .then((res) => {
        if (!ignore) {
          setProperties(res.properties || []);
          setTotalPages(res.pagination?.totalPages || 1);
          setTotalCount(res.pagination?.total || 0);
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!ignore) {
          setError(err?.response?.data?.message || "Failed loading properties");
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [page, debouncedSearch, statusFilter, debouncedCity]);

  // Load consultants for assignment
  useEffect(() => {
    propertiesApi
      .getAllocationMatrix()
      .then((data) => {
        if (data?.consultants) {
          setConsultants(data.consultants);
        }
      })
      .catch(() => {});
  }, []);

  const openAssignModal = (property: Property) => {
    setAssignModalProperty(property);
    setSelectedConsultantId(
      typeof property.consultantId === "object" && property.consultantId?._id
        ? property.consultantId._id
        : ""
    );
    setAssignReason("");
    setAssignError("");
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalProperty) return;
    setAssignSubmitting(true);
    setAssignError("");

    try {
      await propertiesApi.assignProperty(assignModalProperty._id, {
        consultantId: selectedConsultantId || null,
        reason: assignReason,
      });
      setAssignModalProperty(null);
      await fetchProperties();
    } catch (err: any) {
      setAssignError(err?.response?.data?.message || "Failed assigning consultant to property");
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSubmitting(true);
    setCreateError("");

    try {
      await propertiesApi.createProperty({
        name: createForm.name,
        address: createForm.address,
        city: createForm.city.toLowerCase(),
        area: createForm.area,
        partner: {
          name: createForm.partnerName,
          phone: createForm.partnerPhone,
          email: createForm.partnerEmail,
        },
        notes: createForm.notes,
      });
      setCreateModalOpen(false);
      setCreateForm({
        name: "",
        address: "",
        city: "",
        area: "",
        partnerName: "",
        partnerPhone: "",
        partnerEmail: "",
        notes: "",
      });
      await fetchProperties();
    } catch (err: any) {
      setCreateError(err?.response?.data?.message || "Failed creating property");
    } finally {
      setCreateSubmitting(false);
    }
  };

  const selectedConsultantObj = consultants.find((c) => c.consultantId === selectedConsultantId);
  const isOverCapacity =
    selectedConsultantObj && selectedConsultantObj.assignedPropertyCount >= selectedConsultantObj.capacityTarget;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Building2 className="w-7 h-7 text-[#1E5BFF]" />
            Property Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage commercial workspace properties, dynamic i-VC assignments, and live listings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/consultants/allocation"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Layers className="w-4 h-4 text-slate-500" />
            Allocation Matrix
          </Link>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E5BFF] text-white text-sm font-medium hover:bg-blue-600 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Property
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search properties by name, address, area..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">All Statuses</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned (Pool)</option>
            <option value="on_hold">On Hold</option>
            <option value="archived">Archived</option>
          </select>

          <input
            type="text"
            placeholder="Filter by city..."
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 w-36"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading properties...</div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-sm">{error}</div>
        ) : properties.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-slate-600 font-medium">No properties found</p>
            <p className="text-slate-400 text-xs">Create your first property or adjust filter criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Property</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Assigned Consultant</th>
                  <th className="px-5 py-3 text-center">Listings</th>
                  <th className="px-5 py-3 text-center">Open Leads</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {properties.map((p) => {
                  const consultant = typeof p.consultantId === "object" ? p.consultantId : null;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/75 transition">
                      <td className="px-5 py-4">
                        <Link
                          href={`/admin/properties/${p._id}`}
                          className="font-medium text-slate-900 hover:text-[#1E5BFF] transition flex items-center gap-1.5"
                        >
                          {p.name}
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </Link>
                        <p className="text-xs text-slate-400 truncate max-w-xs">{p.address}</p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="capitalize font-medium text-slate-800">{p.city}</span>
                        <p className="text-xs text-slate-400">{p.area}</p>
                      </td>
                      <td className="px-5 py-4">
                        {consultant ? (
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-blue-100 text-[#1E5BFF] flex items-center justify-center font-bold text-xs shrink-0">
                              {consultant.fullName?.[0] || "C"}
                            </div>
                            <div>
                              <p className="text-xs font-medium text-slate-900 leading-tight">
                                {consultant.fullName}
                              </p>
                              <p className="text-[10px] text-slate-400">{consultant.email}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            Unassigned (Pool)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-center font-medium text-slate-700">
                        {p.linkedListingsCount || 0}
                      </td>
                      <td className="px-5 py-4 text-center font-medium text-slate-700">
                        {p.openLeadsCount || 0}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            p.status === "assigned"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : p.status === "unassigned"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right space-x-2">
                        <button
                          onClick={() => openAssignModal(p)}
                          className="px-2.5 py-1 text-xs font-medium rounded border border-blue-200 text-[#1E5BFF] hover:bg-blue-50 transition"
                        >
                          Assign / Change
                        </button>
                        <Link
                          href={`/admin/properties/${p._id}`}
                          className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 text-slate-700 hover:bg-slate-100 transition inline-block"
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {properties.length} of {totalCount} properties
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-200 bg-white disabled:opacity-50 hover:bg-slate-50"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-200 bg-white disabled:opacity-50 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Assign / Change Consultant Modal */}
      {assignModalProperty && (
        <div className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="my-auto bg-white rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-modal-in">
            <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Assign / Change Consultant</h3>
                <p className="text-xs text-slate-500 truncate">{assignModalProperty.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAssignModalProperty(null)}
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target Consultant
                </label>
                <select
                  value={selectedConsultantId}
                  onChange={(e) => setSelectedConsultantId(e.target.value)}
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

              {/* Capacity Warning Banner */}
              {isOverCapacity && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Capacity Target Exceeded
                  </div>
                  <p>
                    This consultant currently manages {selectedConsultantObj.assignedPropertyCount} properties
                    (target: {selectedConsultantObj.capacityTarget}). You must provide a justification reason
                    below to proceed.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Assignment Justification / Reason {isOverCapacity && <span className="text-rose-500">*</span>}
                </label>
                <textarea
                  rows={3}
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  placeholder={
                    isOverCapacity
                      ? "Explain why this property is being assigned over capacity limit..."
                      : "Optional note or reason for assignment history..."
                  }
                  required={isOverCapacity}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-lg text-xs text-slate-500 space-y-1">
                <p className="font-semibold text-slate-700">Transactional Actions:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Append-only history updated with timestamp & actor</li>
                  <li>Linked listings (without overrides) re-assigned</li>
                  <li>Open active leads re-allocated to new consultant</li>
                  <li>Original lead attribution preserved permanently</li>
                </ul>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalProperty(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignSubmitting || (isOverCapacity && !assignReason.trim())}
                  className="px-4 py-2 rounded-lg bg-[#1E5BFF] text-white text-sm font-medium hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {assignSubmitting ? "Applying..." : "Confirm Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Property Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="my-auto bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-modal-in">
            <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Create New Property</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateModalOpen(false)}
                className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
              {createError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Property Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cyber City Tech Park, Tower A"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Address *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Full street address"
                  value={createForm.address}
                  onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Gurgaon"
                    value={createForm.city}
                    onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Area *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. DLF Phase 2"
                    value={createForm.area}
                    onChange={(e) => setCreateForm({ ...createForm, area: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-800 mb-2">Partner / Landlord Details (Optional)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Name"
                    value={createForm.partnerName}
                    onChange={(e) => setCreateForm({ ...createForm, partnerName: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Phone"
                    value={createForm.partnerPhone}
                    onChange={(e) => setCreateForm({ ...createForm, partnerPhone: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs"
                  />
                  <input
                    type="email"
                    placeholder="Email"
                    value={createForm.partnerEmail}
                    onChange={(e) => setCreateForm({ ...createForm, partnerEmail: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Internal Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Ops notes or access specifications..."
                  value={createForm.notes}
                  onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-2 rounded-lg bg-[#1E5BFF] text-white text-sm font-medium hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {createSubmitting ? "Creating..." : "Create Property"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
