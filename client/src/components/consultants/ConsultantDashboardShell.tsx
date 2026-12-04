"use client";

import React, { useState, useEffect, useId } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import clsx from "clsx";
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
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Logo from "@/components/common/Logo";
import StatusBadge from "@/components/ui/StatusBadge";
import ConsultantNotificationBell from "@/components/consultants/ConsultantNotificationBell";
import { consultantsApi, ConsultantProfilePrivate } from "@/lib/consultants.api";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "@/context/RealtimeContext";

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

function ConsultantSidebarContent({
  profile,
  displayName,
  pathname,
  isCollapsed = false,
  onToggleCollapse,
  onNavigate,
  onSignOut,
}: {
  profile: ConsultantProfilePrivate | null;
  displayName: string;
  pathname: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onSignOut: () => void;
}) {
  const sidebarId = useId();
  const statusTone =
    profile?.status === "PUBLISHED"
      ? "success"
      : profile?.status === "PENDING_REVIEW"
        ? "warning"
        : "neutral";

  return (
    <aside className="relative flex h-full flex-col justify-between bg-gradient-to-b from-[#0A1F63] via-[#071647] to-[#040E30] border-r border-white/[0.08] text-white overflow-hidden">
      {/* Subtle Ambient Brand Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-56 w-56 rounded-full bg-[#2563EB]/20 blur-3xl"
      />

      <div className="relative flex flex-1 min-h-0 flex-col">
        {/* Brand Header */}
        <div
          className={clsx(
            "flex h-16 shrink-0 items-center border-b border-white/[0.08]",
            isCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <Link
            href="/consultants/dashboard/home"
            onClick={onNavigate}
            className="flex items-center gap-2.5 min-w-0 group"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white shadow-md shadow-blue-950/30 shrink-0 p-1 transition-transform group-hover:scale-105">
              <Logo href={null} width={45} height={36} className="h-6 w-auto object-contain" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-extrabold text-[15px] tracking-tight text-white block leading-none">
                  i-VANTAGE
                </span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-[#D99000] font-bold block mt-1 truncate">
                  i-VC Network
                </span>
              </div>
            )}
          </Link>

          {!onNavigate && onToggleCollapse && !isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg text-blue-200/70 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
            >
              <PanelLeftClose size={16} />
            </button>
          )}

          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Close menu"
              className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {!onNavigate && onToggleCollapse && isCollapsed && (
          <div className="hidden lg:flex justify-center pt-2.5">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-blue-200/75 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
            >
              <PanelLeftOpen size={16} />
            </button>
          </div>
        )}

        {/* Profile Summary Card */}
        {isCollapsed ? (
          <div className="mx-auto my-3">
            <div
              title={`${displayName} (${profile?.status || "ACTIVE"})`}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-xs font-bold text-white shadow-xs ring-1 ring-white/20"
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        ) : (
          <div className="mx-3.5 my-3.5 p-3 rounded-xl bg-white/[0.06] border border-white/[0.1] space-y-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-xs font-bold text-white ring-1 ring-white/20">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <p className="text-xs font-bold text-white truncate">{displayName}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge
                label={profile?.status || "ACTIVE"}
                tone={statusTone}
                size="sm"
                icon={<ShieldCheck className="h-3 w-3" />}
              />
              {profile?.slug && profile?.status === "PUBLISHED" && profile?.publicVisible && (
                <Link
                  href={`/consultants/${profile.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-200 hover:text-white transition"
                >
                  Public Profile <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Navigation */}
        <LayoutGroup id={`consultant-sidebar-${sidebarId}`}>
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-1.5 space-y-1 scrollbar-thin">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={isCollapsed ? item.title : undefined}
                  onClick={onNavigate}
                  className={clsx(
                    "group relative flex items-center rounded-xl text-xs transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50",
                    isCollapsed
                      ? "h-10 w-10 justify-center mx-auto"
                      : "gap-2.5 px-3 py-2.5",
                    active
                      ? "text-white font-semibold"
                      : "text-blue-100/75 hover:bg-white/[0.07] hover:text-white font-medium"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId={`consultantSidebarActive-${sidebarId}`}
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] shadow-[0_6px_16px_-4px_rgba(37,99,235,0.65)] ring-1 ring-white/20"
                    />
                  )}
                  <Icon
                    className={clsx(
                      "relative z-10 h-4 w-4 shrink-0 transition-colors",
                      active ? "text-white" : "text-blue-200/75 group-hover:text-white"
                    )}
                  />
                  {!isCollapsed && (
                    <>
                      <span className="relative z-10 truncate">{item.title}</span>
                      {active && (
                        <span className="relative z-10 ml-auto h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
                      )}
                    </>
                  )}
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>
      </div>

      {/* Bottom Sign Out */}
      <div className="relative shrink-0 p-3 border-t border-white/[0.08] bg-[#040E2E]/80 backdrop-blur-md pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onSignOut}
          title={isCollapsed ? "Sign Out" : undefined}
          className={clsx(
            "flex items-center justify-center gap-2 rounded-xl text-xs font-bold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 border border-white/[0.1] transition cursor-pointer",
            isCollapsed ? "h-9 w-9 mx-auto" : "w-full px-3.5 py-2.5"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}

export default function ConsultantDashboardShell({ children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logoutUser } = useAuth();
  const { isConnected } = useRealtime();
  const [profile, setProfile] = useState<ConsultantProfilePrivate | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    consultantsApi
      .getMyProfile()
      .then((p) => {
        if (p) setProfile(p);
      })
      .catch(() => {});
  }, []);

  // Body scroll lock, Escape dismiss & desktop breakpoint close for mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };

    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileOpen]);

  const handleSignOut = async () => {
    setMobileOpen(false);
    try {
      await logoutUser();
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      window.location.replace("/consultants/login");
    } else {
      router.replace("/consultants/login");
    }
  };

  const displayName =
    profile?.fullName || user?.fullName || user?.name || "Consultant";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans antialiased">
      {/* Desktop Fixed Sidebar */}
      <div
        className={clsx(
          "hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ease-in-out",
          isSidebarCollapsed ? "w-[72px]" : "w-[260px]"
        )}
      >
        <ConsultantSidebarContent
          profile={profile}
          displayName={displayName}
          pathname={pathname}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          onSignOut={handleSignOut}
        />
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[90] lg:hidden flex">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[min(85vw,300px)] h-dvh shadow-2xl"
            >
              <ConsultantSidebarContent
                profile={profile}
                displayName={displayName}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
                onSignOut={handleSignOut}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div
        className={clsx(
          "flex flex-col min-h-screen min-w-0 transition-[margin] duration-200 ease-in-out",
          isSidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[260px]"
        )}
      >
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-40 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition active:scale-95 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-[#0A1F66] truncate">
                i-VANTAGE Consultant Console
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">
                Independent Workspace Advisory &amp; Partner Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <StatusBadge
              label={isConnected ? "Live Sync" : "Syncing..."}
              tone={isConnected ? "success" : "warning"}
              pulse={isConnected}
              size="sm"
              className="hidden sm:inline-flex"
            />
            <ConsultantNotificationBell />
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
              {profile?.city || "India"}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
