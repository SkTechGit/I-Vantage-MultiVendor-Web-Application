import type { Metadata } from "next";
import ConsultantDashboardShell from "@/components/consultants/ConsultantDashboardShell";

export const metadata: Metadata = {
  title: "i-VC Consultant Console | i-VANTAGE",
  robots: { index: false, follow: false },
};

export default function ConsultantDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ConsultantDashboardShell>{children}</ConsultantDashboardShell>;
}
