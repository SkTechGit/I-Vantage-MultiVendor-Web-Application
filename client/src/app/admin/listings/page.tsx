"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { marketplaceApi } from "@/lib/marketplace.api";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import { useRealtimeEvent, useRealtime } from "@/context/RealtimeContext";
import {
  Building2,
  Clock,
  Trash2,
  Edit,
  Search,
  MapPin,
  ExternalLink,
  Loader2,
  X,
  Sparkles,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import Image from "next/image";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 150, 200, 300, 500, 1000] as const;

interface ListingItem {
  _id: string;
  title: string;
  slug: string;
  vendorId: { _id: string; name: string; businessName?: string; email: string };
  categoryId: { name: string; slug: string };
  location: { city: string; area: string; address: string };
  pricing: { basePrice: number; currency: string; unit: string };
  capacity?: number;
  media: Array<{ mediaId: { secureUrl: string }; order: number }>;
  serviceIds?: Array<{ _id: string; name: string; price: number; unit?: string; size?: string }>;
  status: "draft" | "pending_review" | "approved" | "rejected";
  isLive: boolean;
  consultantOverrideId?: string | null;
  effectiveConsultantId?: string | null;
  createdAt: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === "object" && err !== null) {
    const maybeAxios = err as { response?: { data?: { message?: string } }; message?: string };
    if (maybeAxios.response?.data?.message) return maybeAxios.response.data.message;
    if (maybeAxios.message) return maybeAxios.message;
  }
  return fallback;
}

