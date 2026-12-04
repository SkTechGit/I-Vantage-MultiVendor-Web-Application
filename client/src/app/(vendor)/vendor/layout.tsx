"use client";

import React, { useState, useEffect, useId, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import clsx from "clsx";
import {
  Building,
  PlusCircle,
  ListFilter,
  Layers,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
} from "lucide-react";
import { marketplaceApi } from "@/lib/marketplace.api";
import Logo from "@/components/common/Logo";
import StatusBadge from "@/components/ui/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { useRealtime } from "@/context/RealtimeContext";
import {
  clearPortalClientArtifacts,
  hasPortalTabSession,
} from "@/lib/portal-config";

interface VendorProfile {
  name?: string;
  businessName?: string;
  email?: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
}

function VendorSidebarContent({
  vendor,
  navItems,
  pathname,
  isCollapsed = false,
  onToggleCollapse,
  onNavigate,
  onLogout,
}: {
  vendor: VendorProfile | null;
  navItems: NavItem[];
  pathname: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const sidebarId = useId();

  return (
    <aside className="relative flex h-full flex-col justify-between bg-gradient-to-b from-[#0A1F63] via-[#071647] to-[#040E30] border-r border-white/[0.08] text-white overflow-hidden">
      {/* Subtle Ambient Brand Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-56 w-56 rounded-full bg-[#2563EB]/20 blur-3xl"
      />

      {/* Top */}
      <div className="relative flex flex-1 min-h-0 flex-col">
        {/* Brand Header */}
        <div
          className={clsx(
            "flex h-16 shrink-0 items-center border-b border-white/[0.08]",
            isCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <Link
            href="/vendor"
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
                  Vendor Partner
                </span>
              </div>
            )}
          </Link>

          {/* Desktop rail collapse toggle */}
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

          {/* Close button — mobile slide-over */}
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Close sidebar"
              className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when desktop rail collapsed */}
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

        {/* Business Card Pill */}
        {vendor && (
          isCollapsed ? (
            <div className="mx-auto my-3">
              <div
                title={`${vendor.businessName || vendor.name || "Partner"} (${vendor.email || ""})`}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E5BFF]/25 border border-white/15 text-xs font-bold text-[#93C5FD]"
              >
                {(vendor.businessName || vendor.name || "V").charAt(0).toUpperCase()}
              </div>
            </div>
          ) : (
            <div className="mx-3.5 my-3.5 p-3 rounded-xl bg-white/[0.06] border border-white/[0.1] flex shrink-0 items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#1E5BFF]/25 text-[#93C5FD] border border-blue-400/20 flex items-center justify-center font-bold shrink-0">
                <Building className="w-4 h-4" />
              </div>
              <div className="overflow-hidden min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {vendor.businessName || vendor.name}
                </p>
                <p className="text-[11px] text-blue-200/65 truncate">{vendor.email}</p>
              </div>
            </div>
          )
        )}

        {/* Navigation Links */}
        <LayoutGroup id={`vendor-sidebar-${sidebarId}`}>
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1 scrollbar-thin">
            {navItems.map((item) => {
              const isActive =
                item.href === "/vendor"
                  ? pathname === "/vendor"
                  : item.href === "/vendor/listings/new"
                    ? pathname === "/vendor/listings/new"
                    : item.href === "/vendor/listings"
                      ? pathname === "/vendor/listings" ||
                        (pathname.startsWith("/vendor/listings/") &&
                          pathname !== "/vendor/listings/new")
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={isCollapsed ? item.label : undefined}
                  onClick={onNavigate}
                  className={clsx(
                    "group relative flex items-center rounded-xl text-xs transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50",
                    isCollapsed
                      ? "h-10 w-10 justify-center mx-auto"
                      : "gap-3 px-3 py-2.5",
                    isActive
                      ? "text-white font-semibold"
                      : "text-blue-100/75 hover:bg-white/[0.07] hover:text-white font-medium"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId={`vendorSidebarActive-${sidebarId}`}
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] shadow-[0_6px_16px_-4px_rgba(37,99,235,0.65)] ring-1 ring-white/20"
                    />
                  )}
                  <Icon
                    className={clsx(
                      "relative z-10 w-4 h-4 shrink-0 transition-colors",
                      isActive ? "text-white" : "text-blue-200/75 group-hover:text-white"
                    )}
                  />
                  {!isCollapsed && (
                    <>
                      <span className="relative z-10 truncate">{item.label}</span>
                      {isActive && (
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

      {/* Bottom Actions */}
      <div className="relative shrink-0 p-3 border-t border-white/[0.08] bg-[#040E2E]/80 backdrop-blur-md space-y-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          title={isCollapsed ? "View Public Site" : undefined}
          className={clsx(
            "flex items-center rounded-xl text-xs text-blue-100/75 hover:bg-white/[0.07] hover:text-white transition",
            isCollapsed ? "h-9 w-9 justify-center mx-auto" : "justify-between px-3 py-2.5"
          )}
        >
          <span className="flex items-center gap-2">
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            {!isCollapsed && <span>View Public Site</span>}
          </span>
          {!isCollapsed && (
            <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded font-semibold">
              Live
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={onLogout}
          title={isCollapsed ? "Sign Out" : undefined}
          className={clsx(
            "flex items-center rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition cursor-pointer",
            isCollapsed ? "h-9 w-9 justify-center mx-auto" : "w-full gap-2.5 px-3 py-2.5 text-left"
          )}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}

export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { logoutUser } = useAuth();
  const { isConnected } = useRealtime();
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasPortalTabSession("vendor")) return;
    marketplaceApi
      .me("vendor")
      .then((user) => {
        setVendor(user);
      })
      .catch(() => {
        router.replace("/vendor/login");
      });
  }, [router]);

  // Body scroll lock, Escape dismiss & desktop breakpoint close for mobile drawer
  useEffect(() => {
    if (!sidebarOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setSidebarOpen(false);
    };

    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [sidebarOpen]);

  // Close header profile menu on outside click or Escape
  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [profileMenuOpen]);

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    try {
      await logoutUser();
    } catch {}
    clearPortalClientArtifacts("vendor");
    if (typeof window !== "undefined") {
      window.location.replace("/vendor/login");
    } else {
      router.replace("/vendor/login");
    }
  };

  const navItems: NavItem[] = [
    { label: "Dashboard Overview", href: "/vendor", icon: LayoutDashboard },
    { label: "Add New Property", href: "/vendor/listings/new", icon: PlusCircle },
    { label: "My Listings", href: "/vendor/listings", icon: ListFilter },
    { label: "Custom Services", href: "/vendor/services", icon: Layers },
    { label: "Performance Analytics", href: "/vendor/analytics", icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans antialiased">
      {/* ── MOBILE BACKDROP ─────────────────────────────────────── */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ── MOBILE SLIDE-OVER SIDEBAR ─────────────────────────── */}
      <div
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen ? true : undefined}
        className={clsx(
          "fixed inset-y-0 left-0 z-50 w-[min(86vw,300px)] transform transition-transform duration-200 ease-out lg:hidden",
          sidebarOpen ? "translate-x-0 pointer-events-auto" : "-translate-x-full pointer-events-none"
        )}
      >
        <VendorSidebarContent
          vendor={vendor}
          navItems={navItems}
          pathname={pathname}
          onNavigate={() => setSidebarOpen(false)}
          onLogout={handleLogout}
        />
      </div>

      {/* ── DESKTOP FIXED SIDEBAR ─────────────────────────────── */}
      <div
        className={clsx(
          "hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ease-in-out",
          isSidebarCollapsed ? "w-[72px]" : "w-[260px]"
        )}
      >
        <VendorSidebarContent
          vendor={vendor}
          navItems={navItems}
          pathname={pathname}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          onLogout={handleLogout}
        />
      </div>

      {/* ── MAIN CONTENT (pushed right on desktop) ────────────── */}
      <div
        className={clsx(
          "flex flex-col min-h-screen transition-[margin] duration-200 ease-in-out",
          isSidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[260px]"
        )}
      >
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl transition active:scale-95 cursor-pointer"
              aria-label="Open sidebar menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#0A1F66] leading-tight truncate">
                Coworking Partner Center
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                Manage your workspaces, pricing, inventory &amp; listing status.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <StatusBadge
              label={isConnected ? "Live Sync" : "Syncing..."}
              tone={isConnected ? "success" : "warning"}
              pulse={isConnected}
              size="sm"
              className="hidden sm:inline-flex"
            />

            <Link
              href="/vendor/listings/new"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#1E5BFF] text-white hover:bg-blue-700 transition shadow-sm active:scale-[0.97]"
            >
              <PlusCircle className="w-4 h-4" /> Add Property
            </Link>

            <div className="h-7 w-px bg-slate-200 hidden sm:block" />

            {/* Interactive User Dropdown */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-slate-100/80 transition cursor-pointer"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#0A1F66] to-[#1E5BFF] flex items-center justify-center font-bold text-xs text-white shadow-xs">
                  {vendor?.name?.charAt(0)?.toUpperCase() || "V"}
                </div>
                <div className="hidden md:block text-left">
                  <span className="text-xs font-bold text-slate-800 block leading-tight">
                    {vendor?.name || "Partner"}
                  </span>
                  <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Verified Partner
                  </span>
                </div>
                <ChevronDown
                  className={clsx(
                    "hidden md:block w-3.5 h-3.5 text-slate-400 transition-transform duration-200",
                    profileMenuOpen && "rotate-180 text-[#1E5BFF]"
                  )}
                />
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, scale: 0.95, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 top-full mt-2 w-60 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 mb-1.5">
                      <p className="text-xs font-bold text-[#0A1F66] truncate">
                        {vendor?.businessName || vendor?.name || "Coworking Partner"}
                      </p>
                      {vendor?.email && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {vendor.email}
                        </p>
                      )}
                    </div>

                    <Link
                      href="/vendor/listings"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50/70 hover:text-[#1E5BFF] transition"
                    >
                      <ListFilter className="w-3.5 h-3.5" />
                      My Listings
                    </Link>
                    <Link
                      href="/vendor/listings/new"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50/70 hover:text-[#1E5BFF] transition"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Add New Property
                    </Link>
                    <Link
                      href="/"
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50/70 hover:text-[#1E5BFF] transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Public Site
                    </Link>

                    <div className="my-1.5 border-t border-slate-100" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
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
