import { notFound } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import VikiClientWrapper from "@/components/viki/VikiClientWrapper";
import IvcTrackingScripts from "@/components/consultants/IvcTrackingScripts";

export default function JoinConsultantRouteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (process.env.NEXT_PUBLIC_IVC_ENABLED === "false") notFound();
  return (
    <>
      <Navbar />
      <main>{children}</main>
      <VikiClientWrapper />
      <Footer />
      <IvcTrackingScripts />
    </>
  );
}
