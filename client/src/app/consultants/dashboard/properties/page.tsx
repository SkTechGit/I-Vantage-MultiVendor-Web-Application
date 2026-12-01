"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  MapPin,
  Layers,
  Users,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { propertiesApi, Property } from "@/lib/properties.api";

export default function ConsultantMyPropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchProperties = useCallback(async () => {
    try {
      const res = await propertiesApi.getMyProperties({
        page,
        limit: 15,
        search,
      });
      setProperties(res.properties || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalCount(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed loading assigned properties");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    let ignore = false;
    propertiesApi
      .getMyProperties({
        page,
        limit: 15,
        search,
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
          setError(err?.response?.data?.message || "Failed loading assigned properties");
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [page, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Building2 className="w-7 h-7 text-[#1E5BFF]" />
          My Assigned Properties
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Commercial properties assigned to you. Incoming listing enquiries for these spaces are routed directly to your dashboard.
        </p>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by property name, address, or locality..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading your properties...</div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-sm">{error}</div>
        ) : properties.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-slate-700 font-medium text-sm">No properties assigned yet</p>
            <p className="text-slate-400 text-xs max-w-sm mx-auto">
              Once the i-VANTAGE operations team assigns commercial properties to your portfolio, they will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {properties.map((p) => (
              <div
                key={p._id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/75 transition"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/consultants/dashboard/properties/${p._id}`}
                      className="font-bold text-slate-900 hover:text-[#1E5BFF] transition text-base"
                    >
                      {p.name}
                    </Link>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Assigned
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {p.address}, {p.area}, <span className="capitalize">{p.city}</span>
                  </p>
                </div>

                <div className="flex items-center gap-6 shrink-0">
                  <div className="text-center">
                    <p className="text-xs text-slate-400 uppercase font-semibold">Listings</p>
                    <p className="text-base font-bold text-slate-800">{p.linkedListingsCount || 0}</p>
                  </div>

                  <div className="text-center">
                    <p className="text-xs text-slate-400 uppercase font-semibold">Open Leads</p>
                    <p className="text-base font-bold text-[#1E5BFF]">{p.openLeadsCount || 0}</p>
                  </div>

                  <Link
                    href={`/consultants/dashboard/properties/${p._id}`}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                  >
                    View Details
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </Link>
                </div>
              </div>
            ))}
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
    </div>
  );
}
