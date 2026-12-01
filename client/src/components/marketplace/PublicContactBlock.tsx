"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { marketplaceApi } from "@/lib/marketplace.api";
import { PhoneCall, Mail, MessageSquare, ShieldCheck, ExternalLink } from "lucide-react";

export interface ResolvedListingContact {
  source: "consultant" | "company_default";
  consultantId: string | null;
  consultantSlug: string | null;
  name: string;
  headline?: string;
  photoUrl?: string | null;
  city?: string | null;
  phone: string;
  email: string;
}

interface Props {
  listingId: string;
  listingTitle: string;
  slug: string;
  initialContact?: ResolvedListingContact | null;
  availability?: "available" | "temporarily_unavailable" | "sold_out";
  onEnquireClick: () => void;
}

const DEFAULT_FALLBACK: ResolvedListingContact = {
  source: "company_default",
  consultantId: null,
  consultantSlug: null,
  name: "i-VANTAGE Concierge Desk",
  headline: "Verified Workspace Advisory",
  phone: "+91 99078 00600",
  email: "info@i-vantage.in",
};

export default function PublicContactBlock({
  listingId,
  listingTitle,
  slug,
  initialContact,
  availability = "available",
  onEnquireClick,
}: Props) {
  const [contact, setContact] = useState<ResolvedListingContact>(
    initialContact || DEFAULT_FALLBACK
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;
    marketplaceApi
      .getPublicListingContact(slug)
      .then((res) => {
        if (active && res?.contact) {
          setContact(res.contact);
        }
      })
      .catch(() => {
        // Keep initial/fallback contact silently if background refresh fails
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const fireBeacon = (eventType: "call_click" | "email_click") => {
    const pageUrl = typeof window !== "undefined" ? window.location.pathname : "";
    marketplaceApi
      .trackContactEvent({
        listingId,
        slug,
        eventType,
        pageUrl,
      })
      .catch(() => {});
  };

  const cleanTel = String(contact.phone || "").replace(/[^+\d]/g, "");
  const isConsultant = contact.source === "consultant";

  return (
    <div
      data-testid="public-contact-block"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Contact for this workspace
          </span>
          <h4 className="text-sm font-black text-[#0A1F66] truncate mt-0.5">{contact.name}</h4>
          <p className="text-[11px] text-slate-500 truncate">
            {contact.headline ||
              (isConsultant ? "Independent Workspace Consultant" : "Official Workspace Advisory")}
          </p>
        </div>

        {isConsultant && contact.consultantSlug && (
          <Link
            href={`/consultants/${contact.consultantSlug}`}
            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#1E5BFF] hover:underline"
          >
            <span>Profile</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        )}
      </div>

      {availability !== "available" && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
          {availability === "sold_out"
            ? "Currently Sold Out — contact advisor for waitlist or nearby options."
            : "Temporarily Limited Availability — confirm live inventory before visiting."}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <a
          href={`tel:${cleanTel}`}
          onClick={() => fireBeacon("call_click")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs font-bold py-2.5 px-3 transition"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>Call Now</span>
        </a>

        <a
          href={`mailto:${contact.email}?subject=${encodeURIComponent(`Workspace Enquiry: ${listingTitle}`)}`}
          onClick={() => fireBeacon("email_click")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold py-2.5 px-3 transition"
        >
          <Mail className="w-3.5 h-3.5 text-[#1E5BFF]" />
          <span>Email</span>
        </a>

        <button
          type="button"
          onClick={onEnquireClick}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0A1F66] text-xs font-bold py-2.5 px-3 transition cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#1E5BFF]" />
          <span>Enquire Now</span>
        </button>

        <div className="inline-flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-[10px] font-semibold text-slate-400 px-2 text-center">
          Concierge Verified
        </div>
      </div>

      <p className="text-[11px] text-slate-500 flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <span className="truncate font-mono">{contact.phone}</span>
        <span className="truncate">{contact.email}</span>
      </p>
    </div>
  );
}
