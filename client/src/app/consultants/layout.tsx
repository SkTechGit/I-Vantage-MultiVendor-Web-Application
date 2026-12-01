import { notFound } from "next/navigation";
import IvcTrackingScripts from "@/components/consultants/IvcTrackingScripts";

export default function ConsultantConsoleRouteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (process.env.NEXT_PUBLIC_IVC_ENABLED === "false") notFound();
  return <>{children}<IvcTrackingScripts /></>;
}
