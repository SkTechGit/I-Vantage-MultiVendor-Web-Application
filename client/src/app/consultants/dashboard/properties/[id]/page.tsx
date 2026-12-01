"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  MapPin,
  Layers,
  Save,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { propertiesApi, Property } from "@/lib/properties.api";

export default function ConsultantPropertyDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [notes, setNotes] = useState("");
  const [manualReview, setManualReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadProperty = useCallback(async () => {
    if (!id) return;
    try {
      const data = await propertiesApi.getMyPropertyById(id);
      setProperty(data);
      setNotes(data.notes || "");
      setManualReview(Boolean(data.manualReviewRequired));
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
      .getMyPropertyById(id)
      .then((data) => {
        if (!ignore) {
          setProperty(data);
          setNotes(data.notes || "");
          setManualReview(Boolean(data.manualReviewRequired));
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

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    setSaveSuccess(false);

    try {
      await propertiesApi.updateMyProperty(id, {
        notes,
        manualReviewRequired: manualReview,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed saving operational notes");
    } finally {
      setSaving(false);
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
          href="/consultants/dashboard/properties"
          className="inline-flex items-center gap-1.5 text-xs text-[#1E5BFF] hover:underline"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to My Properties
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Back button */}
      <div>
        <Link
          href="/consultants/dashboard/properties"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to My Properties
        </Link>
      </div>

      {/* Property Overview Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Building2 className="w-7 h-7 text-[#1E5BFF]" />
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{property.name}</h1>
            </div>
            <p className="text-sm text-slate-500 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              {property.address}, {property.area}, <span className="capitalize">{property.city}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
              Assigned to You
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
          <div>
            <p className="text-slate-400 font-medium uppercase">City</p>
            <p className="font-bold text-slate-800 capitalize mt-0.5">{property.city}</p>
          </div>
          <div>
            <p className="text-slate-400 font-medium uppercase">Locality / Area</p>
            <p className="font-bold text-slate-800 mt-0.5">{property.area}</p>
          </div>
          <div>
            <p className="text-slate-400 font-medium uppercase">Active Listings</p>
            <p className="font-bold text-slate-800 mt-0.5">{property.linkedListingsCount || 0}</p>
          </div>
          <div>
            <p className="text-slate-400 font-medium uppercase">Assigned Leads</p>
            <p className="font-bold text-[#1E5BFF] mt-0.5">{property.openLeadsCount || 0}</p>
          </div>
        </div>
      </div>

      {/* Operational Notes (Editable by Consultant) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Consultant Operational Notes</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your private operational notes, access codes, client visit directions, and keyholder information.
            </p>
          </div>

          {saveSuccess && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved successfully
            </span>
          )}
        </div>

        <form onSubmit={handleSaveNotes} className="space-y-4">
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Reception contact, floor access card location, parking instructions..."
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={manualReview}
                onChange={(e) => setManualReview(e.target.checked)}
                className="rounded border-slate-300 text-[#1E5BFF] focus:ring-blue-500"
              />
              Flag this property for Ops / Superadmin Review
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E5BFF] text-white text-xs font-semibold hover:bg-blue-600 transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Notes"}
            </button>
          </div>
        </form>
      </div>

      {/* Associated Listings */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#1E5BFF]" />
          Listings in This Property ({property.listings?.length || 0})
        </h2>

        {!property.listings || property.listings.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No active listings currently tied to this property.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Listing Title</th>
                  <th className="px-4 py-2.5">Base Price</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Availability</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {property.listings.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-semibold text-slate-900">{l.title}</td>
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
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/consultants/dashboard/listings/${l._id}`}
                        className="text-[#1E5BFF] hover:underline font-semibold"
                      >
                        Manage Listing
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
