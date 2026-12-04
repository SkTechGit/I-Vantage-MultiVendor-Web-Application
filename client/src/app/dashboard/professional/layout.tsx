"use client";

import React, { useState, useEffect, useId } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  LayoutDashboard,
  UserCheck,
  Briefcase,
  Mail,
  BookOpen,
  ExternalLink,
  LogOut,
  ShieldCheck,
  AlertCircle,
  Menu,
  X,
} from "lucide-react";
import Logo from "@/components/common/Logo";
import StatusBadge from "@/components/ui/StatusBadge";
import { professionalsApi, ProfessionalProfileItem } from "@/lib/professionals.api";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "@/context/RealtimeContext";

const DynamicHeaderUserPill = dynamic(
  () =>
    import("@/components/dashboard/ProfessionalHeaderUser").then(
      (mod) => mod.ProfessionalHeaderUserPill
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full skeleton-shimmer ring-2 ring-blue-100 shrink-0" />
        <div className="hidden md:block w-20 h-4 rounded skeleton-shimmer" />
      </div>
    ),
  }
);

const DynamicSidebarUserCard = dynamic(
  () =>
    import("@/components/dashboard/ProfessionalHeaderUser").then(
      (mod) => mod.ProfessionalSidebarUserCard
    ),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full skeleton-shimmer shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="w-24 h-3.5 rounded skeleton-shimmer" />
            <div className="w-16 h-3 rounded skeleton-shimmer" />
          </div>
        </div>
      </div>
    ),
  }
);

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  exact?: boolean;
}

function ProfessionalSidebarContent({
  profile,
  user,
  navItems,
  pathname,
  completeness,
  isLoading,
  onNavigate,
}: {
  profile: ProfessionalProfileItem | null;
  user: ReturnType<typeof useAuth>["user"];
  navItems: NavItem[];
  pathname: string;
  completeness: number;
  isLoading: boolean;
  onNavigate?: () => void;
}) {
  const navGroupId = useId();

  return (
    <div className="space-y-4">
      {/* Professional Quick Avatar Card */}
      <DynamicSidebarUserCard profile={profile} user={user} />

      {/* Profile Status Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        {isLoading && !profile ? (
          <div className="space-y-2.5">
            <div className="flex justify-between">
              <div className="h-3 w-20 rounded skeleton-shimmer" />
              <div className="h-4 w-16 rounded-full skeleton-shimmer" />
            </div>
            <div className="h-2 w-full rounded-full skeleton-shimmer" />
            <div className="h-8 w-full rounded-xl skeleton-shimmer" />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Profile Status
              </span>
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  profile?.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {profile?.status || "ACTIVE"}
              </span>
            </div>

            {/* Completeness bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Completeness</span>
                <span className="font-black text-[#1E5BFF]">{completeness}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[#1E5BFF] h-full rounded-full transition-all duration-500"
                  style={{ width: `${completeness}%` }}
                />
              </div>
            </div>

            {profile?.verificationStatus === "VERIFIED" ? (
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50/70 p-2 rounded-xl border border-emerald-100">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>Credentials Verified</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50/70 p-2 rounded-xl border border-amber-100">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Verification in progress</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Navigation Links */}
      <LayoutGroup id={`pro-sidebar-${navGroupId}`}>
        <nav className="bg-white rounded-2xl border border-slate-200/80 p-2 shadow-2xs space-y-1">
          {navItems.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  isActive
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={`proSidebarActive-${navGroupId}`}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-[#0A1F66] shadow-2xs"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">{item.title}</span>
              </Link>
            );
          })}
        </nav>
      </LayoutGroup>
    </div>
  );
}

interface Props {
  children: React.ReactNode;
}

