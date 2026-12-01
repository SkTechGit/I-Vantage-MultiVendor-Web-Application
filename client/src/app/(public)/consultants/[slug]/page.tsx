import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import Container from "@/components/common/Container";
import ConsultantProfileClient from "@/components/consultants/ConsultantProfileClient";
import { consultantsApi, ConsultantPublicItem } from "@/lib/consultants.api";
import {
  ShieldCheck,
  MapPin,
  Briefcase,
  Globe,
  Clock,
  ChevronRight,
  Award,
} from "lucide-react";

export const revalidate = 60;

interface Props {
  params: Promise<{ slug: string }>;
}

const RESERVED = new Set([
  "login",
  "register",
  "set-password",
  "dashboard",
  "terms",
  "privacy",
]);

async function loadConsultant(slug: string): Promise<ConsultantPublicItem | null> {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  if (!clean || RESERVED.has(clean)) return null;
  try {
    return await consultantsApi.getPublicBySlug(clean);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const consultant = await loadConsultant(slug);
  if (!consultant) {
    return { title: "Consultant Profile Not Found | i-VANTAGE" };
  }

  const title = `${consultant.fullName} — Workspace Consultant in ${consultant.city} | i-VANTAGE`;
  const description = (
    consultant.headline ||
    `Connect with ${consultant.fullName}, approved i-VC commercial workspace advisor in ${consultant.city}.`
  ).slice(0, 160);
  const canonical = `https://i-vantage.in/consultants/${consultant.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "profile",
      images: consultant.photoUrl ? [{ url: consultant.photoUrl, alt: consultant.fullName }] : [],
    },
  };
}

export default async function ConsultantProfilePage({ params }: Props) {
  const { slug } = await params;
  const consultant = await loadConsultant(slug);
  if (!consultant) {
    notFound();
  }

  const workLabel =
    consultant.workPreference === "full_time"
      ? "Full-Time Dedicated Advisory"
      : consultant.workPreference === "part_time"
      ? "Scheduled Consultation Hours"
      : "Flexible Availability";

  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: consultant.fullName,
    jobTitle: consultant.headline || "Workspace Advisory Consultant (i-VC)",
    url: `https://i-vantage.in/consultants/${consultant.slug}`,
    worksFor: {
      "@type": "Organization",
      name: "i-VANTAGE",
      url: "https://i-vantage.in",
    },
    ...(consultant.photoUrl ? { image: consultant.photoUrl } : {}),
    ...(consultant.contactPublicApproved && consultant.officialEmail
      ? { email: consultant.officialEmail }
      : {}),
    ...(consultant.contactPublicApproved && consultant.officialPhone
      ? { telephone: consultant.officialPhone }
      : {}),
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />

      {/* Profile Header */}
      <section className="bg-white border-b border-slate-200/80 pt-8 pb-10">
        <Container>
          <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-6">
            <Link href="/" className="hover:text-[#1E5BFF]">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link href="/consultants" className="hover:text-[#1E5BFF]">
              Consultants
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-slate-800 truncate">{consultant.fullName}</span>
          </nav>

          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <div className="h-24 w-24 rounded-3xl overflow-hidden bg-blue-50 border border-blue-100 shrink-0 flex items-center justify-center shadow-xs">
              {consultant.photoUrl ? (
                <Image
                  src={consultant.photoUrl}
                  alt={consultant.fullName}
                  width={96}
                  height={96}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-black text-[#0A1F66]">
                  {consultant.fullName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-xs font-bold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Approved i-VANTAGE Consultant (i-VC)
                </span>
                {consultant.primarySkill && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-3 py-0.5 text-xs font-semibold text-[#1E5BFF]">
                    <Award className="h-3.5 w-3.5" />
                    {consultant.primarySkill}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-[#0A1F66]">
                {consultant.fullName}
              </h1>
              <p className="text-sm sm:text-base text-slate-600">{consultant.headline}</p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-[#1E5BFF]" />
                  {consultant.city}
                  {consultant.state ? `, ${consultant.state}` : ""}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-4 w-4 text-[#1E5BFF]" />
                  {consultant.yearsExperience}+ Years Experience
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-4 w-4 text-[#1E5BFF]" />
                  {workLabel}
                </span>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Main Layout */}
      <Container className="mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Content Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Overview */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-lg font-black text-[#0A1F66] mb-3">Overview</h2>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {consultant.bio ||
                  `${consultant.fullName} advises startups and enterprises on coworking hubs, managed offices, and flexible workspace solutions across ${consultant.city}.`}
              </p>
            </section>

            {/* Expertise & Skills */}
            {consultant.skills?.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="text-lg font-black text-[#0A1F66] mb-3">Expertise</h2>
                <div className="flex flex-wrap gap-2">
                  {consultant.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs font-semibold text-[#0A1F66]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Operating Areas */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-lg font-black text-[#0A1F66] mb-3">Operating Areas</h2>
              <div className="flex flex-wrap gap-2">
                {consultant.operatingAreas?.map((area) => (
                  <span
                    key={area}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-700"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#1E5BFF]" />
                    {area}
                  </span>
                ))}
                {consultant.secondaryCities?.map((city) => (
                  <span
                    key={city}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600"
                  >
                    {city}
                  </span>
                ))}
              </div>
            </section>

            {/* Experience */}
            {consultant.experience?.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="text-lg font-black text-[#0A1F66] mb-4">Experience</h2>
                <div className="space-y-4">
                  {consultant.experience.map((exp, idx) => (
                    <div
                      key={exp._id || `${exp.title}-${idx}`}
                      className="border-l-2 border-blue-200 pl-4 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{exp.title}</h3>
                        <span className="text-xs font-medium text-slate-500">
                          {exp.startYear} – {exp.endYear || "Present"}
                        </span>
                      </div>
                      {exp.organization && (
                        <p className="text-xs font-semibold text-[#1E5BFF]">{exp.organization}</p>
                      )}
                      {exp.description && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {exp.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Languages & Availability */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#0A1F66] flex items-center gap-1.5 mb-2">
                  <Globe className="h-4 w-4 text-[#1E5BFF]" />
                  Languages Spoken
                </h3>
                <p className="text-xs sm:text-sm text-slate-700">
                  {consultant.languages?.length
                    ? consultant.languages.join(", ")
                    : "English, Hindi"}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0A1F66] flex items-center gap-1.5 mb-2">
                  <Clock className="h-4 w-4 text-[#1E5BFF]" />
                  Advisory Availability
                </h3>
                <p className="text-xs sm:text-sm text-slate-700">{workLabel}</p>
              </div>
            </section>
          </div>

          {/* Right Sidebar: Official Contact (if approved) + Request Assistance */}
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <ConsultantProfileClient consultant={consultant} />
          </div>
        </div>
      </Container>
    </div>
  );
}
