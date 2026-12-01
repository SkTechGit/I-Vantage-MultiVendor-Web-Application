"use client";

import { useEffect, useState } from "react";
import { BookOpen, Download, FileText, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ConsultantResource, ivcResourcesApi } from "@/lib/ivc-resources.api";

const STATIC_CARDS = [
  {
    icon: ShieldCheck,
    title: "Public Profile & SEO Checklist",
    summary: "Review your profile details and keep your public specialties accurate.",
    href: "/consultants/dashboard/profile",
    action: "Review my profile",
  },
  {
    icon: BookOpen,
    title: "Lead and Property Workflow",
    summary: "Use your assigned records and keep lead activity current in the console.",
    href: "/consultants/dashboard/leads",
    action: "Open my leads",
  },
];

function errorMessage(error: unknown) {
  const responseMessage = (error as { response?: { data?: { message?: string } } })
    .response?.data?.message;
  return responseMessage || (error instanceof Error ? error.message : "Request failed.");
}

export default function ConsultantResourcesPage() {
  const [resources, setResources] = useState<ConsultantResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openingId, setOpeningId] = useState("");

  useEffect(() => {
    let active = true;
    ivcResourcesApi.list()
      .then((items) => { if (active) setResources(items); })
      .catch((loadError: unknown) => { if (active) setError(errorMessage(loadError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const openResource = async (resource: ConsultantResource) => {
    setOpeningId(resource._id);
    setError("");
    try {
      const result = await ivcResourcesApi.getSignedUrl(resource._id);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (openError) {
      setError(errorMessage(openError));
    } finally {
      setOpeningId("");
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#0A1F66]">Consultant Resources &amp; SOPs</h1>
        <p className="mt-1 text-sm text-slate-500">Private training materials and operating references for the i-VC network.</p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        {STATIC_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.title} href={card.href} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <Icon className="h-6 w-6 text-[#1E5BFF]" />
              <h2 className="mt-3 font-bold text-[#0A1F66]">{card.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{card.summary}</p>
              <span className="mt-3 inline-block text-sm font-bold text-[#1E5BFF]">{card.action} →</span>
            </Link>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <FileText className="h-5 w-5 text-[#1E5BFF]" />
          <div>
            <h2 className="font-bold text-[#0A1F66]">Private training PDFs</h2>
            <p className="text-xs text-slate-500">Download links are signed and expire after a few minutes.</p>
          </div>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-[#1E5BFF]" /></div>
        ) : resources.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No private training PDFs have been published yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {resources.map((resource) => (
              <li key={resource._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-slate-900">{resource.title}</p>
                  {resource.description && <p className="mt-1 text-sm text-slate-600">{resource.description}</p>}
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-400">{resource.category}</p>
                </div>
                <button type="button" onClick={() => void openResource(resource)} disabled={openingId === resource._id} className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F66] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
                  {openingId === resource._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Open PDF
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        Legal agreements and data protection details are available in the{" "}
        <Link href="/consultants/terms" className="font-semibold text-[#1E5BFF] underline">Terms</Link> and{" "}
        <Link href="/consultants/privacy" className="font-semibold text-[#1E5BFF] underline">Privacy Policy</Link>.
      </section>
    </div>
  );
}
