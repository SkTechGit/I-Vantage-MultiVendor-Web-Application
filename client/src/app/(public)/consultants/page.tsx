import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import Container from "@/components/common/Container";
import { consultantsApi, ConsultantPublicItem } from "@/lib/consultants.api";
import {
  ShieldCheck,
  MapPin,
  Briefcase,
  ArrowRight,
  Building2,
  Handshake,
  Compass,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Meet the i-VANTAGE Consultant Network (i-VC) | Verified Workspace Advisors",
  description:
    "Connect with vetted i-VANTAGE Consultants (i-VC) helping enterprises find coworking spaces, managed offices, and commercial suites across India.",
  alternates: {
    canonical: "https://i-vantage.in/consultants",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "Meet the i-VANTAGE Consultant Network (i-VC)",
    description:
      "Verified independent commercial real estate advisors working across top coworking and managed office hubs.",
    url: "https://i-vantage.in/consultants",
    siteName: "i-VANTAGE Business Hub",
    type: "website",
  },
};

const WHAT_IVCS_DO = [
  {
    icon: Compass,
    title: "Requirement Discovery & Shortlisting",
    description:
      "Assess seat count, commute corridors, budget, and enterprise compliance to curate verified workspace options.",
  },
  {
    icon: Building2,
    title: "Guided Site Visits & Negotiations",
    description:
      "Coordinate property walkthroughs directly with coworking operators and structure transparent commercial terms.",
  },
  {
    icon: Handshake,
    title: "Seamless Move-In & Dedicated Support",
    description:
      "Stay supported from proposal comparison through agreement execution and onboarding at zero client brokerage.",
  },
];

const FAQS = [
  {
    q: "Who are i-VANTAGE Consultants (i-VC)?",
    a: "i-VCs are vetted independent commercial real estate specialists who partner with i-VANTAGE to advise businesses on coworking, managed offices, and virtual office hubs.",
  },
  {
    q: "Are there any consultation charges for workspace seekers?",
    a: "No. Workspace seekers receive end-to-end advisory, shortlisting, and site-visit coordination at zero brokerage cost.",
  },
  {
    q: "How can I join i-VANTAGE as an independent consultant?",
    a: "Complete our 3-step digital application and email verification link. Once reviewed by our onboarding team, you gain access to the Consultant Console.",
  },
];

