"use client";

import { ReactNode } from "react";
import { usePathname } from "next/navigation";
import DashboardLayout from "@/modules/admin/components/DashboardLayout";
import { PORTAL_DEFINITIONS } from "@/lib/portal-config";

export default function Layout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isAdminDashboard = pathname
    ? PORTAL_DEFINITIONS.admin.isDashboardPath(pathname)
    : false;

  if (!isAdminDashboard) {
    return <>{children}</>;
  }

  return (
    <DashboardLayout>
      {children}
    </DashboardLayout>
  );
}