export default function ProfessionalDashboardLayout({ children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logoutUser } = useAuth();
  const { isConnected } = useRealtime();
  const [profile, setProfile] = useState<ProfessionalProfileItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const res = await professionalsApi.getMyProfile().catch(() => null);
        const p = res?.profile || res?.data || res;
        if (p && (p._id || p.fullName)) {
          setProfile(p);
        }
      } catch {
        // Fallback handled gracefully
      } finally {
        setIsLoading(false);
      }
    };
    loadProfile();

    const handleProfileUpdate = (e: CustomEvent<ProfessionalProfileItem>) => {
      if (e.detail) {
        setProfile(e.detail);
      } else {
        loadProfile();
      }
    };

    window.addEventListener("professional-profile-updated", handleProfileUpdate as EventListener);
    return () =>
      window.removeEventListener(
        "professional-profile-updated",
        handleProfileUpdate as EventListener
      );
  }, []);

  // Body scroll lock, Escape dismiss & desktop breakpoint close for mobile slide-over drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 768) setMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileMenuOpen]);

  const navItems: NavItem[] = [
    {
      title: "Overview",
      href: "/dashboard/professional",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: "Profile Editor",
      href: "/dashboard/professional/profile",
      icon: UserCheck,
    },
    {
      title: "Articles & Blogs",
      href: "/dashboard/professional/blogs",
      icon: BookOpen,
    },
    {
      title: "Services & Fees",
      href: "/dashboard/professional/services",
      icon: Briefcase,
    },
    {
      title: "Client Enquiries",
      href: "/dashboard/professional/enquiries",
      icon: Mail,
    },
  ];

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    try {
      await logoutUser();
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem("iv_pro_user");
    } catch {}
    if (typeof window !== "undefined") {
      window.location.href = "/professional/login";
    } else {
      router.push("/professional/login");
    }
  };

  const completeness = profile?.completeness !== undefined ? profile.completeness : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition active:scale-95 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Logo width={130} height={40} className="h-8 w-auto" />
            <span className="hidden sm:inline-block text-[11px] font-black uppercase tracking-wider text-[#1E5BFF] bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-full">
              Professional Portal
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4">
            <StatusBadge
              label={isConnected ? "Live Sync" : "Syncing..."}
              tone={isConnected ? "success" : "warning"}
              pulse={isConnected}
              size="sm"
              className="hidden lg:inline-flex"
            />

            {profile?.slug && (
              <Link
                href={`/professionals/${profile.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#1E5BFF] bg-slate-100 hover:bg-blue-50 px-3 py-1.5 rounded-xl border border-slate-200 transition-colors"
              >
                <span>View Live Profile</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}

            {/* User Pill */}
            <DynamicHeaderUserPill profile={profile} user={user} />

            <button
              type="button"
              onClick={handleLogout}
              className="text-slate-400 hover:text-rose-600 transition-colors p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Off-Canvas Mobile Drawer (replaces inline grid push) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[90] md:hidden flex">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[min(85vw,320px)] h-dvh bg-slate-50 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 h-16 px-4 bg-white border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-black text-[#0A1F66]">Professional Portal</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition active:scale-95 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 scrollbar-thin">
                <ProfessionalSidebarContent
                  profile={profile}
                  user={user}
                  navItems={navItems}
                  pathname={pathname}
                  completeness={completeness}
                  isLoading={isLoading}
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              </div>

              <div className="shrink-0 p-4 border-t border-slate-200 bg-white space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {profile?.slug && (
                  <Link
                    href={`/professionals/${profile.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0A1F66] bg-blue-50 hover:bg-blue-100 px-3 py-2.5 rounded-xl border border-blue-200 transition-colors"
                  >
                    <span>View Live Profile</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Desktop Sidebar (Span 3) */}
          <aside className="hidden md:block md:col-span-3">
            <ProfessionalSidebarContent
              profile={profile}
              user={user}
              navItems={navItems}
              pathname={pathname}
              completeness={completeness}
              isLoading={isLoading}
            />
          </aside>

          {/* Main Content Pane (Span 9) */}
          <main className="md:col-span-9 min-w-0">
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
    </div>
  );
}