export default function AdminListingsPage() {
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [consultants, setConsultants] = useState<ConsultantProfilePrivate[]>([]);
  const [overrideTarget, setOverrideTarget] = useState<ListingItem | null>(null);
  const [overrideUserId, setOverrideUserId] = useState<string>("");
  const [overrideReason, setOverrideReason] = useState<string>("");
  const [savingOverride, setSavingOverride] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deletingListing, setDeletingListing] = useState(false);
  const { broadcastLocal } = useRealtime();
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const fetchCompleteAdminListings = useCallback(async (): Promise<ListingItem[]> => {
    const first = await marketplaceApi.getAdminListingsWithMeta({ page: 1, limit: 1000 });
    let allItems: ListingItem[] = first.listings || [];
    const totalPagesFromApi = first.pagination?.pages || 1;

    for (let pageStart = 2; pageStart <= totalPagesFromApi; pageStart += 5) {
      const extraPages = await Promise.all(
        Array.from(
          { length: Math.min(5, totalPagesFromApi - pageStart + 1) },
          (_, i) =>
            marketplaceApi.getAdminListingsWithMeta({
              page: pageStart + i,
              limit: 1000,
            })
        )
      );
      for (const pageRes of extraPages) {
        if (Array.isArray(pageRes.listings)) {
          allItems = allItems.concat(pageRes.listings);
        }
      }
    }

    return allItems;
  }, []);

  const fetchAllListings = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await fetchCompleteAdminListings();
        setListings(data);
      } catch (err: unknown) {
        console.error("Failed to load admin listings:", err);
      } finally {
        setLoading(false);
      }
    },
    [fetchCompleteAdminListings]
  );

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetchCompleteAdminListings(),
      consultantsApi.adminListProfiles({ status: "PUBLISHED" }).catch(() => []),
    ])
      .then(([data, profiles]) => {
        if (!ignore) {
          setListings(data);
          setConsultants(Array.isArray(profiles) ? profiles : []);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          console.error("Failed to load admin listings:", err);
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [fetchCompleteAdminListings]);

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget) return;
    setSavingOverride(true);
    try {
      await marketplaceApi.setAdminListingConsultantOverride(overrideTarget._id, {
        consultantOverrideId: overrideUserId || null,
        reason: overrideReason.trim() || "Admin listing advisor override",
      });
      setOverrideTarget(null);
      setOverrideUserId("");
      setOverrideReason("");
      await fetchAllListings(true);
      toast.success("Advisor override updated.");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to update advisor override"));
    } finally {
      setSavingOverride(false);
    }
  };

  // Debounced silent refetch for real-time events (prevents 2-3x redundant calls)
  const refetchTimerRef = useRef<NodeJS.Timeout | null>(null);
  useRealtimeEvent("listings", () => {
    if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
    refetchTimerRef.current = setTimeout(() => {
      fetchAllListings(true);
    }, 300);
  });

  const handleToggleLive = async (id: string, currentLive: boolean, status: string) => {
    if (!currentLive && status !== "approved") {
      toast.error("Only approved listings can be toggled LIVE. Please approve this property first.");
      return;
    }

    // Optimistic UI: flip toggle instantly before server responds
    setListings((prev) =>
      prev.map((l) => (l._id === id ? { ...l, isLive: !currentLive } : l))
    );
    // Instant 0ms local broadcast across all other open tabs on this device
    broadcastLocal("listings", "LISTING_STATUS_CHANGED", {
      listingId: id,
      isLive: !currentLive,
    });
    setTogglingId(id);
    try {
      await marketplaceApi.toggleLiveListing(id, !currentLive);
      // Silent background sync to get authoritative server state
      fetchAllListings(true);
    } catch (err: unknown) {
      // Revert optimistic update on failure
      setListings((prev) =>
        prev.map((l) => (l._id === id ? { ...l, isLive: currentLive } : l))
      );
      toast.error(getErrorMessage(err, "Failed to toggle live status"));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = (id: string, title: string) => {
    setDeleteTarget({ id, title });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeletingListing(true);
    // Optimistic: remove from list immediately
    setListings((prev) => prev.filter((l) => l._id !== id));
    broadcastLocal("listings", "LISTING_DELETED", { listingId: id });
    try {
      await marketplaceApi.deleteAdminListing(id);
      toast.success("Listing permanently deleted.");
      fetchAllListings(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to delete listing"));
      fetchAllListings(true);
    } finally {
      setDeletingListing(false);
      setDeleteTarget(null);
    }
  };

  const counts = useMemo(() => {
    return {
      all: listings.length,
      live: listings.filter((l) => l.isLive).length,
      pending: listings.filter((l) => l.status === "pending_review").length,
      approved: listings.filter((l) => l.status === "approved").length,
      rejected: listings.filter((l) => l.status === "rejected").length,
    };
  }, [listings]);

  const adminQuickTags = [
    { label: "Founder Quest", icon: "⚡" },
    { label: "Get Set Office", icon: "🏢" },
    { label: "REEON SPACES", icon: "🏢" },
    { label: "Saket", icon: "📍" },
    { label: "Green Park", icon: "📍" },
    { label: "Gurugram", icon: "📍" },
    { label: "Delhi", icon: "📍" },
    { label: "Noida", icon: "📍" },
  ];

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim();
    return listings.filter((item) => {
      const title = item.title?.toLowerCase() || "";
      const slug = item.slug?.toLowerCase() || "";
      const basePrice = String(item.pricing?.basePrice || "");
      const vendorName = item.vendorId?.name?.toLowerCase() || "";
      const vendorBiz = item.vendorId?.businessName?.toLowerCase() || "";
      const vendorEmail = item.vendorId?.email?.toLowerCase() || "";
      const city = item.location?.city?.toLowerCase() || "";
      const area = item.location?.area?.toLowerCase() || "";
      const address = item.location?.address?.toLowerCase() || "";
      const category = item.categoryId?.name?.toLowerCase() || "";

      const servicesMatch = item.serviceIds?.some(
        (svc) =>
          svc.name?.toLowerCase().includes(term) ||
          String(svc.price).includes(term)
      );

      const matchesSearch =
        !term ||
        title.includes(term) ||
        slug.includes(term) ||
        basePrice.includes(term) ||
        vendorName.includes(term) ||
        vendorBiz.includes(term) ||
        vendorEmail.includes(term) ||
        city.includes(term) ||
        area.includes(term) ||
        address.includes(term) ||
        category.includes(term) ||
        servicesMatch;

      if (!matchesSearch) return false;
      if (statusFilter === "all") return true;
      if (statusFilter === "live") return item.isLive;
      if (statusFilter === "pending") return item.status === "pending_review";
      if (statusFilter === "approved") return item.status === "approved";
      if (statusFilter === "rejected") return item.status === "rejected";
      return true;
    });
  }, [listings, search, statusFilter]);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const paginatedListings = useMemo(() => {
    return filtered.slice(startIndex, endIndex);
  }, [filtered, startIndex, endIndex]);

  const goToPage = (pageNum: number) => {
    const nextPage = Math.min(totalPages, Math.max(1, pageNum));
    setCurrentPage(nextPage);
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (tabId: string) => {
    setStatusFilter(tabId);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  return (
    <div className="w-full min-w-0 space-y-5 pb-12 max-w-full overflow-x-clip">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-black text-[#0A1F66]">
              All Coworking Properties (Cross-Vendor)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-[#1E5BFF] border border-blue-200 whitespace-nowrap">
              {listings.length} Total Spaces
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            SuperAdmin central database of all partner spaces across all cities with full CRUD &amp; live toggle permissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <Link
            href="/admin/listings/revisions"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A1F66] text-white text-xs font-bold hover:bg-[#1E5BFF] transition shadow-sm"
          >
            <Edit className="w-4 h-4" /> Revision Queue
          </Link>
          <Link
            href="/admin/approvals"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D99000] text-white text-xs font-bold hover:brightness-110 transition shadow-sm"
          >
            <Clock className="w-4 h-4" /> Review Queue ({counts.pending})
          </Link>
        </div>
      </div>

      {/* Search and Filter Control Center */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-2xs border border-slate-200/90 space-y-3.5">
        <div className="flex flex-col lg:flex-row gap-3.5 justify-between items-stretch lg:items-center">
          <div className="relative w-full lg:max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[#1E5BFF]" />
            <input
              type="text"
              placeholder="Search by property title, vendor name, email, city, area..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full text-xs sm:text-sm pl-10 pr-24 py-2.5 sm:py-3 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-[#1E5BFF] focus:border-[#1E5BFF] transition-all bg-slate-50/70 focus:bg-white font-medium"
            />
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
              {search && (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#0A1F66] text-white">
                {filtered.length} found
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
            {[
              { id: "all", label: "All Properties", count: counts.all },
              { id: "live", label: "Live Online", count: counts.live },
              { id: "pending", label: "Pending Review", count: counts.pending },
              { id: "approved", label: "Approved", count: counts.approved },
              { id: "rejected", label: "Rejected", count: counts.rejected },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleStatusFilterChange(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-[#0A1F66] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 border border-transparent"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    statusFilter === tab.id
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Quick Filter Tag Chips */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2.5 border-t border-slate-100 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#D99000]" /> Quick Search:
          </span>
          {adminQuickTags.map((item) => {
            const isActive = search.toLowerCase().trim() === item.label.toLowerCase();
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleSearchChange(isActive ? "" : item.label)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#1E5BFF] text-white font-bold"
                    : "bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1E5BFF] border border-transparent hover:border-blue-200"
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Pagination & Limit Control Strip */}
      {!loading && totalItems > 0 && (
        <div
          ref={listTopRef}
          className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-2xs text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 text-slate-600">
            <span>
              Showing{" "}
              <span className="font-extrabold text-[#0A1F66]">
                {startIndex + 1}–{endIndex}
              </span>{" "}
              of{" "}
              <span className="font-extrabold text-[#0A1F66]">{totalItems}</span>{" "}
              {totalItems === 1 ? "property" : "properties"}
            </span>
            <span className="text-slate-300 hidden sm:inline">|</span>
            <span className="text-[11px] font-semibold text-slate-500">
              Page {safePage} of {totalPages}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Show per page:
            </span>

            {/* Desktop/Tablet Multi-limit Pill Selector (10 -> 1000) */}
            <div className="hidden sm:flex flex-wrap items-center gap-1">
              {PAGE_SIZE_OPTIONS.map((limitOption) => (
                <button
                  key={limitOption}
                  type="button"
                  onClick={() => handlePageSizeChange(limitOption)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    pageSize === limitOption
                      ? "bg-[#0A1F66] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-[#1E5BFF]"
                  }`}
                >
                  {limitOption}
                </button>
              ))}
            </div>

            {/* Compact Select Dropdown on Small Mobile Screens */}
            <select
              aria-label="Listings per page"
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              className="sm:hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-[#0A1F66] outline-none focus:border-[#1E5BFF]"
            >
              {PAGE_SIZE_OPTIONS.map((limitOption) => (
                <option key={limitOption} value={limitOption}>
                  {limitOption} / page
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Listings Showcase Container (Zero Horizontal Scrollbar) */}
      {loading ? (
        <div className="flex items-center justify-center py-20 bg-white rounded-2xl border border-slate-200 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" />
          Loading marketplace properties...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300 p-8">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">No properties found</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {/* Desktop / Laptop Fixed-Width Table (No Horizontal Scrolling) */}
          <div className="hidden 2xl:block w-full min-w-0">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[31%]" />
                <col className="w-[25%]" />
                <col className="w-[13%]" />
                <col className="w-[14%]" />
                <col className="w-[17%]" />
              </colgroup>
              <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-3.5">Property &amp; Details</th>
                  <th className="px-3.5 py-3.5">Vendor &amp; Location</th>
                  <th className="px-3.5 py-3.5">Price &amp; Pax</th>
                  <th className="px-3.5 py-3.5">Status &amp; Live</th>
                  <th className="px-3.5 py-3.5 text-right">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {paginatedListings.map((item) => {
                  const coverImage =
                    item.media?.[0]?.mediaId?.secureUrl ||
                    "https://images.unsplash.com/photo-1497366216548-37526070297c";
                  const isToggling = togglingId === item._id;

                  return (
                    <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                      {/* 1. Property & Photos */}
                      <td className="px-3.5 py-3.5 align-top">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="relative w-14 h-11 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200/80">
                            <Image
                              src={coverImage}
                              alt={item.title}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span
                              className="font-bold text-slate-900 block text-[13px] leading-snug line-clamp-2"
                              title={item.title}
                            >
                              {item.title}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 min-w-0">
                              <span className="text-[10px] bg-blue-50 text-[#1E5BFF] px-1.5 py-0.5 rounded font-semibold max-w-[115px] truncate">
                                {item.categoryId?.name || "Space"}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                                • {item.media?.length || 0}{" "}
                                {item.media?.length === 1 ? "photo" : "photos"}
                              </span>
                              {item.slug && (
                                <span
                                  className="text-[10px] text-slate-400 font-mono hidden 2xl:inline-block max-w-[140px] truncate"
                                  title={item.slug}
                                >
                                  • /{item.slug}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Vendor & Location Combined Cleanly */}
                      <td className="px-3.5 py-3.5 align-top min-w-0">
                        <div className="min-w-0">
                          <div
                            className="font-bold text-slate-900 truncate"
                            title={
                              item.vendorId?.businessName ||
                              item.vendorId?.name ||
                              "Verified Coworking Partner"
                            }
                          >
                            {item.vendorId?.businessName ||
                              item.vendorId?.name ||
                              "Verified Coworking Partner"}
                          </div>
                          <div
                            className="text-[11px] text-slate-500 font-medium truncate"
                            title={item.vendorId?.email || "Coworking Partner"}
                          >
                            {item.vendorId?.email || "Coworking Partner"}
                          </div>
                        </div>

                        <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-start gap-1 min-w-0">
                          <MapPin className="w-3 h-3 text-[#1E5BFF] shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[11px] font-semibold text-slate-800 truncate"
                              title={`${item.location.area}, ${item.location.city.toUpperCase()}`}
                            >
                              {item.location.area}, {item.location.city.toUpperCase()}
                            </div>
                            <div
                              className="text-[10px] text-slate-400 truncate"
                              title={item.location.address}
                            >
                              {item.location.address}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Price & Pax */}
                      <td className="px-3.5 py-3.5 align-top">
                        <div className="font-bold text-[#0A1F66] whitespace-nowrap">
                          ₹{item.pricing?.basePrice?.toLocaleString("en-IN")}/
                          {item.pricing?.unit?.replace("per-", "") || "month"}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="whitespace-nowrap">{item.capacity || 1} Seats</span>
                          {item.serviceIds && item.serviceIds.length > 0 && (
                            <span
                              className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded whitespace-nowrap"
                              title={item.serviceIds
                                .map((s) => `${s.name}: ₹${s.price}`)
                                .join(", ")}
                            >
                              +{item.serviceIds.length} plans
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 4. Review Status & Dedicated Live Toggle */}
                      <td className="px-3.5 py-3.5 align-top">
                        <div className="space-y-2">
                          <div>
                            {item.status === "approved" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                                Approved
                              </span>
                            ) : item.status === "pending_review" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                <Clock className="w-3 h-3 shrink-0" /> Pending
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-100">
                                Rejected
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isToggling}
                              aria-label={item.isLive ? "Take listing offline" : "Set listing live"}
                              onClick={() => handleToggleLive(item._id, item.isLive, item.status)}
                              className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                                item.isLive ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-2xs transition-transform ${
                                  item.isLive ? "translate-x-5.5" : "translate-x-1"
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[10px] font-bold ${
                                item.isLive ? "text-emerald-600" : "text-slate-400"
                              }`}
                            >
                              {item.isLive ? "LIVE" : "OFFLINE"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 5. SuperAdmin Full CRUD Actions (Directly Visible, Zero Scroll) */}
                      <td className="px-3.5 py-3.5 align-middle text-right">
                        <div className="flex flex-wrap xl:flex-nowrap items-center justify-end gap-1.5">
                          {item.isLive && (
                            <Link
                              href={`/${item.location.city}/${item.categoryId?.slug || "space"}/${item.slug}`}
                              target="_blank"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                              title="View Public Page"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOverrideTarget(item);
                              setOverrideUserId(item.consultantOverrideId || "");
                              setOverrideReason("");
                            }}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                              item.consultantOverrideId
                                ? "border-blue-200 text-[#1E5BFF] bg-blue-50"
                                : "border-slate-200 text-slate-500 hover:text-[#1E5BFF] hover:bg-blue-50 hover:border-blue-200"
                            }`}
                            title="Assign Advisor Override"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            href={`/vendor/listings/${item._id}/edit`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#1E5BFF] hover:bg-blue-50 hover:border-blue-200 transition"
                            title="Edit Listing (Stays Live)"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(item._id, item.title)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition cursor-pointer"
                            title="Exclusive Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Responsive Cards (Zero Horizontal Scrollbar) */}
          <div className="2xl:hidden grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 bg-slate-50/40">
            {paginatedListings.map((item) => {
              const coverImage =
                item.media?.[0]?.mediaId?.secureUrl ||
                "https://images.unsplash.com/photo-1497366216548-37526070297c";
              const isToggling = togglingId === item._id;

              return (
                <div
                  key={item._id}
                  className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      <div className="relative w-16 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                        <Image
                          src={coverImage}
                          alt={item.title}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                          {item.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[10px] bg-blue-50 text-[#1E5BFF] px-1.5 py-0.5 rounded font-semibold">
                            {item.categoryId?.name || "Space"}
                          </span>
                          {item.status === "approved" ? (
                            <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-full">
                              Approved
                            </span>
                          ) : item.status === "pending_review" ? (
                            <span className="text-[10px] font-bold bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded-full">
                              Pending
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold bg-red-50 text-red-700 px-1.5 py-0.5 rounded-full">
                              Rejected
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] space-y-1 border-t border-slate-100 pt-2">
                      <p className="font-bold text-slate-800 truncate">
                        {item.vendorId?.businessName ||
                          item.vendorId?.name ||
                          "Verified Coworking Partner"}
                      </p>
                      <p className="text-slate-500 truncate">{item.vendorId?.email}</p>
                      <p className="text-slate-600 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#1E5BFF] shrink-0" />
                        <span className="truncate">
                          {item.location.area}, {item.location.city.toUpperCase()}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                      <div>
                        <span className="text-xs font-bold text-[#0A1F66]">
                          ₹{item.pricing?.basePrice?.toLocaleString("en-IN")}/
                          {item.pricing?.unit?.replace("per-", "") || "month"}
                        </span>
                        <span className="ml-2 text-[11px] text-slate-500">
                          {item.capacity || 1} Seats
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isToggling}
                          aria-label={item.isLive ? "Take listing offline" : "Set listing live"}
                          onClick={() => handleToggleLive(item._id, item.isLive, item.status)}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                            item.isLive ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              item.isLive ? "translate-x-4.5" : "translate-x-1"
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[10px] font-bold ${
                            item.isLive ? "text-emerald-600" : "text-slate-400"
                          }`}
                        >
                          {item.isLive ? "LIVE" : "OFF"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Direct Action Controls */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2.5">
                    {item.isLive && (
                      <Link
                        href={`/${item.location.city}/${item.categoryId?.slug || "space"}/${item.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOverrideTarget(item);
                        setOverrideUserId(item.consultantOverrideId || "");
                        setOverrideReason("");
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        item.consultantOverrideId
                          ? "border-blue-200 bg-blue-50 text-[#1E5BFF]"
                          : "border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-[#1E5BFF]"
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Advisor
                    </button>
                    <Link
                      href={`/vendor/listings/${item._id}/edit`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-[#1E5BFF] hover:bg-blue-50"
                    >
                      <Edit className="w-3.5 h-3.5" /> Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id, item.title)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Enterprise Pagination Bar Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span>
                Showing{" "}
                <span className="font-bold text-[#0A1F66]">
                  {startIndex + 1}–{endIndex}
                </span>{" "}
                of <span className="font-bold text-[#0A1F66]">{totalItems}</span>
              </span>
              {totalPages > 5 && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Go to:</span>
                  <select
                    aria-label="Jump to page"
                    value={safePage}
                    onChange={(e) => goToPage(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-[#0A1F66] outline-none focus:border-[#1E5BFF]"
                  >
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                      <option key={p} value={p}>
                        Page {p}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => goToPage(1)}
                disabled={safePage === 1}
                aria-label="First page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => goToPage(safePage - 1)}
                disabled={safePage === 1}
                className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>

              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                  if (
                    pageNum === 1 ||
                    pageNum === totalPages ||
                    Math.abs(pageNum - safePage) <= 1
                  ) {
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => goToPage(pageNum)}
                        className={`h-8 min-w-[32px] px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          safePage === pageNum
                            ? "bg-[#0A1F66] text-white shadow-xs"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  }
                  if (
                    (pageNum === 2 && safePage > 3) ||
                    (pageNum === totalPages - 1 && safePage < totalPages - 2)
                  ) {
                    return (
                      <span key={pageNum} className="px-1 text-xs text-slate-400">
                        …
                      </span>
                    );
                  }
                  return null;
                })}
              </div>

              <button
                type="button"
                onClick={() => goToPage(safePage + 1)}
                disabled={safePage === totalPages}
                className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => goToPage(totalPages)}
                disabled={safePage === totalPages}
                aria-label="Last page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {overrideTarget && (
        <div className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveOverride}
            className="my-auto bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-xl animate-modal-in"
          >
            <div className="shrink-0 flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-black text-[#0A1F66]">
                  Listing Advisor Override
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {overrideTarget.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setOverrideTarget(null)}
                className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Assigned Consultant Override
                </label>
                <select
                  value={overrideUserId}
                  onChange={(e) => setOverrideUserId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="">Use Property Consultant / Concierge Default</option>
                  {consultants.map((c) => {
                    const uid =
                      typeof c.userId === "object" && c.userId !== null
                        ? String((c.userId as { _id?: string })._id || "")
                        : String(c.userId || "");
                    return (
                      <option key={c._id} value={uid}>
                        {c.fullName} ({c.city}) {c.contactPublicApproved ? "• Approved Contact" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reason / Audit Note
                </label>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Regional advisor handoff"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOverride}
                  className="px-4 py-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingOverride ? "Saving..." : "Save Override"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Listing Permanently?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.title}"? This action is exclusive to SuperAdmin.`
            : ""
        }
        confirmLabel="Delete Listing"
        loading={deletingListing}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
