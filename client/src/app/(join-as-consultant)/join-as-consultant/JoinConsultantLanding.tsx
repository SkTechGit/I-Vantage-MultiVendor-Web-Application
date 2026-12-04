"use client";

import { useEffect, useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  AtSign,
  BadgeCheck,
  Building,
  Building2,
  CalendarCheck,
  Check,
  ChevronDown,
  CircleAlert,
  FileText,
  GraduationCap,
  Handshake,
  Info,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  MapPin,
  MessageSquareText,
  Phone,
  Quote,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Wallet,
  Workflow,
} from "lucide-react";
import { trackIvcEvent } from "@/lib/ivc-analytics";
import { JOIN_CONSULTANT_FAQS } from "./join-consultant-faqs";
import IndiaExpansionMap from "./IndiaExpansionMap";
import JoinApplicationSection from "./JoinApplicationSection";

const HERO_PILLARS = ["Explore", "Connect", "Build", "Expand"];

const OPPORTUNITY_ROLES = [
  {
    icon: Building2,
    title: "Match businesses to workspaces",
    description:
      "Connect startups and companies with coworking and office spaces that fit.",
  },
  {
    icon: MessageSquareText,
    title: "Manage customer enquiries",
    description: "Respond to leads, understand requirements and guide decisions.",
  },
  {
    icon: Handshake,
    title: "Build key relationships",
    description: "Partner with property owners, operators and business partners.",
  },
  {
    icon: CalendarCheck,
    title: "Coordinate visits & bookings",
    description: "Schedule workspace tours and help customers close bookings.",
  },
  {
    icon: FileText,
    title: "Manage property listings",
    description:
      "Keep your assigned portfolio accurate, attractive and up to date.",
  },
  {
    icon: Search,
    title: "Create SEO-friendly listings",
    description: "Write listings that rank well and convert online visitors.",
  },
  {
    icon: Workflow,
    title: "Follow up via the CRM",
    description: "Track every conversation and next step in the i-VANTAGE CRM.",
  },
  {
    icon: Lightbulb,
    title: "Spot new opportunities",
    description:
      "Identify fresh workspace business opportunities in your market.",
  },
];

const JOURNEY_STAGES = [
  {
    stage: 1,
    title: "Start in Delhi NCR",
    description:
      "Learn the business, understand the coworking industry and manage your assigned property portfolio.",
  },
  {
    stage: 2,
    title: "Prove your potential",
    description:
      "Demonstrate performance, customer management, business development and operational ownership.",
  },
  {
    stage: 3,
    title: "Explore new cities",
    description:
      "High-performing consultants may get the opportunity to expand into cities such as Jaipur, Chandigarh, Lucknow, Ahmedabad and other Indian markets.",
  },
  {
    stage: 4,
    title: "Build a city business",
    description:
      "Take responsibility for developing local workspace partnerships, managing business opportunities and growing the i-VANTAGE presence in your city.",
  },
];

const PLATFORM_HIGHLIGHTS = [
  {
    stat: "~10",
    icon: Building,
    title: "Assigned workspace properties",
    description: "Your own portfolio to manage from day one.",
  },
  {
    stat: "40–50",
    icon: Layers,
    title: "Associated property listings",
    description: "An initial portfolio model to start building pipeline.",
  },
];

const PLATFORM_TOOLS = [
  {
    icon: AtSign,
    title: "Official i-VANTAGE email ID",
    description: "Represent the brand professionally.",
  },
  {
    icon: Phone,
    title: "Official business phone number",
    description: "A dedicated line for your customers.",
  },
  {
    icon: GraduationCap,
    title: "Structured training",
    description: "Sales, coworking, property listings and SEO.",
  },
  {
    icon: LayoutDashboard,
    title: "CRM & digital tools",
    description: "Everything you need to run your desk.",
  },
  {
    icon: LifeBuoy,
    title: "i-VANTAGE team support",
    description: "Guidance whenever you need it.",
  },
  {
    icon: Wallet,
    title: "Commission opportunity",
    description: "Earn on eligible business conversions.",
  },
  {
    icon: TrendingUp,
    title: "Room to grow",
    description: "Potential to grow into city-level responsibilities.",
  },
];

const WHO_SHOULD_APPLY = [
  "Fresh graduates",
  "BBA, B.Com, MBA and other degree holders",
  "Aspiring entrepreneurs",
  "Interested in business development",
  "Good at communication and relationship building",
  "Comfortable using digital tools",
  "Interested in exploring new cities",
  "Self-motivated and willing to learn",
];

