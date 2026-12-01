import type { Metadata } from "next";
import JoinConsultantLanding from "./JoinConsultantLanding";
import { JOIN_CONSULTANT_FAQS } from "./join-consultant-faqs";

export const metadata: Metadata = {
  title: "Become an i-VANTAGE Consultant (i-VC) | Consultant Network",
  description:
    "Start your journey with i-VANTAGE Business Hub in Delhi NCR. Manage an assigned coworking & workspace portfolio, gain real business development experience, and earn performance commissions.",
  alternates: {
    canonical: "https://i-vantage.in/join-as-consultant",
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
    title: "Become an i-VANTAGE Consultant (i-VC) | i-VANTAGE Business Hub",
    description:
      "Your career doesn't have to follow a straight line. Start in Delhi NCR, manage an assigned workspace portfolio, and build your city business.",
    url: "https://i-vantage.in/join-as-consultant",
    siteName: "i-VANTAGE Business Hub",
    type: "website",
  },
};

export default function JoinAsConsultantPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: JOIN_CONSULTANT_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <JoinConsultantLanding />
    </>
  );
}
