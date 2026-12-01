"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ListingEnquiryForm from "@/components/marketplace/ListingEnquiryForm";
import PublicContactBlock from "@/components/marketplace/PublicContactBlock";
import {
  Building2,
  MapPin,
  Users,
  ChevronRight,
  ShieldCheck,
  Check,
  Sparkles,
  Layers,
  Star,
  Clock,
  Coffee,
  Wifi,
  Car,
  Lock,
  Zap,
  Tag,
  Info,
  ChevronDown,
  ChevronUp,
  Share2,
  Copy,
  ExternalLink,
  HelpCircle,
  TrendingUp,
  X,
  Camera,
  CheckCircle2,
  Calendar,
  PhoneCall,
  Flame,
  ArrowRight,
  Maximize2,
} from "lucide-react";

export const inferServiceUnit = (name = "", categoryName = "", fallback = "month") => {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("hourly") || lower.includes("per-hour") || lower.includes("/hour") || lower.includes("/hr")) {
    return "hour";
  }
  if (
    lower.includes("full-day") ||
    lower.includes("full day") ||
    lower.includes("meeting room day") ||
    lower.includes("day pass") ||
    lower.includes("daypass") ||
    lower.includes("day paas") ||
    lower.includes("daily") ||
    lower.includes("per-day") ||
    lower.includes("/day")
  ) {
    return "day";
  }
  if (lower.includes("per-year") || lower.includes("yearly") || lower.includes("annual") || lower.includes("/year") || lower.includes("/yr")) {
    return "year";
  }
  if (lower.includes("per-month") || lower.includes("monthly") || lower.includes("/month")) {
    return "month";
  }

  // 1. Meeting Room -> per hour
  if (lower.includes("meeting")) return "hour";
  // 2. Conference Room -> per hour
  if (lower.includes("conference") || lower.includes("confference") || lower.includes("boardroom")) return "hour";
  // 3. Day Pass -> per day
  if (lower.includes("day pass") || lower.includes("daypass") || lower.includes("day paas") || lower.includes("day")) return "day";
  // 4. Event Pass -> per day
  if (lower.includes("event")) return "day";
  // 5. Coworking Price -> per month
  if (lower.includes("coworking") || lower.includes("hot desk") || lower.includes("flexi desk") || lower.includes("open desk")) return "month";
  // 6. Dedicated Seat / Desk -> per month
  if (lower.includes("dedicated") || lower.includes("fixed")) return "month";
  // 7. Virtual Office -> per month (or year if specified)
  if (lower.includes("virtual office") || lower.includes("virtual")) {
    if (lower.includes("annual") || lower.includes("year")) return "year";
    return "month";
  }
  // 8. Private Cabin -> per month
  if (lower.includes("cabin") || lower.includes("office") || lower.includes("suite")) return "month";

  const catLower = String(categoryName || "").toLowerCase();
  if (catLower.includes("meeting")) return "hour";
  if (catLower.includes("conference") || catLower.includes("confference")) return "hour";
  if (catLower.includes("day pass") || catLower.includes("daypass")) return "day";
  if (catLower.includes("event")) return "day";
  if (catLower.includes("virtual")) return "month";
  if (catLower.includes("coworking") || catLower.includes("desk") || catLower.includes("cabin")) return "month";

  return fallback;
};