const EARNINGS_STEPS = [
  {
    step: "01",
    icon: Handshake,
    title: "You close a deal",
    description: "Help a business find and book the right workspace.",
  },
  {
    step: "02",
    icon: BadgeCheck,
    title: "Conversion is confirmed",
    description: "The booking qualifies as an eligible conversion.",
  },
  {
    step: "03",
    icon: Wallet,
    title: "You earn commission",
    description: "Paid as per the i-VANTAGE commission policy.",
  },
];

export default function JoinConsultantLanding() {
  const faqBaseId = useId();
  const [activeStage, setActiveStage] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showStickyCta, setShowStickyCta] = useState(false);

  useEffect(() => {
    trackIvcEvent("page_view");
  }, []);

  useEffect(() => {
    const heroEl = document.getElementById("hero-heading");
    const applyEl = document.getElementById("apply");
    if (!heroEl || !applyEl || typeof IntersectionObserver === "undefined") {
      return;
    }

    let heroVisible = true;
    let applyVisible = false;

    const syncVisibility = () => {
      setShowStickyCta(!heroVisible && !applyVisible);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target.id === "hero-heading") {
            heroVisible = entry.isIntersecting;
          } else if (entry.target.id === "apply") {
            applyVisible = entry.isIntersecting;
          }
        }
        syncVisibility();
      },
      { threshold: 0.05 }
    );

    observer.observe(heroEl);
    observer.observe(applyEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.body.classList.toggle("mobile-sticky-bar-active", showStickyCta);
    return () => {
      document.body.classList.remove("mobile-sticky-bar-active");
    };
  }, [showStickyCta]);

  const APPLY_FORM_HREF = "#apply";

  return (
    <div className="bg-white text-[#0A1F66] pb-20 sm:pb-0">
      {/* SECTION 1: HERO */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,#DCE8FF_0%,transparent_58%),linear-gradient(to_bottom,#F5F9FF,#FFFFFF)]"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:px-8 lg:pb-24 lg:pt-16">
          <div className="flex flex-col items-start">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#1E5BFF]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1E5BFF] shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-[#F4A900]" aria-hidden="true" />
              <span>Now inviting i-VANTAGE Consultants in Delhi NCR</span>
            </span>

            <h1
              id="hero-heading"
              className="mt-5 text-[2.35rem] font-extrabold leading-[1.06] tracking-tight text-[#0A1F66] sm:text-5xl lg:text-6xl"
            >
              Your career doesn&apos;t have to follow a{" "}
              <span className="relative whitespace-nowrap text-[#1E5BFF]">
                straight line.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 300 20"
                  className="absolute -bottom-2 left-0 h-3 w-full text-[#F4A900]"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M2 14 C 60 2, 110 20, 160 9 S 260 4, 298 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 text-lg font-semibold text-[#0A1F66] sm:text-xl">
              {HERO_PILLARS.map((word, index) => (
                <span key={word} className="inline-flex items-center gap-3">
                  <span>{word}.</span>
                  {index < HERO_PILLARS.length - 1 ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#F4A900]"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
              ))}
            </p>

            <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-slate-600 sm:text-lg">
              Just graduated and still figuring out what&apos;s next? Start your journey with
              i-VANTAGE. Build real business experience, connect with entrepreneurs, manage coworking
              opportunities and develop your professional network. Prove yourself in Delhi NCR and
              unlock the opportunity to expand into new cities.
            </p>

            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                href={APPLY_FORM_HREF}
                onClick={() => trackIvcEvent("apply_click", { placement: "hero" })}
                className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#F4A900] px-7 text-base font-bold tracking-tight text-[#0A1F66] shadow-[0_8px_24px_-8px_rgba(244,169,0,0.75)] transition hover:-translate-y-0.5 hover:bg-[#D99000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A900]/40 sm:w-auto"
              >
                <span>Apply to become an i-VC</span>
                <ArrowRight
                  className="h-4 w-4 transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <a
                href="#opportunity"
                className="inline-flex h-14 items-center justify-center rounded-full border border-[#1E5BFF]/25 bg-white px-7 text-base font-semibold text-[#1E5BFF] transition hover:border-[#1E5BFF]/50 hover:bg-[#F5F9FF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E5BFF]/20"
              >
                Explore the opportunity
              </a>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
              <p className="flex items-start gap-2 leading-relaxed">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E5BFF]" aria-hidden="true" />
                <span>
                  Independent, commission-based opportunity. Not a fixed-salary employment position.
                </span>
              </p>
              <a
                href="#apply"
                className="font-semibold text-[#1E5BFF] underline underline-offset-4 hover:text-[#0A1F66]"
              >
                Or submit quick interest form below
              </a>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div
              className="absolute -right-6 -top-6 h-40 w-40 rounded-full bg-[#F4A900]/30 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="absolute -bottom-10 -left-10 h-52 w-52 rounded-full bg-[#1E5BFF]/20 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-2xl shadow-[#1E5BFF]/20 ring-1 ring-black/5">
              <Image
                src="/images/consultants/hero.png"
                alt="Two young Indian graduates walking and laughing together through a modern coworking space"
                fill
                priority
                sizes="(min-width: 1024px) 46vw, (min-width: 640px) 512px, 95vw"
                className="object-cover"
              />
            </div>

            <div className="absolute -left-3 top-8 flex items-center gap-3 rounded-2xl border border-[#DCE5F5] bg-white/95 p-3 pr-4 shadow-xl backdrop-blur sm:-left-8">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1E5BFF] text-[#F4A900]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-xs text-slate-500">Start in</span>
                <span className="block text-sm font-bold text-[#0A1F66]">Delhi NCR</span>
              </span>
            </div>

            <div className="absolute -right-3 bottom-8 max-w-[14.5rem] rounded-2xl bg-[#0A1F66] p-4 text-white shadow-xl ring-1 ring-white/10 sm:-right-6">
              <p className="text-sm font-bold leading-snug text-[#F4A900]">
                Your first city is just the beginning.
              </p>
              <p className="mt-1 text-xs text-white/80">
                Jaipur &middot; Chandigarh &middot; Lucknow &middot; Ahmedabad
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: THE OPPORTUNITY */}
      <section
        id="opportunity"
        aria-labelledby="opportunity-heading"
        className="scroll-mt-20 bg-white py-20 lg:py-28"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-end gap-10 lg:grid-cols-[1.2fr_1fr]">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5BFF]">
                <span className="h-px w-6 bg-current" aria-hidden="true" />
                <span>The opportunity</span>
              </p>
              <h2
                id="opportunity-heading"
                className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A1F66] sm:text-4xl lg:text-[2.75rem]"
              >
                What if your first career move could take you places?
              </h2>
              <p className="mt-4 text-pretty text-base leading-relaxed text-slate-600 sm:text-lg">
                An <strong className="font-semibold text-[#0A1F66]">i-VANTAGE Consultant (i-VC)</strong>{" "}
                is an independent business development partner who manages an assigned portfolio of
                coworking and commercial workspace properties. Think of it as running your own
                business desk &mdash; with a platform behind you.
              </p>
            </div>

            <div className="relative hidden aspect-[16/10] overflow-hidden rounded-3xl border border-[#DCE5F5] shadow-md lg:block">
              <Image
                src="/images/consultants/networking.png"
                alt="Young Indian professional shaking hands with a business owner in a coworking lounge"
                fill
                sizes="(min-width: 1024px) 38vw, 100vw"
                className="object-cover"
              />
            </div>
          </div>

          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {OPPORTUNITY_ROLES.map((role) => {
              const Icon = role.icon;
              return (
                <li
                  key={role.title}
                  className="group flex gap-4 rounded-2xl border border-[#DCE5F5] bg-[#F5F9FF]/70 p-4 transition hover:-translate-y-1 hover:border-[#1E5BFF]/40 hover:bg-white hover:shadow-lg hover:shadow-[#1E5BFF]/10 sm:block sm:p-5"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-[#1E5BFF] shadow-sm ring-1 ring-[#DCE5F5] transition group-hover:bg-[#1E5BFF] group-hover:text-[#F4A900]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-[#0A1F66] sm:mt-4">{role.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 sm:mt-1.5">
                      {role.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* SECTION 3: CITY EXPANSION JOURNEY */}
      <section
        id="journey"
        aria-labelledby="journey-heading"
        className="relative scroll-mt-20 overflow-hidden bg-[#0A1F66] py-20 text-white lg:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(30,91,255,0.45),transparent_55%),radial-gradient(circle_at_10%_90%,rgba(244,169,0,0.14),transparent_45%)]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <div className="max-w-3xl">
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#F4A900]">
                  <span className="h-px w-6 bg-current" aria-hidden="true" />
                  <span>The city expansion journey</span>
                </p>
                <h2
                  id="journey-heading"
                  className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]"
                >
                  Start in one city.{" "}
                  <span className="text-[#F4A900]">Build the opportunity to expand.</span>
                </h2>
              </div>

              <ol className="relative mt-10 space-y-8 border-l border-white/15 pl-8 lg:hidden">
                {JOURNEY_STAGES.map((item) => (
                  <li key={item.stage} className="relative">
                    <span className="absolute -left-[2.85rem] grid h-9 w-9 place-items-center rounded-full bg-[#F4A900] text-sm font-extrabold text-[#0A1F66] ring-4 ring-[#0A1F66]">
                      {item.stage}
                    </span>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#F4A900]">
                      Stage {item.stage}
                    </p>
                    <h3 className="mt-1 text-lg font-bold">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-white/75">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ol>

              <p className="mt-6 hidden max-w-xl text-sm leading-relaxed text-white/75 lg:block">
                Begin with structured hands-on ownership in Delhi NCR, build a proven conversion
                track record, and unlock future expansion corridors across major Indian commercial
                markets.
              </p>
            </div>

            <IndiaExpansionMap activeStage={activeStage} />
          </div>

          <ol className="relative mt-16 hidden grid-cols-4 gap-6 lg:grid">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-[1.125rem] h-px bg-gradient-to-r from-[#F4A900] via-white/30 to-white/10"
            />
            {JOURNEY_STAGES.map((item, idx) => {
              const isSelected = activeStage === idx;
              return (
                <li key={item.stage} className="relative">
                  <button
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    onMouseEnter={() => setActiveStage(idx)}
                    className="group block w-full text-left focus:outline-none"
                  >
                    <span
                      className={`relative grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold ring-8 ring-[#0A1F66] transition ${
                        isSelected
                          ? "bg-[#F4A900] text-[#0A1F66] scale-105"
                          : "bg-[#F4A900]/90 text-[#0A1F66] group-hover:bg-[#F4A900]"
                      }`}
                    >
                      {item.stage}
                    </span>
                    <div
                      className={`mt-6 rounded-2xl border p-5 transition ${
                        isSelected
                          ? "border-[#F4A900]/60 bg-white/[0.09] shadow-lg"
                          : "border-white/10 bg-white/[0.05] group-hover:border-white/25 group-hover:bg-white/[0.08]"
                      }`}
                    >
                      <p className="text-xs font-semibold uppercase tracking-widest text-[#F4A900]">
                        Stage {item.stage}
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-white">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/75">
                        {item.description}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#F4A900]/35 bg-[#F4A900]/10 p-5 sm:flex-row sm:items-center">
            <p className="flex items-start gap-3 text-sm leading-relaxed text-white/90">
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#F4A900]" aria-hidden="true" />
              <span>
                Expansion is not guaranteed. Opportunities to move into new cities or take on
                city-level responsibilities depend on individual performance and i-VANTAGE business
                requirements.
              </span>
            </p>
            <Link
              href={APPLY_FORM_HREF}
              onClick={() => trackIvcEvent("apply_click", { placement: "journey" })}
              className="group inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#F4A900] px-5 text-sm font-bold tracking-tight text-[#0A1F66] shadow-[0_8px_24px_-8px_rgba(244,169,0,0.7)] transition hover:-translate-y-0.5 hover:bg-[#D99000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A900]/40"
            >
              <span>Start in Delhi NCR</span>
              <ArrowRight
                className="h-4 w-4 transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 4: WHAT i-VANTAGE PROVIDES + MID-PAGE CTA */}
      <section aria-labelledby="platform-heading" className="bg-[#F5F9FF] py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5BFF]">
              <span className="h-px w-6 bg-current" aria-hidden="true" />
              <span>What i-VANTAGE provides</span>
            </p>
            <h2
              id="platform-heading"
              className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A1F66] sm:text-4xl lg:text-[2.75rem]"
            >
              You bring the ambition.{" "}
              <span className="text-[#1E5BFF]">We provide the platform.</span>
            </h2>
          </div>

          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_HIGHLIGHTS.map((highlight) => {
              const Icon = highlight.icon;
              return (
                <li
                  key={highlight.title}
                  className="flex flex-col rounded-3xl bg-[linear-gradient(135deg,#0A1F66_0%,#1E5BFF_100%)] p-6 text-white shadow-xl shadow-[#1E5BFF]/20 transition hover:-translate-y-1 lg:col-span-2 lg:flex-row lg:items-center lg:gap-6"
                >
                  <span className="text-5xl font-extrabold tracking-tight text-[#F4A900] lg:text-6xl">
                    {highlight.stat}
                  </span>
                  <span className="mt-3 lg:mt-0">
                    <span className="flex items-center gap-2 text-lg font-bold">
                      <Icon className="h-5 w-5 text-[#F4A900]" aria-hidden="true" />
                      <span>{highlight.title}</span>
                    </span>
                    <span className="mt-1 block text-sm text-white/80">
                      {highlight.description}
                    </span>
                  </span>
                </li>
              );
            })}

            {PLATFORM_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <li
                  key={tool.title}
                  className="flex flex-col rounded-3xl border border-[#DCE5F5] bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-[#1E5BFF]/10"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F5F9FF] text-[#1E5BFF]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="mt-4 text-base font-bold text-[#0A1F66]">{tool.title}</span>
                  <span className="mt-1 text-sm leading-relaxed text-slate-600">
                    {tool.description}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-6 text-center text-xs text-slate-500">
            Portfolio size reflects the initial model and may vary by consultant, market and
            business requirements.
          </p>
        </div>
      </section>

      <div className="border-y border-[#DCE5F5] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-4 py-12 text-center sm:px-6 md:flex-row md:justify-between md:text-left lg:px-8">
          <p className="text-xl font-bold text-[#0A1F66] sm:text-2xl">
            Ready to build real business experience?
          </p>
          <Link
            href={APPLY_FORM_HREF}
            onClick={() => trackIvcEvent("apply_click", { placement: "platform" })}
            className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#F4A900] px-7 text-base font-bold tracking-tight text-[#0A1F66] shadow-[0_8px_24px_-8px_rgba(244,169,0,0.7)] transition hover:-translate-y-0.5 hover:bg-[#D99000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A900]/40 sm:w-auto"
          >
            <span>Apply to become an i-VC</span>
            <ArrowRight
              className="h-4 w-4 transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {/* SECTION 5: WHO SHOULD APPLY */}
      <section aria-labelledby="who-heading" className="bg-white py-20 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <div className="relative order-2 lg:order-1">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] border border-[#DCE5F5] shadow-lg">
              <Image
                src="/images/consultants/team.png"
                alt="A group of young Indian graduates collaborating around a laptop in a coworking space"
                fill
                sizes="(min-width: 1024px) 44vw, 95vw"
                className="object-cover"
              />
            </div>
            <blockquote className="relative -mt-12 ml-4 mr-4 rounded-2xl bg-[#F4A900] p-6 text-[#0A1F66] shadow-xl sm:ml-10 sm:mr-auto sm:max-w-sm">
              <Quote className="h-6 w-6 text-[#0A1F66]/45" aria-hidden="true" />
              <p className="mt-2 text-xl font-bold leading-snug text-[#0A1F66]">
                Your attitude matters more than your industry experience.
              </p>
            </blockquote>
          </div>

          <div className="order-1 lg:order-2">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5BFF]">
                <span className="h-px w-6 bg-current" aria-hidden="true" />
                <span>Who should apply?</span>
              </p>
              <h2
                id="who-heading"
                className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A1F66] sm:text-4xl lg:text-[2.75rem]"
              >
                You don&apos;t need a real estate background.
              </h2>
              <p className="mt-4 text-pretty text-base leading-relaxed text-slate-600 sm:text-lg">
                We&apos;re looking for curious, driven people who want to learn how business really
                works.
              </p>
            </div>

            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {WHO_SHOULD_APPLY.map((criterion) => (
                <li
                  key={criterion}
                  className="flex items-start gap-3 rounded-xl border border-[#DCE5F5] bg-[#F5F9FF] px-4 py-3 text-sm font-medium text-[#0A1F66]"
                >
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#1E5BFF] text-white">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span>{criterion}</span>
                </li>
              ))}
            </ul>

            <Link
              href={APPLY_FORM_HREF}
              onClick={() => trackIvcEvent("apply_click", { placement: "who" })}
              className="group mt-8 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#F4A900] px-7 text-base font-bold tracking-tight text-[#0A1F66] shadow-[0_8px_24px_-8px_rgba(244,169,0,0.7)] transition hover:-translate-y-0.5 hover:bg-[#D99000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A900]/40 sm:w-auto"
            >
              <span>Apply to become an i-VC</span>
              <ArrowRight
                className="h-4 w-4 transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 6: EARNINGS & TRANSPARENCY */}
      <section aria-labelledby="earnings-heading" className="bg-[#F5F9FF] py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-[2rem] border border-[#DCE5F5] bg-white shadow-sm lg:grid lg:grid-cols-[1.3fr_1fr]">
            <div className="p-6 sm:p-10 lg:p-14">
              <div className="max-w-3xl">
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5BFF]">
                  <span className="h-px w-6 bg-current" aria-hidden="true" />
                  <span>Earnings &amp; transparency</span>
                </p>
                <h2
                  id="earnings-heading"
                  className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A1F66] sm:text-4xl lg:text-[2.75rem]"
                >
                  Build your business. Earn through successful deals.
                </h2>
                <p className="mt-4 text-pretty text-base leading-relaxed text-slate-600 sm:text-lg">
                  i-VCs earn through eligible commissions on successful business conversions under
                  the i-VANTAGE commission policy. The more value you create for customers and
                  partners, the more you can build.
                </p>
              </div>

              <ol className="mt-10 grid gap-4 sm:grid-cols-3">
                {EARNINGS_STEPS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li
                      key={item.step}
                      className="rounded-2xl border border-[#DCE5F5] bg-[#F8FAFC] p-5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1E5BFF] text-[#F4A900]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="text-sm font-bold text-slate-400">{item.step}</span>
                      </div>
                      <h3 className="mt-4 text-base font-bold text-[#0A1F66]">{item.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </li>
                  );
                })}
              </ol>

              <div
                role="note"
                className="mt-8 flex gap-3 rounded-2xl border-l-4 border-[#F4A900] bg-[#F4A900]/10 p-5"
              >
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#0A1F66]"
                  aria-hidden="true"
                />
                <p className="text-sm leading-relaxed text-[#0A1F66]">
                  <strong className="font-semibold">Important disclosure:</strong> This is an
                  independent, commission-based consulting opportunity. It does not offer a
                  guaranteed fixed salary. Actual earnings depend on successful conversions and
                  applicable commission terms.
                </p>
              </div>
            </div>

            <div className="relative min-h-72 lg:min-h-full">
              <Image
                src="/images/consultants/city.png"
                alt="Young Indian professional on a metro platform overlooking a city skyline at golden hour"
                fill
                sizes="(min-width: 1024px) 38vw, 100vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: QUALIFICATION APPLICATION FORM */}
      <JoinApplicationSection />

      {/* SECTION 8: FAQ */}
      <section aria-labelledby="faq-heading" className="bg-white py-20 lg:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:px-8">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5BFF]">
              <span className="h-px w-6 bg-current" aria-hidden="true" />
              <span>FAQ</span>
            </p>
            <h2
              id="faq-heading"
              className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#0A1F66] sm:text-4xl lg:text-[2.75rem]"
            >
              Questions, answered.
            </h2>
            <p className="mt-4 text-pretty text-base leading-relaxed text-slate-600 sm:text-lg">
              Everything you need to know before you apply.
            </p>
          </div>

          <div className="flex w-full flex-col rounded-3xl border border-[#DCE5F5] bg-[#F5F9FF]/60 px-5 sm:px-7">
            {JOIN_CONSULTANT_FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              const triggerId = `${faqBaseId}-trigger-${idx}`;
              const panelId = `${faqBaseId}-panel-${idx}`;
              return (
                <div key={faq.question} className="border-b border-[#DCE5F5] last:border-b-0">
                  <h3>
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left text-base font-semibold text-[#0A1F66] transition hover:text-[#1E5BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BFF]/40"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#1E5BFF]" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {isOpen ? (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className="pb-5 pr-6 text-sm leading-relaxed text-slate-600"
                    >
                      {faq.answer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* MOBILE STICKY BOTTOM CTA */}
      <div
        aria-hidden={!showStickyCta}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-[#DCE5F5] bg-white/95 p-3 shadow-[0_-8px_24px_-12px_rgba(10,31,102,0.22)] backdrop-blur transition-transform duration-300 sm:hidden ${
          showStickyCta ? "translate-y-0" : "translate-y-full pointer-events-none"
        }`}
      >
        <Link
          href={APPLY_FORM_HREF}
          onClick={() => trackIvcEvent("apply_click", { placement: "sticky" })}
          className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#F4A900] px-7 text-base font-bold tracking-tight text-[#0A1F66] shadow-[0_8px_24px_-8px_rgba(244,169,0,0.75)] transition hover:bg-[#D99000]"
        >
          <span>Apply to become an i-VC</span>
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
