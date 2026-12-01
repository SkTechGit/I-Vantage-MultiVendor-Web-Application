"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  UserCheck,
  BookOpen,
  ExternalLink,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Building2,
  Landmark,
  Users,
  Calendar,
  Handshake,
} from "lucide-react";
import Logo from "@/components/common/Logo";
import ConsultantNotificationBell from "@/components/consultants/ConsultantNotificationBell";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import { useAuth } from "@/context/AuthContext";

interface Props {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { title: "Overview", href: "/consultants/dashboard/home", icon: LayoutDashboard },
  { title: "My Leads", href: "/consultants/dashboard/leads", icon: Users },
  { title: "Site Visits", href: "/consultants/dashboard/visits", icon: Calendar },
  { title: "My Properties", href: "/consultants/dashboard/properties", icon: Landmark },
  { title: "My Listings", href: "/consultants/dashboard/listings", icon: Building2 },
  { title: "My Profile", href: "/consultants/dashboard/profile", icon: UserCheck },
  { title: "Partner Pipeline", href: "/consultants/dashboard/partners", icon: Handshake },
  { title: "Resources & Playbook", href: "/consultants/dashboard/resources", icon: BookOpen },
];

export default function ConsultantDashboardShell({ children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logoutUser } = useAuth();
  const [profile, setProfile] = useState<ConsultantProfilePrivate | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    consultantsApi
      .getMyProfile()
      .then((p) => {
        if (p) setProfile(p);
      })
      .catch(() => {});
  }, []);

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } catch {
      // ignore
    }
    router.push("/consultants/login");
  };

  const statusBadgeClass =
    profile?.status === "PUBLISHED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : profile?.status === "PENDING_REVIEW"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : "bg-slate-100 text-slate-700 border-slate-200";

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 bg-white">
        <div className="h-16 px-5 border-b border-slate-100 flex items-center justify-between">
          <Link href="/consultants/dashboard/home" className="flex items-center gap-2">
            <Logo href="/consultants/dashboard/home" width={72} height={46} />
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-[#1E5BFF] border border-blue-200">
              i-VC
            </span>
          </Link>
        </div>

        {/* Profile Summary Card */}
        <div className="p-4 border-b border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[#0A1F66] truncate">
              {profile?.fullName || user?.fullName || user?.name || "Consultant"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${statusBadgeClass}`}
            >
              <ShieldCheck className="h-3 w-3" />
              {profile?.status || "ACTIVE"}
            </span>
            {profile?.slug && profile?.status === "PUBLISHED" && profile?.publicVisible && (
              <Link
                href={`/consultants/${profile.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5BFF] hover:underline"
              >
                Public Profile <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? "bg-[#0A1F66] text-white shadow-xs"
                    : "text-slate-600 hover:bg-blue-50/60 hover:text-[#1E5BFF]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full flex flex-col justify-between p-4 shadow-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="font-black text-[#0A1F66]">i-VC Console</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                        active ? "bg-[#0A1F66] text-white" : "text-slate-700"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-black text-[#0A1F66]">
                i-VANTAGE Consultant Console
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500">
                Independent Workspace Advisory &amp; Partner Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ConsultantNotificationBell />
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
              {profile?.city || "India"}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