export const formatMarkdownDescription = (rawText: string) => {
  if (!rawText) return "";
  return rawText
    .replace(/\r\n/g, "\n")
    // When a line is ONLY bold text, e.g. **Heading**, turn it into a clean subheading
    .replace(/(^|\n)\*\*([^*\n]+)\*\*\s*(\n|$)/g, "$1\n### $2\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

interface ListingDetailViewProps {
  listing: any;
  city?: string;
  category?: string;
}

interface SeatingOption {
  id: string;
  name: string;
  subtitle: string;
  capacityLabel: string;
  image: string;
  price: number;
  originalPrice: number;
  unit: string;
  discountCode: string;
  features: string[];
  statusLabel?: string;
  isPopular?: boolean;
}

export default function ListingDetailView({
  listing,
  city,
  category,
}: ListingDetailViewProps) {
  const item: any = listing;
  const rawCity = city || item.location?.city || "gurugram";
  const rawCategory = category || item.categoryId?.slug || "spaces";

  const cityName =
    rawCity.charAt(0).toUpperCase() + rawCity.slice(1).toLowerCase();
  const categoryName = item.categoryId?.name || "Coworking Space";

  // Curated Fallback Images (strictly only used if listing has 0 images from vendor)
  const fallbackGallery = [
    "/images/workspace/conf3.webp",
    "/images/workspace/conf1.webp",
    "/images/workspace/openseat3.webp",
    "/images/workspace/pantry1.webp",
    "/images/workspace/reception1.webp",
    "/images/workspace/conf2.webp",
    "/images/workspace/openseat1.webp",
  ];

  // Raw media from backend - extract all valid secure URLs uploaded by vendor
  const rawMediaList = useMemo(() => {
    return (item.media || [])
      .map((m: any) => m?.mediaId?.secureUrl || m?.secureUrl || m?.url || "")
      .filter((url: string) => typeof url === "string" && url.trim().length > 0);
  }, [item.media]);

  // Dynamic Gallery: Strictly reflects the vendor's actual uploaded images.
  // NEVER pads with random fallback photos if vendor has uploaded any images!
  const fullGallery: string[] = useMemo(() => {
    if (rawMediaList.length > 0) {
      return rawMediaList;
    }
    return fallbackGallery;
  }, [rawMediaList]);

  const primaryImage = fullGallery[0];

  // Base pricing
  const basePrice = Number(item.pricing?.basePrice) || 7999;
  const baseUnit = item.pricing?.unit?.replace("per-", "") || "month";

  // Seating Options Generation (Dynamically mirrors myHQ seating cards)
  const seatingOptions: SeatingOption[] = useMemo(() => {
    // If backend has configured services, map them
    if (Array.isArray(item.serviceIds) && item.serviceIds.length > 0) {
      return item.serviceIds.map((svc: any, idx: number) => {
        const sPrice = Number(svc.price) || basePrice;
        const sOrig = Math.round(sPrice * 1.25);
        const imagesPool = fullGallery.length > 0 ? fullGallery : fallbackGallery;
        const resolvedUnit = svc.unit
          ? svc.unit.replace("per-", "")
          : inferServiceUnit(svc.name, categoryName, baseUnit);

        return {
          id: svc._id || `svc-${idx}`,
          name: svc.name || "Workspace Plan",
          subtitle: svc.size || "Flexible Seating",
          capacityLabel: svc.size || "1 - 10 Seats",
          image: imagesPool[idx % imagesPool.length],
          price: sPrice,
          originalPrice: sOrig,
          unit: resolvedUnit,
          discountCode: "IVANTAGE10",
          features: [
            "Ergonomic seating & desk",
            "High-speed 1Gbps Wi-Fi",
            "Unlimited artisan coffee & tea",
            "100% DG power backup",
          ],
          isPopular: idx === 0,
        };
      });
    }

    const catLower = (categoryName || "").toLowerCase();

    // Default High-Converting Seating Plans adapted dynamically by category
    if (catLower.includes("conference") || catLower.includes("confference") || catLower.includes("meeting")) {
      const hourlyPrice = baseUnit === "hour" ? basePrice : 1000;
      const halfDayPrice = Math.round(hourlyPrice * 3.5);
      const fullDayPrice = Math.round(hourlyPrice * 6.5);
      return [
        {
          id: "hourly-meeting",
          name: "Hourly On-Demand Access",
          subtitle: "Executive conference suite for pitches & syncs",
          capacityLabel: `${item.capacity || 8}-Seater AV Suite`,
          image: fullGallery[0] || primaryImage,
          price: hourlyPrice,
          originalPrice: Math.round(hourlyPrice * 1.25),
          unit: "hour",
          discountCode: "MEET15",
          features: [
            "4K Ultra-HD display screen & HDMI",
            "High-speed conference Wi-Fi",
            "Polycom conference mic & soundbar",
            "Unlimited tea, coffee & hospitality",
          ],
          isPopular: true,
          statusLabel: "Hourly On-Demand",
        },
        {
          id: "half-day-meeting",
          name: "Half-Day Booking (4 Hours)",
          subtitle: "Dedicated slot for team planning & workshops",
          capacityLabel: `${item.capacity || 8}-Seater AV Suite`,
          image: fullGallery[1 % fullGallery.length] || primaryImage,
          price: halfDayPrice,
          originalPrice: Math.round(halfDayPrice * 1.2),
          unit: "day",
          discountCode: "IVANTAGE10",
          features: [
            "4 uninterrupted hours reserved",
            "Magnetic whiteboard & markers",
            "High-speed 1Gbps dedicated LAN",
            "Beverage hospitality service",
          ],
          statusLabel: "Popular Choice",
        },
        {
          id: "full-day-meeting",
          name: "Full-Day Corporate Booking",
          subtitle: "All-day exclusive access with premium support",
          capacityLabel: `${item.capacity || 8}-Seater AV Suite`,
          image: fullGallery[2 % fullGallery.length] || primaryImage,
          price: fullDayPrice,
          originalPrice: Math.round(fullDayPrice * 1.25),
          unit: "day",
          discountCode: "IVANTAGE15",
          features: [
            "Full business day 9 AM - 8 PM",
            "Dedicated AV technical assistant",
            "Unlimited artisan tea & snacks setup",
            "100% DG power backup guaranteed",
          ],
          statusLabel: "Full-Day Saver",
        },
      ];
    }

    if (catLower.includes("day pass") || catLower.includes("daypass")) {
      const dayPrice = baseUnit === "day" ? basePrice : 499;
      return [
        {
          id: "single-day-pass",
          name: "Single Day Flexi Pass",
          subtitle: "Instant plug-and-play access for the day",
          capacityLabel: "1 Flexi Seat",
          image: fullGallery[0] || primaryImage,
          price: dayPrice,
          originalPrice: Math.round(dayPrice * 1.25),
          unit: "day",
          discountCode: "IVANTAGE10",
          features: [
            "Plug & play hot desk",
            "High-speed dual-band Wi-Fi",
            "Unlimited tea, coffee & RO water",
            "Access to common lounge & cafeteria",
          ],
          isPopular: true,
          statusLabel: "Instant Access Today",
        },
        {
          id: "weekly-pass",
          name: "5-Day Weekly Pass",
          subtitle: "Flexible passes valid across any 5 days",
          capacityLabel: "1 Flexi Seat",
          image: fullGallery[1 % fullGallery.length] || primaryImage,
          price: Math.round(dayPrice * 4.2),
          originalPrice: Math.round(dayPrice * 5),
          unit: "day",
          discountCode: "IVANTAGE15",
          features: [
            "Valid for 30 days from purchase",
            "Use across any 5 work days",
            "High-speed 1Gbps internet access",
            "Complimentary 1 hr meeting room access",
          ],
          statusLabel: "Save 16%",
        },
      ];
    }

    // Default Virtual Office Plans
    if (catLower.includes("virtual")) {
      const annualPrice = baseUnit === "year" ? basePrice : Math.round(basePrice * 10);
      return [
        {
          id: "virtual-office-gst",
          name: "Virtual Office with GST Registration",
          subtitle: "Official commercial address for GST & ROC filing with NOC",
          capacityLabel: "GST & ROC Eligible",
          image: fullGallery[0] || primaryImage,
          price: baseUnit === "year" ? annualPrice : basePrice,
          originalPrice: Math.round((baseUnit === "year" ? annualPrice : basePrice) * 1.25),
          unit: baseUnit,
          discountCode: "VIRTUAL10",
          features: [
            "Prestigious commercial business address in prime hub",
            "NOC, Electricity Bill & Rent Agreement provided",
            "Full GST registration & ROC compliance assistance",
            "Courier & mail handling with instant digital notifications",
          ],
          isPopular: true,
          statusLabel: "Most Popular for GST",
        },
        {
          id: "virtual-office-business",
          name: "Business Mailing Address & Reception",
          subtitle: "Corporate address for website, letterheads & correspondence",
          capacityLabel: "Mailing & Branding",
          image: fullGallery[1 % fullGallery.length] || primaryImage,
          price: Math.round((baseUnit === "year" ? annualPrice : basePrice) * 0.7),
          originalPrice: Math.round(baseUnit === "year" ? annualPrice : basePrice),
          unit: baseUnit,
          discountCode: "BIZ10",
          features: [
            "Prime commercial address for branding & letterheads",
            "Dedicated receptionist to handle parcels & mail",
            "Complimentary meeting room credits included monthly",
            "Zero operational overheads & lock-in flexibility",
          ],
          isPopular: false,
          statusLabel: "Zero Lock-in",
        },
      ];
    }

    // Default Coworking / Dedicated Desk / Private Cabin
    const openDeskPrice = Math.max(4999, Math.round(basePrice * 0.75));
    const dedicatedPrice = basePrice;
    const cabinPrice = Math.round(basePrice * 2.8);
    const meetingRoomPrice = 1200;

    return [
      {
        id: "open-desk",
        name: "Open Flexi Coworking Seat",
        subtitle: "Hot desk in collaborative open workspace",
        capacityLabel: "1 Person / Hot Desk",
        image: fullGallery[2 % fullGallery.length] || primaryImage,
        price: openDeskPrice,
        originalPrice: Math.round(openDeskPrice * 1.2),
        unit: "month",
        discountCode: "IVANTAGE10",
        features: [
          "Plug & play hot desk",
          "High-speed dual-band Wi-Fi",
          "Unlimited tea, coffee & RO water",
          "Access to common lounge & cafeteria",
        ],
        statusLabel: "Flexible Monthly",
      },
      {
        id: "dedicated-desk",
        name: "Dedicated Desk",
        subtitle: "Your own fixed workstation with lockable storage",
        capacityLabel: "1 Reserved Seat",
        image: fullGallery[0] || primaryImage,
        price: dedicatedPrice,
        originalPrice: Math.round(dedicatedPrice * 1.25),
        unit: "month",
        discountCode: "IVANTAGE10",
        features: [
          "Dedicated fixed workstation",
          "Lockable storage pedestal",
          "24/7 keycard access & security",
          "2 hours/month meeting room credits",
        ],
        isPopular: true,
        statusLabel: "Only 4 desks left",
      },
      {
        id: "private-cabin",
        name: "Private Executive Cabin",
        subtitle: "Soundproof acoustic office suite for teams",
        capacityLabel: "3, 6, 10, 20 Seater Options",
        image: fullGallery[1 % fullGallery.length] || primaryImage,
        price: cabinPrice,
        originalPrice: Math.round(cabinPrice * 1.2),
        unit: "month",
        discountCode: "IVANTAGE15",
        features: [
          "Private acoustic soundproof suite",
          "Manager desk & executive chairs",
          "Company branding on cabin door",
          "Complimentary conference room credits",
        ],
        statusLabel: "High Demand · Priority Booking",
      },
      {
        id: "meeting-room",
        name: "Meeting & AV Boardroom",
        subtitle: "Executive conference suite for pitches & syncs",
        capacityLabel: "6 - 14 Seater AV Suite",
        image: fullGallery[3 % fullGallery.length] || primaryImage,
        price: meetingRoomPrice,
        originalPrice: 1800,
        unit: "hour",
        discountCode: "MEET15",
        features: [
          "4K Ultra-HD display screen",
          "Polycom conference phone & mic",
          "Magnetic whiteboard & markers",
          "Beverage hospitality service",
        ],
        statusLabel: "Hourly On-Demand",
      },
    ];
  }, [item, basePrice, baseUnit, categoryName, fullGallery, primaryImage]);

  // Selected seating option state
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    seatingOptions[1]?.id || seatingOptions[0]?.id || "dedicated-desk"
  );

  const activePlan = useMemo(() => {
    return (
      seatingOptions.find((p) => p.id === selectedPlanId) || seatingOptions[0]
    );
  }, [seatingOptions, selectedPlanId]);

  // Lightbox & Mobile Gallery State
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [activeMobilePhotoIndex, setActiveMobilePhotoIndex] = useState(0);
  const [showAllAmenities, setShowAllAmenities] = useState(false);

  // Keyboard navigation for photo lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft") {
        setActivePhotoIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        setActivePhotoIndex((prev) => Math.min(fullGallery.length - 1, prev + 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, fullGallery.length]);

  // Activate mobile detail layout rules (lifts VIKI bot, hides mobile teaser overlap)
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.body.classList.add("listing-detail-active");
      return () => {
        document.body.classList.remove("listing-detail-active");
      };
    }
  }, []);

  // Copy Address Toast
  const [copied, setCopied] = useState(false);
  const handleCopyAddress = () => {
    const fullAddress = `${item.location?.address || ""}, ${item.location?.area || ""}, ${item.location?.city || "Gurugram"}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(fullAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  // FAQ Accordion State
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Offer Dropdown State
  const [showOffers, setShowOffers] = useState(false);

  const fullAddress = `${item.location?.address || "One Horizon Center, Golf Course Road"}${item.location?.area ? `, ${item.location.area}` : ", DLF Phase 5"}${item.location?.city ? `, ${String(item.location.city).toUpperCase()}` : ", GURUGRAM"}, HR 122002`;

  // Center amenities array ordered for maximum impact
  const centerAmenities = useMemo(
    () => [
      { name: "High-Speed Wi-Fi (1Gbps)", type: "free", icon: Wifi },
      { name: "Central Air Conditioning", type: "free", icon: Check },
      { name: "100% DG Power Backup", type: "free", icon: Zap },
      { name: "Tea & Artisan Coffee", type: "free", icon: Coffee },
      { name: "Ergonomic Chairs & Desks", type: "free", icon: Check },
      { name: "Filtered RO Drinking Water", type: "free", icon: Check },
      { name: "2 Wheeler Parking", type: "free", icon: Car },
      { name: "4 Wheeler Parking", type: "free", icon: Car },
      { name: "Desk Charging Ports", type: "free", icon: Zap },
      { name: "Acoustic Phone Booths", type: "premier", icon: PhoneCall },
      { name: "Meeting & AV Boardrooms", type: "paid", icon: Layers },
      { name: "Security Personnel & CCTV", type: "free", icon: Lock },
      { name: "Separate Male/Female Washroom", type: "free", icon: Check },
      { name: "Cafeteria & Pantry Lounge", type: "free", icon: Coffee },
      { name: "Fire Extinguisher & Alarms", type: "free", icon: Check },
      { name: "First Aid Emergency Kit", type: "free", icon: Check },
    ],
    []
  );

  const scrollToForm = () => {
    const el =
      document.getElementById("sticky-lead-form-wrapper") ||
      document.getElementById("enquiry-booking-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-32 sm:pb-28 lg:pb-16 text-slate-800 overflow-x-clip">
      {/* 1. Breadcrumbs Bar */}
      <div className="bg-white border-b border-slate-200/80 py-3 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 overflow-x-auto whitespace-nowrap no-scrollbar py-0.5">
            <Link href="/" className="hover:text-[#0A1F66] transition shrink-0">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <Link
              href={`/${rawCity.toLowerCase()}`}
              className="hover:text-[#0A1F66] capitalize transition shrink-0"
            >
              {cityName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="text-slate-500 shrink-0">
              {item.location?.area || "Coworking"}
            </span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="text-[#0A1F66] font-bold truncate max-w-[130px] sm:max-w-xs shrink-0">
              {item.title}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyAddress}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1E5BFF] transition cursor-pointer shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-600">Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        {/* 2. Photo Showcase Gallery */}
        {/* Mobile Swipeable Gallery Carousel (< md) */}
        <div className="md:hidden relative rounded-2xl overflow-hidden bg-slate-900 shadow-md">
          <div
            id="mobile-gallery-scroll"
            onScroll={(e) => {
              const el = e.currentTarget;
              const index = Math.round(el.scrollLeft / (el.clientWidth || 1));
              if (index !== activeMobilePhotoIndex) {
                setActiveMobilePhotoIndex(index);
              }
            }}
            className="flex w-full overflow-x-auto snap-x snap-mandatory scrollbar-none aspect-[16/11]"
          >
            {fullGallery.map((img, idx) => (
              <div
                key={idx}
                onClick={() => {
                  setActivePhotoIndex(idx);
                  setLightboxOpen(true);
                }}
                className="w-full flex-none snap-center relative h-full cursor-pointer"
              >
                <Image
                  src={img}
                  alt={
                    (Array.isArray(item.seo?.altTexts) && item.seo.altTexts[idx]) ||
                    item.media?.[idx]?.altText ||
                    `${item.title} photo ${idx + 1}`
                  }
                  fill
                  priority={idx === 0}
                  loading={idx === 0 ? "eager" : undefined}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 90vw, 800px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
              </div>
            ))}
          </div>

          {/* Top Left: Popular Badge */}
          <div className="absolute top-3 left-3 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/95 text-[#0A1F66] shadow-md backdrop-blur-md">
              <Flame className="w-3 h-3 text-[#F4A900] fill-[#F4A900]" />
              <span>Popular Choice</span>
            </span>
          </div>

          {/* Top Right: Share Button */}
          <div className="absolute top-3 right-3">
            <button
              type="button"
              onClick={handleCopyAddress}
              className="p-2 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition active:scale-95 cursor-pointer"
              aria-label="Share listing"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Bottom Right: Photo Counter Pill (Tap opens Lightbox) */}
          <div className="absolute bottom-3 right-3">
            <button
              type="button"
              onClick={() => {
                setActivePhotoIndex(activeMobilePhotoIndex);
                setLightboxOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-white bg-black/60 hover:bg-black/80 backdrop-blur-md shadow transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#1E5BFF]" />
              <span>
                {activeMobilePhotoIndex + 1} / {fullGallery.length}
              </span>
            </button>
          </div>

          {/* Bottom Left: Mini Indicator Dots */}
          <div className="absolute bottom-3.5 left-3 flex items-center gap-1.5 pointer-events-none">
            {fullGallery.slice(0, Math.min(fullGallery.length, 7)).map((_, dotIdx) => (
              <span
                key={dotIdx}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  activeMobilePhotoIndex === dotIdx
                    ? "w-4 bg-white"
                    : "w-1.5 bg-white/50"
                }`}
              />
            ))}
            {fullGallery.length > 7 && (
              <span className="text-[10px] font-bold text-white/90 drop-shadow-sm ml-0.5">
                +{fullGallery.length - 7}
              </span>
            )}
          </div>
        </div>

        {/* Desktop Photo Showcase Gallery (Fully Responsive & Dynamic for 1, 2, 3, 4, 10+ photos) */}
        <div
          className={`hidden md:grid gap-3 sm:gap-4 ${
            fullGallery.length === 1
              ? "grid-cols-1"
              : fullGallery.length === 2
              ? "grid-cols-2"
              : "grid-cols-3"
          }`}
        >
          {/* Main Large Photo */}
          <div
            onClick={() => {
              setActivePhotoIndex(0);
              setLightboxOpen(true);
            }}
            className={`${
              fullGallery.length === 1
                ? "col-span-1 aspect-[21/9] sm:aspect-[2.3/1]"
                : fullGallery.length === 2
                ? "col-span-1 aspect-[16/10] sm:aspect-[16/9.5]"
                : "col-span-2 aspect-[16/10] sm:aspect-[16/9.5]"
            } relative rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-900 border border-slate-200/90 shadow-[0_4px_24px_rgba(10,31,102,0.06)] hover:shadow-[0_16px_36px_rgba(10,31,102,0.12)] transition-all duration-500 cursor-pointer group`}
          >
            <Image
              src={primaryImage}
              alt={
                (Array.isArray(item.seo?.altTexts) && item.seo.altTexts[0]) ||
                item.media?.[0]?.altText ||
                item.title
              }
              fill
              priority
              loading="eager"
              sizes="(max-width: 768px) 100vw, 66vw"
              className="object-cover group-hover:scale-[1.03] transition-transform duration-700 ease-out"
            />
            {/* Subtle natural contrast overlay - zero white gloss/glare */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-70 group-hover:opacity-40 transition-opacity" />

            {/* Popular / Verified Badge */}
            <div className="absolute top-3.5 sm:top-4 left-3.5 sm:left-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white/95 text-[#0A1F66] shadow-sm border border-slate-100">
                <Flame className="w-3.5 h-3.5 text-[#F4A900] fill-[#F4A900]" />
                <span>Popular Choice</span>
              </span>
            </div>

            {/* Modern Hover Expand Pill */}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950/80 text-white text-xs font-semibold backdrop-blur-md shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Click to Expand</span>
              </span>
            </div>

            {/* View All Photos Button */}
            <div className="absolute bottom-3.5 sm:bottom-4 right-3.5 sm:right-4">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePhotoIndex(0);
                  setLightboxOpen(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-800 bg-white/95 hover:bg-white hover:text-[#0A1F66] shadow-md border border-slate-200/80 transition-all active:scale-95 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#1E5BFF]" />
                <span>
                  {fullGallery.length === 1
                    ? "View photo"
                    : `View all ${fullGallery.length} photos`}
                </span>
              </button>
            </div>
          </div>

          {/* Secondary Stacked Photos (Only when more than 1 photo exists) */}
          {fullGallery.length > 1 && (
            <div
              className={`col-span-1 grid gap-3 sm:gap-4 ${
                fullGallery.length === 2
                  ? "grid-cols-1"
                  : fullGallery.length === 3
                  ? "grid-cols-1 grid-rows-2 h-full"
                  : "grid-cols-1 grid-rows-3 h-full"
              }`}
            >
              {fullGallery.slice(1, 4).map((photoUrl, idx) => {
                const photoNum = idx + 2;
                const isLastVisible = idx === 2 && fullGallery.length > 4;
                const remainingCount = fullGallery.length - 4;

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setActivePhotoIndex(idx + 1);
                      setLightboxOpen(true);
                    }}
                    className={`relative rounded-xl sm:rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/90 shadow-[0_4px_16px_rgba(10,31,102,0.04)] hover:shadow-[0_12px_28px_rgba(10,31,102,0.1)] transition-all duration-500 cursor-pointer group ${
                      fullGallery.length === 2
                        ? "aspect-[16/10] sm:aspect-[16/9.5]"
                        : fullGallery.length === 3
                        ? "h-full min-h-[140px]"
                        : "h-full min-h-[100px]"
                    }`}
                  >
                    <Image
                      src={photoUrl}
                      alt={
                        (Array.isArray(item.seo?.altTexts) && item.seo.altTexts[idx + 1]) ||
                        item.media?.[idx + 1]?.altText ||
                        `${item.title} photo ${photoNum}`
                      }
                      fill
                      sizes="(max-width: 768px) 33vw, 33vw"
                      className="object-cover group-hover:scale-[1.04] transition-transform duration-700 ease-out"
                    />
                    <div className="absolute inset-0 bg-slate-950/10 group-hover:bg-slate-950/25 transition-colors" />

                    {/* Subtle Expand icon on hover */}
                    <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      <span className="p-1.5 rounded-lg bg-black/60 text-white backdrop-blur-xs flex items-center justify-center">
                        <Maximize2 className="w-3 h-3" />
                      </span>
                    </div>

                    {/* +N More Overlay if vendor uploaded more than 4 photos */}
                    {isLastVisible && (
                      <div className="absolute inset-0 bg-slate-950/75 group-hover:bg-slate-950/85 backdrop-blur-[2px] flex flex-col items-center justify-center text-white transition">
                        <span className="text-xl sm:text-2xl font-black">+{remainingCount}</span>
                        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-200">
                          More Photos
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Property Title, Location & Verified Badges Header */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-200/80">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-[#1E5BFF] border border-blue-200/60">
                {categoryName}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> i-VANTAGE Verified Hub
              </span>
              {item.availability === "temporarily_unavailable" && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/80">
                  Limited Inventory
                </span>
              )}
              {item.availability === "sold_out" && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200/80">
                  Currently Sold Out
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-3xl lg:text-4xl font-black text-[#0A1F66] tracking-tight leading-snug break-words">
              {item.seo?.h1?.trim() || item.title}
            </h1>

            <div className="flex flex-wrap items-center gap-y-1.5 gap-x-3 text-xs sm:text-sm text-slate-600">
              <div className="flex items-start gap-1 font-semibold text-slate-700 min-w-0">
                <MapPin className="w-4 h-4 text-[#1E5BFF] shrink-0 mt-0.5" />
                <span className="line-clamp-2">{fullAddress}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyAddress}
                className="text-xs font-bold text-[#1E5BFF] hover:underline cursor-pointer shrink-0"
              >
                {copied ? "Copied!" : "Copy Address"}
              </button>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-blue-50 text-[#0A1F66] border border-blue-200/60">
                <TrendingUp className="w-3.5 h-3.5 text-[#1E5BFF] shrink-0" />
                <span>Zero Brokerage • Direct Verified Terms</span>
              </span>
            </div>
          </div>

          <div className="flex items-center md:flex-col md:items-end justify-between md:justify-start gap-1.5 bg-slate-50 md:bg-transparent p-3 md:p-0 rounded-xl border md:border-0 border-slate-200/80 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0A1F66] text-white font-black text-xs shadow-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Verified Hub</span>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Inspected Commercial Listing
            </span>
          </div>
        </div>

        {/* 4. Two-Column Layout (Left: Content Sections, Right: Sticky Booking/Enquiry) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
          {/* LEFT COLUMN: Seating Options, Why Us, Location, Amenities, House Rules, FAQs */}
          <div className="lg:col-span-2 space-y-10">
            {/* A. SELECT A SEATING OPTION (myHQ Core Component) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="relative pb-2">
                  <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-[#0A1F66]">
                    Select a Seating Option
                  </h2>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#1E5BFF] rounded-full" />
                </div>
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="text-xs font-bold text-[#1E5BFF] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Need custom layout?</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Seating Cards Stack */}
              <div className="space-y-3.5">
                {seatingOptions.map((option) => {
                  const isSelected = option.id === selectedPlanId;

                  return (
                    <div
                      key={option.id}
                      onClick={() => setSelectedPlanId(option.id)}
                      className={`group relative bg-white rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? "border-[#1E5BFF] ring-2 ring-[#1E5BFF]/20 shadow-md bg-blue-50/20"
                          : "border-slate-200/90 hover:border-slate-300 hover:shadow-sm"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center">
                        {/* Seating Option Thumbnail */}
                        <div className="relative w-full sm:w-44 h-36 sm:h-28 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                          <Image
                            src={option.image}
                            alt={option.name}
                            fill
                            sizes="(max-width: 640px) 100vw, 180px"
                            className="object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          {option.isPopular && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#1E5BFF] text-white shadow-xs">
                              POPULAR
                            </span>
                          )}
                          {option.statusLabel && (
                            <span className="sm:hidden absolute bottom-2 left-2 text-[10px] font-bold text-white bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded-md">
                              {option.statusLabel}
                            </span>
                          )}
                        </div>

                        {/* Plan Details & Features */}
                        <div className="flex-1 space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-bold text-[#0A1F66] group-hover:text-[#1E5BFF] transition-colors">
                              {option.name}
                            </h3>
                            {option.statusLabel && (
                              <span className="hidden sm:inline-block text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                {option.statusLabel}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
                            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{option.capacityLabel}</span>
                          </p>

                          {/* Feature Tags (Full readable text wrapping, no truncate cutting off) */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {option.features.slice(0, 4).map((feat, fIdx) => (
                              <span
                                key={fIdx}
                                className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md font-medium leading-tight"
                              >
                                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>{feat}</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Pricing & Selection CTA */}
                        <div className="pt-3 sm:pt-0 border-t border-slate-100 sm:border-t-0 sm:border-l sm:border-slate-100 sm:pl-5 flex items-center sm:flex-col sm:items-end justify-between sm:justify-center gap-3 shrink-0">
                          <div className="text-left sm:text-right">
                            <div className="text-xs text-slate-400 line-through">
                              ₹{option.originalPrice.toLocaleString("en-IN")}
                            </div>
                            <div className="flex items-baseline gap-1">
                              <span className="text-lg sm:text-xl font-black text-[#0A1F66]">
                                ₹{option.price.toLocaleString("en-IN")}
                              </span>
                              <span className="text-xs font-semibold text-slate-500">
                                /{option.unit}
                              </span>
                            </div>
                            <span className="inline-block mt-0.5 text-[10px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded tracking-wide">
                              {option.discountCode}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPlanId(option.id);
                            }}
                            className={`min-w-[100px] sm:w-32 py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${
                              isSelected
                                ? "bg-[#0A1F66] text-white shadow-xs"
                                : "bg-white hover:bg-slate-50 text-[#0A1F66] border border-slate-300"
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selected</span>
                              </>
                            ) : (
                              <span>Select Plan</span>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* B. "Why book Workspaces with i-VANTAGE ?" Banner (myHQ Match) */}
            <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-[#0A1F66] via-[#0E2A8C] to-[#1E5BFF] text-white shadow-md space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#F4A900]">
                  THE i-VANTAGE ADVANTAGE
                </span>
                <h3 className="text-lg sm:text-xl font-black tracking-tight">
                  Why book Workspaces with i-VANTAGE ?
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20">
                    <Building2 className="w-5 h-5 text-blue-200" />
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-white">Unique Grade A Spaces</h4>
                    <p className="text-xs text-blue-100/80 leading-relaxed">
                      Hand-curated premium corporate towers with verified acoustics and ergonomic furniture.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20">
                    <Tag className="w-5 h-5 text-amber-300" />
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-white">Economical Direct Pricing</h4>
                    <p className="text-xs text-blue-100/80 leading-relaxed">
                      Direct operator rates with zero brokerage, zero markup, and 100% transparent agreements.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20">
                    <Zap className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-white">Hassle-free Move-in</h4>
                    <p className="text-xs text-blue-100/80 leading-relaxed">
                      Plug-and-play setups with instant high-speed Wi-Fi credentials. Start working immediately.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20">
                    <Users className="w-5 h-5 text-purple-200" />
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-white">Dedicated Enterprise Concierge</h4>
                    <p className="text-xs text-blue-100/80 leading-relaxed">
                      Free assisted site tours, customized office floorplans, and priority booking support.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* C. LOCATION DETAILS (myHQ Section 3) */}
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
                  CONNECTIVITY & ACCESS
                </span>
                <h3 className="text-lg font-black text-[#0A1F66]">
                  Location Details
                </h3>
              </div>

              {/* Address card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Center Address
                </p>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#1E5BFF] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                    {fullAddress}
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${item.title} ${fullAddress}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1E5BFF] hover:underline"
                  >
                    <span>Get Directions on Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {copied ? "Copied to clipboard!" : "Copy Full Address"}
                  </button>
                </div>
              </div>

              {/* Transit Highlights Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3.5 rounded-xl border border-slate-100 bg-white shadow-2xs space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 block">🚇 Metro Station</span>
                  <p className="text-xs font-bold text-slate-900">300m Walking Distance</p>
                  <p className="text-[11px] text-slate-500">Rapid Metro & Yellow Line direct</p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-100 bg-white shadow-2xs space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 block">✈️ Airport Access</span>
                  <p className="text-xs font-bold text-slate-900">20 Mins Drive</p>
                  <p className="text-[11px] text-slate-500">Fast corridor via Expressway</p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-100 bg-white shadow-2xs space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 block">☕ Food & Dining</span>
                  <p className="text-xs font-bold text-slate-900">2 Mins Walk</p>
                  <p className="text-[11px] text-slate-500">Cafes, banks & fine restaurants</p>
                </div>
              </div>
            </section>

            {/* D. ABOUT THE CENTER & OPERATING HOURS (myHQ Section 3) */}
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
                  MANAGED INFRASTRUCTURE
                </span>
                <h3 className="text-lg font-black text-[#0A1F66]">
                  About {item.title}
                </h3>
              </div>

              {/* ChatGPT-Grade Formatted Markdown Description */}
              <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ node, ...props }) => (
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-3 last:mb-0" {...props} />
                    ),
                    strong: ({ node, ...props }) => (
                      <strong className="font-bold text-[#0A1F66] tracking-tight" {...props} />
                    ),
                    h1: ({ node, ...props }) => (
                      <h3 className="text-base sm:text-lg font-black text-[#0A1F66] mt-5 mb-2.5 pt-2 border-t border-slate-100 first:border-t-0 first:pt-0" {...props} />
                    ),
                    h2: ({ node, ...props }) => (
                      <h4 className="text-sm sm:text-base font-bold text-[#0A1F66] mt-4 mb-2 flex items-center gap-1.5" {...props} />
                    ),
                    h3: ({ node, ...props }) => (
                      <h5 className="text-xs sm:text-sm font-bold text-[#0A1F66] mt-3.5 mb-1.5" {...props} />
                    ),
                    ul: ({ node, ...props }) => (
                      <ul className="my-2.5 space-y-1.5 pl-5 list-disc marker:text-[#1E5BFF] text-slate-600 text-xs sm:text-sm" {...props} />
                    ),
                    ol: ({ node, ...props }) => (
                      <ol className="my-2.5 space-y-1.5 pl-5 list-decimal marker:text-[#0A1F66] marker:font-bold text-slate-600 text-xs sm:text-sm" {...props} />
                    ),
                    li: ({ node, ...props }) => (
                      <li className="leading-relaxed pl-1" {...props} />
                    ),
                    blockquote: ({ node, ...props }) => (
                      <blockquote className="my-3 pl-3.5 border-l-3 border-[#1E5BFF] bg-blue-50/50 py-2 pr-3 rounded-r-lg text-slate-700 italic text-xs" {...props} />
                    ),
                    a: ({ node, ...props }) => (
                      <a className="text-[#1E5BFF] font-semibold underline underline-offset-2 hover:text-[#0A1F66] transition" target="_blank" rel="noopener noreferrer" {...props} />
                    ),
                  }}
                >
                  {formatMarkdownDescription(
                    item.description ||
                      `${item.title} is an ultra-premium managed workspace designed for fast-growing companies, enterprises, and discerning professionals. Featuring soundproof executive suites, ergonomic workstations, and high-speed enterprise fiber connectivity.\n\nThe center provides seamless hospitality with dedicated business concierge, receptionist greeting, mail management, and curated networking community events.`
                  )}
                </ReactMarkdown>
              </div>

              {/* Workspace Timings Card (Exact myHQ Match) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#1E5BFF]" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A1F66]">
                    Workspace Timings
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-white border border-slate-200/60">
                    <span className="text-slate-400 block text-[10px] font-bold">MON - FRI</span>
                    <span className="font-bold text-slate-800">8:00 AM – 8:30 PM</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200/60">
                    <span className="text-slate-400 block text-[10px] font-bold">SATURDAY</span>
                    <span className="font-bold text-slate-800">9:00 AM – 6:00 PM</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200/60">
                    <span className="text-slate-400 block text-[10px] font-bold">SUNDAY</span>
                    <span className="font-bold text-emerald-700">24/7 Keycard for Cabins</span>
                  </div>
                </div>
              </div>

              {/* Hub Metadata Badges */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-6 text-xs text-slate-600">
                <span>
                  <strong>Center Capacity:</strong> {item.capacity || 150} Total Seats
                </span>
                <span>
                  <strong>Building Grade:</strong> Grade A Corporate Park
                </span>
                <span>
                  <strong>Managed By:</strong>{" "}
                  {item.vendorId?.businessName || item.vendorId?.name || "i-VANTAGE Verified Partner"}
                </span>
              </div>
            </section>

            {/* E. COMMON AMENITIES (Categorized & Verified, myHQ Section 3) */}
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
                    FEATURE BREAKDOWN
                  </span>
                  <h3 className="text-lg font-black text-[#0A1F66]">
                    Common Amenities & Facilities
                  </h3>
                </div>

                {/* Legend badges */}
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Free Included
                  </span>
                  <span className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-[#1E5BFF]" /> Premier Feature
                  </span>
                </div>
              </div>

              {/* Notice Banner (Exact myHQ Match) */}
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/60 text-xs text-blue-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-[#1E5BFF] shrink-0 mt-0.5" />
                <span>
                  Amenities like reserved 4-wheeler parking and dedicated phone booths are limited and subject to availability at the center.
                </span>
              </div>

              {/* Available Included Amenities Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    AVAILABLE AT THIS CENTER
                  </h4>
                  <span className="text-xs font-semibold text-slate-500">
                    {centerAmenities.length} Amenities
                  </span>
                </div>

                <div className="grid grid-cols-1 min-[440px]:grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {(showAllAmenities ? centerAmenities : centerAmenities.slice(0, 6)).map((amenity, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/70 flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <amenity.icon className="w-4 h-4 text-[#1E5BFF] shrink-0" />
                        <span className="font-semibold text-slate-800 leading-tight">
                          {amenity.name}
                        </span>
                      </div>
                      {amenity.type === "free" && (
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md shrink-0">
                          Free
                        </span>
                      )}
                      {amenity.type === "premier" && (
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded-md shrink-0">
                          Premier
                        </span>
                      )}
                      {amenity.type === "paid" && (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-md shrink-0">
                          On-Demand
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {centerAmenities.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllAmenities(!showAllAmenities)}
                    className="w-full sm:w-auto mt-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#0A1F66] transition cursor-pointer active:scale-98 shadow-2xs"
                  >
                    <span>
                      {showAllAmenities
                        ? "Show Fewer Amenities"
                        : `View All ${centerAmenities.length} Amenities (+${centerAmenities.length - 6} more)`}
                    </span>
                    {showAllAmenities ? (
                      <ChevronUp className="w-3.5 h-3.5 text-[#1E5BFF]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[#1E5BFF]" />
                    )}
                  </button>
                )}
              </div>

              {/* Not Included / Optional Section */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  NOT INCLUDED / OPTIONAL UPGRADES
                </h4>
                <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                  <span className="px-3 py-1 rounded-lg bg-slate-100 font-medium">
                    Heavy Production Printing (available on nominal per-sheet basis)
                  </span>
                  <span className="px-3 py-1 rounded-lg bg-slate-100 font-medium">
                    Dedicated Private Server Racks (available upon request)
                  </span>
                </div>
              </div>
            </section>

            {/* F. House Rules & Guidelines */}
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-4">
              <h3 className="text-lg font-black text-[#0A1F66]">
                House Rules & Workspace Policies
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Business Decorum:</strong> Professional and respectful work atmosphere in open spaces.
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Visitor Policy:</strong> External guests require reception sign-in and escort.
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Quiet Calling Zones:</strong> Dedicated soundproof phone booths for long client calls.
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Clean Desk & Smoke-Free:</strong> 100% smoke-free premises with daily sanitization.
                  </span>
                </div>
              </div>
            </section>

            {/* G. Frequently Asked Questions (FAQ) */}
            <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
                  HELPFUL ANSWERS
                </span>
                <h3 className="text-lg font-black text-[#0A1F66]">
                  Frequently Asked Questions
                </h3>
              </div>

              <div className="space-y-3">
                {[
                  {
                    q: "Can I schedule a physical site visit before committing?",
                    a: "Yes, absolutely! Fill out the schedule form or click 'Book a Visit'. Our dedicated workspace concierge will arrange a personalized walkthrough with the center manager at your preferred time with zero fees.",
                  },
                  {
                    q: "Are there any hidden brokerage charges or security deposits?",
                    a: "No. i-VANTAGE operates with a strict Zero Brokerage policy. You deal with direct partner rates. Security deposits are standard 1-2 months for dedicated cabins, fully refundable upon move-out.",
                  },
                  {
                    q: "How soon can our team move in?",
                    a: "For Open Desks and Dedicated Desks, you can move in the very same day. For Private Cabins, move-in can take place within 24 to 48 hours once agreements and access cards are configured.",
                  },
                  {
                    q: "Can we register our company GST and business address here?",
                    a: "Yes! Dedicated Desks and Private Cabins include documentation support for GST registration, ROC company incorporation, and signage display.",
                  },
                  {
                    q: "What is the policy for meeting room usage?",
                    a: "All dedicated members receive complimentary meeting room credits every month. Additional hours can be easily reserved on-demand via our portal or at the front desk.",
                  },
                ].map((faq, fIdx) => {
                  const isOpen = openFaq === fIdx;
                  return (
                    <div
                      key={fIdx}
                      className="border border-slate-200 rounded-xl overflow-hidden transition"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : fIdx)}
                        className="w-full p-4 text-left font-bold text-xs sm:text-sm text-[#0A1F66] flex items-center justify-between gap-4 bg-slate-50/50 hover:bg-slate-50 transition cursor-pointer"
                      >
                        <span>{faq.q}</span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#1E5BFF] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="p-4 pt-2 text-xs text-slate-600 bg-white leading-relaxed border-t border-slate-100">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Booking & Sticky Lead Enquiry Column */}
          <div
            id="enquiry-booking-section"
            className="lg:col-span-1 self-stretch flex flex-col space-y-4 scroll-mt-20"
          >
            {/* Widget 1: Dynamic Plan Booking Summary Card */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-md space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#1E5BFF]">
                  SELECTED SEATING PLAN
                </span>
                <h3 className="text-base sm:text-lg font-black text-[#0A1F66] leading-tight">
                  Book {activePlan.name} at {item.title}
                </h3>
              </div>

              {/* Price display */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                    Member Rate
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-black text-[#0A1F66]">
                      ₹{activePlan.price.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      /{activePlan.unit}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-400 line-through block">
                    ₹{activePlan.originalPrice.toLocaleString("en-IN")}
                  </span>
                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800">
                    SAVE {Math.round((1 - activePlan.price / activePlan.originalPrice) * 100)}%
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Proceed to select dates, team size, and tour schedule:
              </p>

              {/* CTA Button */}
              <button
                type="button"
                onClick={scrollToForm}
                className="w-full py-3 bg-gradient-to-r from-[#0A1F66] to-[#1E5BFF] hover:brightness-110 active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Schedule a Tour / Book Desk</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {/* Offer Banner (myHQ Match) */}
              <div className="pt-2">
                <div
                  onClick={() => setShowOffers(!showOffers)}
                  className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between text-xs text-emerald-900 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs">
                      Get 15% OFF (upto ₹5,000). Use {activePlan.discountCode}
                    </span>
                  </div>
                  <span className="text-[10px] font-extrabold text-emerald-700 underline shrink-0">
                    {showOffers ? "Hide" : "2 Offers"}
                  </span>
                </div>

                {showOffers && (
                  <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">IVANTAGE15</span>
                      <span className="text-[10px] text-emerald-600 font-bold">15% OFF on 3+ Months</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">MEET15</span>
                      <span className="text-[10px] text-emerald-600 font-bold">₹500 off meeting rooms</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Widget 2: "Planning a meeting?" Cross-Sell Mini Card (Exact myHQ Match) */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex items-center gap-3.5">
              <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                <Image
                  src="/images/workspace/conf3.webp"
                  alt="Meeting room"
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="text-xs font-bold text-[#0A1F66] truncate">
                  Planning a team meeting?
                </h4>
                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  Book a meeting room at this workspace for team discussions or client pitches.
                </p>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-xs font-black text-[#0A1F66]">
                    From ₹1,200<span className="text-[10px] font-normal text-slate-500">/hr</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const mr = seatingOptions.find((p) => p.id === "meeting-room");
                      if (mr) setSelectedPlanId(mr.id);
                      scrollToForm();
                    }}
                    className="text-[11px] font-bold text-[#1E5BFF] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Explore</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Widget 3: Dynamic Advisor Contact Block & Direct Enquiry Lead Form */}
            <div
              id="sticky-lead-form-wrapper"
              className="lg:sticky lg:top-[76px] z-20 space-y-4 max-h-[calc(100vh-86px)] overflow-y-auto no-scrollbar scroll-mt-20 transition-all duration-200"
            >
              <PublicContactBlock
                listingId={item._id ? item._id.toString() : String(item.id)}
                listingTitle={item.title}
                slug={item.slug || ""}
                initialContact={item.contact || null}
                availability={item.availability || "available"}
                onEnquireClick={() => {
                  scrollToForm();
                  const input = document.querySelector(
                    "#sticky-lead-form-wrapper form input"
                  ) as HTMLInputElement | null;
                  input?.focus();
                }}
              />
              <ListingEnquiryForm
                listingId={item._id ? item._id.toString() : String(item.id)}
                listingTitle={item.title}
                selectedPlan={activePlan.name}
                planPrice={activePlan.price}
                planUnit={activePlan.unit}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block truncate">
              {activePlan.name}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-base font-black text-[#0A1F66]">
                ₹{activePlan.price.toLocaleString("en-IN")}
              </span>
              <span className="text-xs text-slate-500 font-medium">/{activePlan.unit}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={scrollToForm}
            className="shrink-0 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0A1F66] to-[#1E5BFF] hover:brightness-110 active:scale-95 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Book Tour / Desk</span>
          </button>
        </div>
      </div>

      {/* 6. Fullscreen Photo Lightbox Modal */}
      {lightboxOpen && (
        <div className="fixed inset-0 z-[99999] bg-black/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 animate-in fade-in duration-200">
          {/* Top Bar */}
          <div className="flex items-center justify-between text-white pb-4 max-w-6xl mx-auto w-full">
            <span className="text-sm font-bold">
              {activePhotoIndex + 1} / {fullGallery.length} Photos • {item.title}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Photo View */}
          <div className="relative flex-1 max-w-5xl mx-auto w-full flex items-center justify-center">
            <div className="relative w-full h-[60vh] sm:h-[70vh] rounded-2xl overflow-hidden">
              <Image
                src={fullGallery[activePhotoIndex]}
                alt={`Photo ${activePhotoIndex + 1}`}
                fill
                priority
                loading="eager"
                sizes="(max-width: 1024px) 100vw, 1024px"
                className="object-contain"
              />
            </div>

            {/* Prev Button */}
            {activePhotoIndex > 0 && (
              <button
                type="button"
                onClick={() => setActivePhotoIndex((prev) => prev - 1)}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition cursor-pointer"
              >
                <ChevronRight className="w-6 h-6 rotate-180" />
              </button>
            )}

            {/* Next Button */}
            {activePhotoIndex < fullGallery.length - 1 && (
              <button
                type="button"
                onClick={() => setActivePhotoIndex((prev) => prev + 1)}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Thumbnail Strip */}
          <div className="max-w-4xl mx-auto w-full pt-4 flex items-center gap-2 overflow-x-auto pb-2 justify-center">
            {fullGallery.map((imgUrl, thumbIdx) => (
              <button
                key={thumbIdx}
                type="button"
                onClick={() => setActivePhotoIndex(thumbIdx)}
                className={`relative w-16 sm:w-20 h-12 sm:h-14 rounded-lg overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                  activePhotoIndex === thumbIdx
                    ? "border-[#1E5BFF] scale-105"
                    : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                <Image
                  src={imgUrl}
                  alt={`Thumbnail ${thumbIdx + 1}`}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
