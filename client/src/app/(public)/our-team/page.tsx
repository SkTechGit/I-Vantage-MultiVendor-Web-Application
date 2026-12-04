import type { Metadata } from "next";
import TeamDirectory from "./TeamDirectory";

export const metadata: Metadata = {
  title: "Our Team",
  description:
    "Meet the people behind i-VANTAGE and learn about the team building our business experiences.",
  alternates: {
    canonical: "https://i-vantage.in/our-team",
  },
  openGraph: {
    title: "Our Team | i-VANTAGE Business Hub",
    description:
      "Meet the people behind i-VANTAGE and learn about the team building our business experiences.",
    url: "https://i-vantage.in/our-team",
    siteName: "i-VANTAGE Business Hub",
    type: "website",
  },
};

export default function OurTeamPage() {
  return <TeamDirectory />;
}
