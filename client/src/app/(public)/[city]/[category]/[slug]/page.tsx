import React from "react";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import ListingDetailView from "@/components/marketplace/ListingDetailView";

interface Props {
  params: Promise<{
    city: string;
    category: string;
    slug: string;
  }>;
}

const getApiUrl = () =>
  (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api/v1").replace(
    "//localhost",
    "//127.0.0.1"
  );

async function fetchListing(slug: string) {
  const apiUrl = getApiUrl();
  try {
    const res = await fetch(`${apiUrl}/listings/${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (err) {
    console.error("Error fetching listing from backend API:", err);
  }
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, category, slug } = await params;
  const decodedSlug = decodeURIComponent(slug).trim().toLowerCase();
  const listing = await fetchListing(decodedSlug);

  const isPubliclyVisible = listing && (listing.isLive !== false || listing.status === "approved");
  if (!isPubliclyVisible) {
    return {
      title: "Workspace Not Found | i-VANTAGE Hub",
    };
  }

  const canonicalCity = (listing.location?.city || decodeURIComponent(city)).toLowerCase();
  const canonicalCategory = (listing.categoryId?.slug || listing.category?.slug || decodeURIComponent(category)).toLowerCase();
  const canonicalSlug = listing.slug || decodedSlug;
  const canonicalUrl = `https://i-vantage.in/${canonicalCity}/${canonicalCategory}/${canonicalSlug}`;

  const customSeoTitle = typeof listing.seo?.title === "string" ? listing.seo.title.trim() : "";
  const customSeoMeta = typeof listing.seo?.meta === "string" ? listing.seo.meta.trim() : "";
  const cleanTitle = customSeoTitle || `${listing.title} | i-VANTAGE Business Hub`;
  const cleanDescription =
    customSeoMeta ||
    listing.description?.substring(0, 160).replace(/\n+/g, " ") ||
    "Explore luxury coworking spaces, dedicated desks, and executive suites in Gurugram with i-VANTAGE.";
  const keywords =
    Array.isArray(listing.seo?.keywords) && listing.seo.keywords.length > 0
      ? listing.seo.keywords
      : undefined;
  const firstAlt =
    (Array.isArray(listing.seo?.altTexts) && listing.seo.altTexts[0]) || cleanTitle;

  return {
    title: cleanTitle,
    description: cleanDescription,
    ...(keywords ? { keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: cleanTitle,
      description: cleanDescription,
      url: canonicalUrl,
      type: "website",
      images: listing.media?.[0]?.url ? [{ url: listing.media[0].url, alt: firstAlt }] : [],
    },
  };
}

export default async function ListingDetailPage({ params }: Props) {
  const { city, category, slug } = await params;
  const decodedSlug = decodeURIComponent(slug).trim().toLowerCase();
  const listing = await fetchListing(decodedSlug);

  const isPubliclyVisible = listing && (listing.isLive !== false || listing.status === "approved");
  if (!isPubliclyVisible) {
    notFound();
  }

  const targetCity = (listing.location?.city || decodeURIComponent(city)).toLowerCase();
  const targetCategory = (listing.categoryId?.slug || listing.category?.slug || decodeURIComponent(category)).toLowerCase();

  // SEO Preservation: If accessed via legacy/old slug or non-canonical path, 301 redirect permanently
  if (
    (listing.slug && decodedSlug !== listing.slug) ||
    decodeURIComponent(city).toLowerCase() !== targetCity ||
    decodeURIComponent(category).toLowerCase() !== targetCategory
  ) {
    permanentRedirect(`/${targetCity}/${targetCategory}/${listing.slug}`);
  }

  const canonicalUrl = `https://i-vantage.in/${targetCity}/${targetCategory}/${listing.slug}`;
  const availabilitySchemaMap: Record<string, string> = {
    available: "https://schema.org/InStock",
    temporarily_unavailable: "https://schema.org/LimitedAvailability",
    sold_out: "https://schema.org/SoldOut",
  };
  const mediaImages = Array.isArray(listing.media)
    ? listing.media.map((m: any) => m?.url || m?.mediaId?.secureUrl).filter(Boolean)
    : [];
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: listing.seo?.h1?.trim() || listing.title,
    description:
      listing.seo?.meta?.trim() ||
      String(listing.description || "").replace(/\s+/g, " ").trim().slice(0, 160),
    url: canonicalUrl,
    ...(mediaImages.length > 0 ? { image: mediaImages } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: listing.location?.address || "",
      addressLocality: listing.location?.area || listing.location?.city || "",
      addressRegion: listing.location?.city || "",
      addressCountry: "IN",
    },
    ...(listing.contact?.phone ? { telephone: listing.contact.phone } : {}),
    ...(listing.contact?.email ? { email: listing.contact.email } : {}),
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: listing.pricing?.currency || "INR",
      price: String(listing.pricing?.basePrice || 0),
      availability:
        availabilitySchemaMap[listing.availability || "available"] ||
        "https://schema.org/InStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <ListingDetailView
        listing={listing}
        city={targetCity}
        category={targetCategory}
      />
    </>
  );
}