export default async function ConsultantsDirectoryPage() {
  let consultants: ConsultantPublicItem[] = [];
  try {
    const res = await consultantsApi.listPublic({ limit: 48 });
    if (res?.data && Array.isArray(res.data)) {
      consultants = res.data;
    }
  } catch {
    consultants = [];
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": "https://i-vantage.in/consultants#webpage",
        url: "https://i-vantage.in/consultants",
        name: "Meet the i-VANTAGE Consultant Network (i-VC)",
        description:
          "Directory of approved independent workspace consultants affiliated with i-VANTAGE.",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://i-vantage.in" },
          {
            "@type": "ListItem",
            position: 2,
            name: "i-VANTAGE Consultants",
            item: "https://i-vantage.in/consultants",
          },
        ],
      },
    ],
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Hero Section (No Search Bar per Spec §3) */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/25 to-[#F8FAFC] border-b border-slate-200/70 pt-14 pb-14">
        <Container className="relative">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/80 px-3.5 py-1 text-xs font-bold text-[#1E5BFF]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>INDEPENDENT WORKSPACE ADVISORY NETWORK</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[#0A1F66] leading-[1.15]">
              Meet the i-VANTAGE Consultant Network
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Work directly with approved i-VC specialists who manage verified workspace properties,
              arrange curated tours, and simplify your office decision.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Verified Partner Advisors
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Local Micro-Market Expertise
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Dedicated Tour &amp; Deal Coordination
              </span>
            </div>
          </div>
        </Container>
      </section>

      {/* What i-VCs Do */}
      <Container className="mt-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {WHAT_IVCS_DO.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
              >
                <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#1E5BFF] flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-[#0A1F66] mb-1.5">{item.title}</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </Container>

      {/* Consultant Cards Grid */}
      <Container className="mt-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-black text-[#0A1F66]">Approved i-VC Advisors</h2>
            <p className="text-sm text-slate-500 mt-1">
              Select a consultant to review their micro-market expertise and request workspace assistance.
            </p>
          </div>
          <Link
            href="/consultants/login?mode=signup"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E5BFF] hover:underline"
          >
            Become an i-VC Consultant
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {consultants.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-bold text-slate-800">
              Our first cohort of i-VC advisors is being published shortly.
            </p>
            <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
              Looking for flexible coworking or managed office space today, or interested in joining the consultant network?
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/contact"
                className="px-4 py-2 rounded-xl bg-[#0A1F66] text-white text-sm font-semibold hover:bg-[#1E5BFF] transition"
              >
                Talk to Advisory Desk
              </Link>
              <Link
                href="/consultants/login?mode=signup"
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:border-[#1E5BFF] transition"
              >
                Apply as i-VC
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {consultants.map((c) => (
              <Link
                key={c._id}
                href={`/consultants/${c.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs hover:border-blue-300 hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-start gap-4">
                    <div className="h-14 w-14 rounded-2xl overflow-hidden bg-blue-50 border border-blue-100 shrink-0 flex items-center justify-center">
                      {c.photoUrl ? (
                        <Image
                          src={c.photoUrl}
                          alt={c.fullName}
                          width={56}
                          height={56}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-lg font-black text-[#0A1F66]">
                          {c.fullName.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="h-3 w-3" />
                        i-VC Advisor
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-1 group-hover:text-[#1E5BFF] transition truncate">
                        {c.fullName}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3.5 w-3.5 text-[#1E5BFF] shrink-0" />
                        <span className="truncate">
                          {c.city}
                          {c.operatingAreas?.length ? ` · ${c.operatingAreas.slice(0, 2).join(", ")}` : ""}
                        </span>
                      </p>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 mt-4 line-clamp-2 leading-relaxed">
                    {c.headline}
                  </p>

                  {c.skills?.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {c.skills.slice(0, 3).map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                    {c.yearsExperience}+ yrs exp
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#1E5BFF] group-hover:translate-x-0.5 transition-transform">
                    View Profile
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Container>

      {/* Become CTA */}
      <Container className="mt-14">
        <div className="rounded-3xl bg-gradient-to-r from-[#0A1F66] via-[#102E8A] to-[#1E5BFF] text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-lg">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-200">
              Partner With i-VANTAGE
            </p>
            <h2 className="text-2xl sm:text-3xl font-black">
              Become an Independent i-VANTAGE Consultant
            </h2>
            <p className="text-sm text-blue-100 leading-relaxed">
              Manage assigned commercial properties, curate workspace proposals, and collaborate
              directly via our dedicated i-VC Console. Commission-aligned structure with zero
              upfront fees.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/join-as-consultant"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/30 bg-white/10 text-white text-sm font-semibold hover:bg-white/20 transition"
            >
              Program Overview
            </Link>
            <Link
              href="/consultants/login?mode=signup"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-[#0A1F66] text-sm font-bold hover:bg-blue-50 transition"
            >
              Apply Now (3 Steps)
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/consultants/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/30 bg-white/10 text-white text-sm font-semibold hover:bg-white/20 transition"
            >
              Consultant Sign In
            </Link>
          </div>
        </div>
      </Container>

      {/* FAQs */}
      <Container className="mt-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-5">
            <HelpCircle className="h-5 w-5 text-[#1E5BFF]" />
            <h2 className="text-xl font-black text-[#0A1F66]">Frequently Asked Questions</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FAQS.map((item) => (
              <div key={item.q} className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900">{item.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </div>
  );
}
