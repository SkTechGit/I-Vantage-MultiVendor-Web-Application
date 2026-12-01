"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { marketplaceApi } from "@/lib/marketplace.api";
import {
  consultantsApi,
  ConsultantListingDetail,
  SeoValidationReport,
} from "@/lib/consultants.api";
import {
  ArrowLeft,
  Save,
  Send,
  Sparkles,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Loader2,
  Upload,
  Trash2,
  ExternalLink,
  Clock,
} from "lucide-react";

interface CategoryOption {
  _id: string;
  name: string;
  slug: string;
}

interface MediaAsset {
  _id: string;
  secureUrl: string;
}

function buildAutoSlug(title: string, area: string, city: string) {
  const clean = [title, area, city]
    .filter(Boolean)
    .join("-")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (clean.length <= 60) return clean;
  const sliced = clean.slice(0, 60);
  const idx = sliced.lastIndexOf("-");
  return (idx >= 15 ? sliced.slice(0, idx) : sliced).replace(/-+$/g, "");
}

function countWords(text: string) {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export default function ConsultantListingEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = params.id === "new";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkingSeo, setCheckingSeo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [galleryAssets, setGalleryAssets] = useState<MediaAsset[]>([]);
  const [detail, setDetail] = useState<ConsultantListingDetail | null>(null);
  const [seoReport, setSeoReport] = useState<SeoValidationReport | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Form fields
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [city, setCity] = useState("gurugram");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [basePrice, setBasePrice] = useState<number>(8500);
  const [priceUnit, setPriceUnit] = useState<
    "per-month" | "per-seat" | "per-day" | "per-hour" | "per-year"
  >("per-seat");
  const [capacity, setCapacity] = useState<number>(20);
  const [description, setDescription] = useState("");
  const [slug, setSlug] = useState("");
  const [availability, setAvailability] = useState<
    "available" | "temporarily_unavailable" | "sold_out"
  >("available");

  // SEO fields
  const [seoTitle, setSeoTitle] = useState("");
  const [seoMeta, setSeoMeta] = useState("");
  const [seoH1, setSeoH1] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [internalLinksText, setInternalLinksText] = useState("");

  // Media + matching altTexts
  const [selectedMedia, setSelectedMedia] = useState<
    Array<{ mediaId: string; url: string; altText: string }>
  >([]);
  const [changeSummary, setChangeSummary] = useState("");

  useEffect(() => {
    let active = true;
    const tasks: [
      Promise<CategoryOption[]>,
      Promise<MediaAsset[]>,
      Promise<ConsultantListingDetail | null>
    ] = [
      marketplaceApi.getCategories().catch(() => []),
      marketplaceApi.getMediaGallery(false).catch(() => []),
      isNew ? Promise.resolve(null) : consultantsApi.getMyListingById(params.id).catch(() => null),
    ];

    Promise.all(tasks)
      .then(([cats, assets, loaded]) => {
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : []);
        setGalleryAssets(Array.isArray(assets) ? assets : []);
        if (!isNew && loaded) {
          setDetail(loaded);
          setSeoReport(loaded.seoReport || null);
          setTitle(loaded.title || "");
          setCategoryId(
            typeof loaded.categoryId === "object" ? loaded.categoryId._id : String(loaded.categoryId || "")
          );
          setCity(loaded.location?.city || "gurugram");
          setArea(loaded.location?.area || "");
          setAddress(loaded.location?.address || "");
          setBasePrice(Number(loaded.pricing?.basePrice || 0));
          setPriceUnit((loaded.pricing?.unit as typeof priceUnit) || "per-seat");
          setCapacity(Number(loaded.capacity || 10));
          setDescription(loaded.description || "");
          setSlug(loaded.slug || "");
          setAvailability(loaded.availability || "available");
          setSeoTitle(loaded.seo?.title || "");
          setSeoMeta(loaded.seo?.meta || "");
          setSeoH1(loaded.seo?.h1 || "");
          setKeywordsText((loaded.seo?.keywords || []).join(", "));
          setInternalLinksText((loaded.seo?.internalLinks || []).join(", "));
          const existingAlts = loaded.seo?.altTexts || [];
          const mappedMedia = (loaded.media || []).map((m, idx) => {
            const mediaObj = typeof m.mediaId === "object" ? m.mediaId : null;
            return {
              mediaId: String(mediaObj?._id || m.mediaId || ""),
              url: mediaObj?.secureUrl || "",
              altText: existingAlts[idx] || "",
            };
          });
          setSelectedMedia(mappedMedia.filter((m) => m.mediaId));
        } else if (isNew && Array.isArray(cats) && cats.length > 0) {
          setCategoryId(cats[0]._id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isNew, params.id]);

  const buildPayload = () => {
    const keywords = keywordsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const internalLinks = internalLinksText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      title,
      categoryId,
      location: { city, area, address },
      pricing: { basePrice: Number(basePrice) || 0, currency: "INR", unit: priceUnit },
      capacity: Number(capacity) || 1,
      description,
      slug: slug || buildAutoSlug(title, area, city),
      availability,
      media: selectedMedia.map((m, idx) => ({ mediaId: m.mediaId, order: idx })),
      seo: {
        title: seoTitle,
        meta: seoMeta,
        h1: seoH1,
        keywords,
        altTexts: selectedMedia.map((m) => m.altText.trim()),
        internalLinks,
      },
    };
  };

  const handleRunSeoCheck = async () => {
    setCheckingSeo(true);
    setFeedback(null);
    try {
      const report = await consultantsApi.runMyListingSeoCheck(
        isNew ? "preview" : params.id,
        buildPayload()
      );
      setSeoReport(report);
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.response?.data?.message || "Could not run SEO verification.",
      });
    } finally {
      setCheckingSeo(false);
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = buildPayload();
      if (isNew) {
        const res = await consultantsApi.createMyListingDraft(payload);
        setSeoReport(res.seoReport);
        setFeedback({ type: "ok", text: "Draft created! Continuing in editor." });
        router.replace(`/consultants/dashboard/listings/${res.data._id}`);
      } else {
        const res = await consultantsApi.updateMyListingDraft(params.id, payload);
        setSeoReport(res.seoReport);
        setDetail((prev) => (prev ? { ...prev, ...res.data } : prev));
        setFeedback({ type: "ok", text: "Draft & SEO fields saved." });
      }
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.response?.data?.message || "Failed to save draft.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (isNew) {
      setFeedback({ type: "err", text: "Save your draft first before submitting for review." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await consultantsApi.updateMyListingDraft(params.id, buildPayload());
      const res = await consultantsApi.submitMyListingForReview(params.id);
      setSeoReport(res.seoReport);
      setDetail((prev) => (prev ? { ...prev, ...res.data } : prev));
      setFeedback({
        type: "ok",
        text: "Listing passed all SEO checks and is submitted for Ops/Admin review!",
      });
    } catch (err: any) {
      const errData = err?.response?.data;
      if (errData?.blockers) {
        setSeoReport(errData);
      } else if (errData?.details?.blockers) {
        setSeoReport(errData.details);
      }
      setFeedback({
        type: "err",
        text: errData?.message || "Submission blocked by SEO checklist.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitLiveRevision = async () => {
    if (isNew) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await consultantsApi.submitMyListingRevision(params.id, {
        ...buildPayload(),
        changeSummary: changeSummary || "Updated listing details",
      });
      setFeedback({
        type: "ok",
        text: res.appliedInstantly
          ? "Availability applied live instantly."
          : "Live revision queued for Ops/Admin review. Current public page remains live!",
      });
      const reloaded = await consultantsApi.getMyListingById(params.id);
      setDetail(reloaded);
      setSeoReport(reloaded.seoReport || null);
      setChangeSummary("");
    } catch (err: any) {
      const errData = err?.response?.data;
      if (errData?.blockers) {
        setSeoReport(errData);
      } else if (errData?.details?.blockers) {
        setSeoReport(errData.details);
      }
      setFeedback({
        type: "err",
        text: errData?.message || "Could not submit live revision.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const sign = await marketplaceApi.getSignSignature("listings");
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", sign.apiKey);
      formData.append("timestamp", String(sign.timestamp));
      formData.append("signature", sign.signature);
      formData.append("folder", sign.folder);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`,
        { method: "POST", body: formData }
      );
      const cloudData = await uploadRes.json();
      if (!uploadRes.ok || !cloudData?.secure_url) {
        throw new Error(cloudData?.error?.message || "Cloudinary upload failed");
      }

      const registered = await marketplaceApi.registerMedia({
        cloudinaryPublicId: cloudData.public_id,
        secureUrl: cloudData.secure_url,
        width: cloudData.width,
        height: cloudData.height,
        format: cloudData.format,
      });

      setSelectedMedia((prev) => [
        ...prev,
        {
          mediaId: String(registered._id),
          url: registered.secureUrl || cloudData.secure_url,
          altText: `${title || "Workspace"} interior photo ${prev.length + 1}`,
        },
      ]);
      setGalleryAssets((prev) => [registered, ...prev]);
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Failed to upload workspace photo.",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const isLive = Boolean(detail?.status === "approved" && detail?.isLive);
  const wordCount = countWords(description);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading listing workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/consultants/dashboard/listings"
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-[#0A1F66]">
              {isNew ? "New SEO-Verified Listing Draft" : detail?.title || "Edit Listing"}
            </h1>
            <p className="text-xs text-slate-500">
              {isLive
                ? `Published Revision #${detail?.publishedRevision || 0} • Live URL stays online while edits go through Tier B/C revision approval.`
                : "Complete workspace details, 3+ tagged images, and resolve SEO blockers before submission."}
            </p>
          </div>
        </div>

        {isLive && detail && (
          <Link
            href={`/${String(detail.location?.city || "gurugram").toLowerCase()}/${
              typeof detail.categoryId === "object" ? detail.categoryId.slug : "coworking-spaces"
            }/${detail.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#1E5BFF] hover:bg-blue-50"
          >
            <ExternalLink className="w-3.5 h-3.5" /> View Public Page
          </Link>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {detail?.rejectionReason && detail.status === "rejected" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <strong>Reviewer Feedback:</strong> {detail.rejectionReason}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Guided Form */}
        <form onSubmit={handleSaveDraft} className="lg:col-span-8 space-y-6">
          {/* 1. Core Info */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-black text-[#0A1F66] uppercase tracking-wider">
              1. Workspace Details &amp; Location
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Listing Title</label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Executive Coworking Suites in Cyber City, Gurugram"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#1E5BFF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#1E5BFF]"
                >
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Availability (Tier A)
                </label>
                <select
                  value={availability}
                  onChange={(e) =>
                    setAvailability(
                      e.target.value as "available" | "temporarily_unavailable" | "sold_out"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#1E5BFF]"
                >
                  <option value="available">Available</option>
                  <option value="temporarily_unavailable">Temporarily Unavailable</option>
                  <option value="sold_out">Sold Out</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                <input
                  required
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="gurugram"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Micro-Market / Area
                </label>
                <input
                  required
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Cyber City / Sector 48"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Street Address</label>
                <input
                  required
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Tower B, Welldone Tech Park, Sohna Road, Gurugram"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Base Price (INR)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Billing Unit</label>
                  <select
                    value={priceUnit}
                    onChange={(e) => setPriceUnit(e.target.value as typeof priceUnit)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="per-seat">per-seat</option>
                    <option value="per-month">per-month</option>
                    <option value="per-day">per-day</option>
                    <option value="per-hour">per-hour</option>
                    <option value="per-year">per-year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Total Seats</label>
                  <input
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Unique Workspace Description (Min 100 words, 180+ recommended)
                  </label>
                  <span
                    className={`text-[11px] font-bold ${
                      wordCount >= 180
                        ? "text-emerald-600"
                        : wordCount >= 100
                        ? "text-amber-600"
                        : "text-red-600"
                    }`}
                  >
                    {wordCount} words
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write original property-specific copy covering workspace layout, metro proximity, parking, fiber specs, meeting facilities, and nearby landmarks..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#1E5BFF]"
                />
              </div>
            </div>
          </div>

          {/* 2. Photos & Alt Texts */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0A1F66] uppercase tracking-wider">
                  2. Photos &amp; Alt Texts ({selectedMedia.length} / 3+ Required)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Every uploaded photo requires descriptive alt text for search &amp; accessibility.
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1E5BFF] text-xs font-bold cursor-pointer">
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>

            {selectedMedia.length > 0 && (
              <div className="space-y-3">
                {selectedMedia.map((m, idx) => (
                  <div
                    key={`${m.mediaId}-${idx}`}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <div className="relative w-20 h-14 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                      {m.url && <Image src={m.url} alt={m.altText || "Preview"} fill className="object-cover" />}
                    </div>
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Photo #{idx + 1} Alt Text
                      </label>
                      <input
                        type="text"
                        value={m.altText}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setSelectedMedia((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, altText: nextVal } : item))
                          );
                        }}
                        placeholder="e.g. Sunlit 12-seat coworking glass cabin in Cyber City"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMedia((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-2 rounded-lg text-red-500 hover:bg-red-50 self-end sm:self-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {galleryAssets.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <span className="text-[11px] font-bold text-slate-500">
                  Quick Pick from Verified Media Library:
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {galleryAssets.slice(0, 10).map((asset) => {
                    const alreadyAdded = selectedMedia.some((s) => s.mediaId === asset._id);
                    return (
                      <button
                        key={asset._id}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() =>
                          setSelectedMedia((prev) => [
                            ...prev,
                            {
                              mediaId: asset._id,
                              url: asset.secureUrl,
                              altText: `${title || "Workspace"} photo ${prev.length + 1}`,
                            },
                          ])
                        }
                        className={`relative w-16 h-12 rounded-lg overflow-hidden border shrink-0 ${
                          alreadyAdded
                            ? "border-emerald-500 opacity-50"
                            : "border-slate-200 hover:border-[#1E5BFF]"
                        }`}
                      >
                        <Image src={asset.secureUrl} alt="Asset" fill className="object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. SEO & Canonical Slug Step */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[#0A1F66] uppercase tracking-wider">
                3. Search Optimization (On-Page SEO)
              </h2>
              <button
                type="button"
                onClick={() => setSlug(buildAutoSlug(title, area, city))}
                className="text-xs font-bold text-[#1E5BFF] hover:underline"
              >
                Auto-build &le;60c Slug
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    SEO Meta Title (30–60 chars, must include category &amp; city/area)
                  </label>
                  <span
                    className={`text-[11px] font-bold ${
                      seoTitle.length >= 30 && seoTitle.length <= 60
                        ? "text-emerald-600"
                        : "text-red-600"
                    }`}
                  >
                    {seoTitle.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Executive Coworking Space in Cyber City Gurugram"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    SEO Meta Description (120–160 chars)
                  </label>
                  <span
                    className={`text-[11px] font-bold ${
                      seoMeta.length >= 120 && seoMeta.length <= 160
                        ? "text-emerald-600"
                        : "text-red-600"
                    }`}
                  >
                    {seoMeta.length}/160
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={seoMeta}
                  onChange={(e) => setSeoMeta(e.target.value)}
                  placeholder="Book verified coworking desks and managed office suites near Rapid Metro in Cyber City, Gurugram with zero brokerage..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Custom Page H1
                  </label>
                  <input
                    type="text"
                    value={seoH1}
                    onChange={(e) => setSeoH1(e.target.value)}
                    placeholder="Executive Coworking Suites in Cyber City"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      Canonical Slug (&le;60 chars)
                    </label>
                    <span
                      className={`text-[11px] font-bold ${
                        slug.length > 0 && slug.length <= 60 ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {slug.length}/60
                    </span>
                  </div>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
                    placeholder="executive-coworking-cyber-city-gurugram"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="coworking cyber city, gurugram office space"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Internal Links (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={internalLinksText}
                    onChange={(e) => setInternalLinksText(e.target.value)}
                    placeholder="/gurugram/coworking-spaces, /consultants"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Form Action Footer */}
          {isLive ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Change Summary for Revision Reviewer
              </label>
              <input
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="e.g. Updated monthly seat pricing and added sunlit floor photos"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitLiveRevision}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs font-bold disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Submit Live Edit Revision (Keeps Page Online)</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isNew ? "Create Draft" : "Save Draft"}</span>
              </button>

              {!isNew && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitForReview}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs font-bold disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Submit for Ops Review</span>
                </button>
              )}
            </div>
          )}
        </form>

        {/* Right: Sticky SEO Checklist & Revision History */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1E5BFF]" />
                <h3 className="text-sm font-black text-[#0A1F66]">Live SEO &amp; Similarity Check</h3>
              </div>
              {seoReport && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                    seoReport.passed
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {seoReport.score}/100
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={checkingSeo}
              onClick={handleRunSeoCheck}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0A1F66] text-xs font-bold transition"
            >
              {checkingSeo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#1E5BFF]" />
              )}
              <span>Run Live SEO &amp; Jaccard Check</span>
            </button>

            {seoReport && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      5-Shingle Similarity
                    </span>
                    <strong
                      className={`text-sm ${
                        seoReport.maxSimilarity >= 0.55
                          ? "text-red-600"
                          : seoReport.maxSimilarity >= 0.35
                          ? "text-amber-600"
                          : "text-emerald-700"
                      }`}
                    >
                      {(seoReport.maxSimilarity * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Slug Length
                    </span>
                    <strong className="text-sm text-slate-800">
                      {seoReport.slugLength} / 60 chars
                    </strong>
                  </div>
                </div>

                {seoReport.blockers.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-800 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Zero SEO blockers! Ready to submit.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-red-600">
                      Blockers ({seoReport.blockers.length}) — Must Fix
                    </span>
                    {seoReport.blockers.map((b, i) => (
                      <div
                        key={`${b.code}-${i}`}
                        className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-2.5 text-red-700"
                      >
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{b.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {seoReport.warnings.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-600">
                      Warnings ({seoReport.warnings.length})
                    </span>
                    {seoReport.warnings.map((w, i) => (
                      <div
                        key={`${w.code}-${i}`}
                        className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-amber-800"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {detail && detail.revisions?.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#0A1F66]">
                Recent Revision History
              </h3>
              <div className="space-y-2">
                {detail.revisions.slice(0, 5).map((rev) => (
                  <div
                    key={rev._id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0A1F66]">Tier {rev.tier}</span>
                      <span className="inline-flex items-center gap-1 capitalize font-bold text-slate-600">
                        <Clock className="w-3 h-3" /> {rev.status}
                      </span>
                    </div>
                    {rev.changeSummary && <p className="text-slate-600">{rev.changeSummary}</p>}
                    {rev.rejectionReason && (
                      <p className="text-red-600 font-semibold">Reason: {rev.rejectionReason}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
