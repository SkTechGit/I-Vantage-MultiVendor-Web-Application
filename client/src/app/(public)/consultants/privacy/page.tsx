import type { Metadata } from "next";
import Link from "next/link";
import Container from "@/components/common/Container";

export const metadata: Metadata = {
  title: "i-VC Privacy & DPDP Data Policy | i-VANTAGE",
  description:
    "Data protection, confidentiality, email verification, and Digital Personal Data Protection (DPDP Act 2023) policy for i-VANTAGE Consultants.",
  alternates: { canonical: "https://i-vantage.in/consultants/privacy" },
  robots: { index: true, follow: true },
};

export default function ConsultantPrivacyPage() {
  return (
    <div className="bg-[#F8FAFC] min-h-screen py-12">
      <Container>
        <div className="max-w-3xl mx-auto rounded-3xl border border-slate-200 bg-white p-8 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1E5BFF]">
              DPDP Act 2023 Compliance
            </p>
            <h1 className="text-3xl font-black text-[#0A1F66] mt-1">
              i-VC Privacy &amp; Data Protection Policy
            </h1>
            <p className="text-xs text-slate-500 mt-1">Effective Version: v2.0-2026</p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">1. Applicant &amp; Profile Data Collected</h2>
            <p>
              During consultant registration we collect your full name, email address (verified via
              single-use hashed verification link), mobile number (for manual administrative review),
              operating corridors, skills, application progress, attribution metadata, and consent
              timestamp. We use these details to review applications, operate the consultant console,
              route workspace enquiries, and measure the i-VC application journey. Personal mobile
              numbers and personal email addresses are never displayed publicly on consultant profiles
              or space listings.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">2. Official Assigned Contact Display</h2>
            <p>
              Only administrator-assigned i-VC official contact phone numbers and emails with
              explicit publication approval (`contactPublicApproved`) appear on public directory
              profiles and assigned workspace pages.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">3. Client Lead Privacy &amp; Retention</h2>
            <p>
              Client enquiry records accessible in your Consultant Console must be processed strictly
              for legitimate workspace assistance under the Digital Personal Data Protection Act, 2023
              (India). Unauthorized export, resale, or third-party sharing is prohibited.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">4. Application Consent &amp; Analytics</h2>
            <p>
              Application details and the consent record are used for consultant onboarding and
              account administration. The i-VC application pages may record page views, form starts,
              submissions, email verification, and registration completion through the analytics
              services configured for this program. Analytics event payloads do not include application
              names, email addresses, or phone numbers.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">5. Retention &amp; Deletion</h2>
            <p>
              Incomplete applications are automatically retained for the configured application
              retention period, which defaults to 90 days, then removed or anonymized. Verification
              links expire after 24 hours. Account, lead, audit, and tax records may be retained for
              the time needed to provide the service, resolve disputes, and meet legal obligations.
              Consultants may request correction or deletion by contacting info@i-vantage.in; requests
              are assessed against applicable retention requirements.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">6. Public Profile Takedown</h2>
            <p>
              Public profile contact details are limited to official contact information approved by
              i-VANTAGE. A consultant may request review or removal of a public profile by contacting
              info@i-vantage.in. Suspended profiles are removed from the public directory and sitemap
              while the suspension is active.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">7. Security Incidents</h2>
            <p>
              Access to application and lead records is restricted by role and recorded in audit logs.
              If a personal-data incident affects information covered by this policy, i-VANTAGE will
              investigate, contain, and notify affected people and authorities as required by
              applicable law. Privacy requests and incident questions may be sent to
              info@i-vantage.in.
            </p>
          </section>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-4 text-xs font-semibold">
            <Link href="/consultants/terms" className="text-[#1E5BFF] hover:underline">
              Read i-VC Terms &amp; Code of Conduct →
            </Link>
            <Link href="/consultants" className="text-slate-600 hover:underline">
              Meet the Consultant Network
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
