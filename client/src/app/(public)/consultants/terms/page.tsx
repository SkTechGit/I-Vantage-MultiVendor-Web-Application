import type { Metadata } from "next";
import Link from "next/link";
import Container from "@/components/common/Container";

export const metadata: Metadata = {
  title: "i-VC Consultant Terms & Code of Conduct | i-VANTAGE",
  description:
    "Official engagement terms, commercial compliance, confidentiality, and code of conduct for i-VANTAGE Consultants (i-VC).",
  alternates: { canonical: "https://i-vantage.in/consultants/terms" },
  robots: { index: true, follow: true },
};

export default function ConsultantTermsPage() {
  return (
    <div className="bg-[#F8FAFC] min-h-screen py-12">
      <Container>
        <div className="max-w-3xl mx-auto rounded-3xl border border-slate-200 bg-white p-8 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1E5BFF]">
              i-VANTAGE Consultants (i-VC)
            </p>
            <h1 className="text-3xl font-black text-[#0A1F66] mt-1">
              Consultant Terms &amp; Code of Conduct
            </h1>
            <p className="text-xs text-slate-500 mt-1">Effective Version: v2.0-2026</p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">1. Independent Advisor Status</h2>
            <p>
              Approved i-VANTAGE Consultants (&ldquo;i-VCs&rdquo;) operate strictly as independent
              commercial advisors and are not employees, agents with binding authority, or legal
              representatives of Asset Sense Pvt Ltd / i-VANTAGE Business Hub.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">2. Official Contact &amp; Lead Ethics</h2>
            <p>
              Workspace enquiries routed to an i-VC via assigned properties or listings must be
              handled exclusively through approved official communication channels. Consultants must
              maintain accurate site-visit and follow-up records and refrain from unsolicited spam,
              unauthorized fee demands on workspace seekers, or misleading availability claims.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">3. Commercials, GST &amp; TDS Compliance</h2>
            <p>
              Approved commissions or facilitation payouts are governed strictly by verified booking
              attribution records and applicable Indian tax laws (GST &amp; TDS deductions). No minimum
              monthly income or fixed enquiry volume is guaranteed.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-[#0A1F66]">4. Suspension &amp; Revocation</h2>
            <p>
              i-VANTAGE reserves the right to immediately suspend portal access, revoke official
              contact visibility, and reassign open properties or leads upon policy breach or
              client escalation.
            </p>
          </section>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-4 text-xs font-semibold">
            <Link href="/consultants/privacy" className="text-[#1E5BFF] hover:underline">
              Read i-VC Privacy &amp; DPDP Policy →
            </Link>
            <Link href="/consultants/login?mode=signup" className="text-slate-600 hover:underline">
              Back to Consultant Application
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
