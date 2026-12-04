"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import clsx from "clsx";
import { toast } from "sonner";
import {
  ChevronDown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { logout } from "@/modules/auth/auth.api";
import { soundEngine } from "@/lib/soundEngine";
import {
  ADMIN_DASHBOARD_ITEM,
  ADMIN_NAV_CATEGORIES,
  AdminNavCategory,
  findActiveAdminCategoryId,
  isAdminHrefActive,
} from "../navigation.config";

interface SidebarProps {
  onNavigate?: () => void;
  onOpenCommandPalette?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface CollapsedFlyoutState {
  category: AdminNavCategory;
  top: number;
}

export default function Sidebar({
  onNavigate,
  onOpenCommandPalette,
  isCollapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const sidebarId = useId();
  const { user, refreshUser, logoutUser } = useAuth();

  const activeCategoryId = findActiveAdminCategoryId(pathname);
  const [categoryOverride, setCategoryOverride] = useState<{
    pathname: string;
    categoryId: string | null;
  } | null>(null);
  const [flyout, setFlyout] = useState<CollapsedFlyoutState | null>(null);

  const openCategoryId =
    categoryOverride && categoryOverride.pathname === pathname
      ? categoryOverride.categoryId
      : activeCategoryId;

  const flyoutContainerRef = useRef<HTMLDivElement>(null);
  const closeFlyoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (closeFlyoutTimerRef.current) {
      clearTimeout(closeFlyoutTimerRef.current);
      closeFlyoutTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (closeFlyoutTimerRef.current) {
        clearTimeout(closeFlyoutTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!flyout) return;

    const handleOutside = (event: PointerEvent) => {
      if (
        flyoutContainerRef.current &&
        !flyoutContainerRef.current.contains(event.target as Node)
      ) {
        setFlyout(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFlyout(null);
      }
    };

    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [flyout]);

  const handleLogout = async () => {
    try {
      if (logoutUser) {
        await logoutUser();
      } else {
        await logout();
        await refreshUser();
      }
      toast.success("Logged out successfully.");
      onNavigate?.();
      router.refresh();
      if (typeof window !== "undefined") {
        window.location.replace("/admin/login");
      } else {
        router.replace("/admin/login");
      }
    } catch {
      toast.error("Logout failed.");
    }
  };

  const userDisplayName =
    user?.fullName ||
    user?.name ||
    (user?.email ? user.email.split("@")[0] : "Administrator");

  const userInitial = (userDisplayName || "A").trim().charAt(0).toUpperCase();

  const handleToggleCategory = (categoryId: string) => {
    soundEngine.playToggle();
    setCategoryOverride({
      pathname,
      categoryId: openCategoryId === categoryId ? null : categoryId,
    });
  };

  const openCollapsedFlyout = (
    category: AdminNavCategory,
    triggerEl: HTMLElement
  ) => {
    clearCloseTimer();
    const rect = triggerEl.getBoundingClientRect();
    const estimatedHeight = Math.min(360, 56 + category.items.length * 42);
    const maxTop = Math.max(16, window.innerHeight - estimatedHeight - 16);
    const clampedTop = Math.min(Math.max(12, rect.top - 4), maxTop);
    setFlyout({ category, top: clampedTop });
  };

  const scheduleCloseFlyout = () => {
    clearCloseTimer();
    closeFlyoutTimerRef.current = setTimeout(() => {
      setFlyout(null);
    }, 160);
  };

  const DashboardIcon = ADMIN_DASHBOARD_ITEM.icon;
  const isDashboardActive = isAdminHrefActive(
    pathname,
    ADMIN_DASHBOARD_ITEM.href
  );

  return (
    <aside
      ref={flyoutContainerRef}
      aria-label="Super Admin navigation"
      className={clsx(
        "relative flex h-full flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-gradient-to-b from-[#0A1F63] via-[#071647] to-[#040E30] text-white transition-[width] duration-200 ease-out select-none",
        isCollapsed ? "w-[72px]" : "w-full lg:w-[260px]"
      )}
    >
      {/* Subtle Ambient Top Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-10 h-44 w-44 rounded-full bg-blue-500/20 blur-3xl"
      />

      {/* Top: Brand Area */}
      <div className="relative shrink-0 border-b border-white/[0.08] bg-white/[0.02]">
        {isCollapsed ? (
          <div className="flex h-16 sm:h-[68px] items-center justify-center px-2">
            {onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="group relative flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5 shadow-[0_6px_18px_rgba(37,99,235,0.28)] ring-1 ring-white/25 transition hover:ring-2 hover:ring-blue-300 cursor-pointer"
              >
                <Image
                  src="/images/ivantage.png"
                  alt="i-VANTAGE"
                  width={28}
                  height={28}
                  className="h-6 w-auto object-contain transition-opacity duration-150 group-hover:opacity-0"
                />
                <PanelLeftOpen
                  size={19}
                  className="absolute text-[#0B1F5E] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                />
              </button>
            ) : (
              <Link
                href={ADMIN_DASHBOARD_ITEM.href}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm"
                title="i-VANTAGE Enterprise"
              >
                <Image
                  src="/images/ivantage.png"
                  alt="i-VANTAGE"
                  width={28}
                  height={28}
                  className="h-6 w-auto object-contain"
                />
              </Link>
            )}
          </div>
        ) : (
          <div className="flex h-16 sm:h-[68px] items-center justify-between px-4">
            <Link
              href={ADMIN_DASHBOARD_ITEM.href}
              onClick={onNavigate}
              className="flex items-center gap-3 min-w-0"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-[0_6px_18px_rgba(37,99,235,0.28)] ring-1 ring-white/25">
                <Image
                  src="/images/ivantage.png"
                  alt="i-VANTAGE"
                  width={32}
                  height={32}
                  className="h-6 w-auto object-contain"
                />
              </div>
              <div className="min-w-0">
                <span className="block text-[15px] font-extrabold tracking-tight text-white leading-none">
                  i-VANTAGE
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-blue-200/75 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Enterprise Admin
                </span>
              </div>
            </Link>

            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.05] text-blue-200/80 transition hover:border-white/20 hover:bg-white/[0.12] hover:text-white cursor-pointer"
              >
                <PanelLeftClose size={16} />
              </button>
            )}

            {onNavigate && (
              <button
                type="button"
                onClick={onNavigate}
                aria-label="Close sidebar menu"
                title="Close menu"
                className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white transition hover:bg-white/20 active:scale-95 cursor-pointer"
              >
                <X size={17} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile Quick Search Trigger (Hidden on Desktop where Header has Command Bar) */}
      {!isCollapsed && onOpenCommandPalette && (
        <div className="relative px-3 pt-3 lg:hidden">
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              onOpenCommandPalette();
            }}
            className="flex h-9 w-full items-center gap-2.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 text-xs text-blue-200/80 transition hover:bg-white/[0.09] hover:text-white active:scale-[0.99]"
          >
            <Search size={14} className="shrink-0 text-blue-300/75" />
            <span className="truncate">Quick search any page...</span>
          </button>
        </div>
      )}

      {/* Center: Compact Dashboard + Collapsible Category Dropdowns */}
      <LayoutGroup id={`admin-sidebar-nav-${sidebarId}`}>
      <nav className="relative flex-1 overflow-y-auto px-3 py-3.5 space-y-1.5 scrollbar-thin scrollbar-thumb-white/15">
        {/* Pinned Dashboard Route */}
        <Link
          href={ADMIN_DASHBOARD_ITEM.href}
          onClick={() => {
            setFlyout(null);
            onNavigate?.();
          }}
          title={isCollapsed ? ADMIN_DASHBOARD_ITEM.title : undefined}
          className={clsx(
            "group relative flex items-center rounded-xl transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50",
            isCollapsed
              ? "h-10 w-10 justify-center mx-auto"
              : "h-11 lg:h-10 gap-3 px-2.5",
            isDashboardActive
              ? "text-white font-semibold"
              : "text-blue-100/85 hover:bg-white/[0.07] hover:text-white"
          )}
        >
          {isDashboardActive && (
            <motion.span
              layoutId={`adminSidebarActiveBg-${sidebarId}`}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#3B82F6] shadow-[0_8px_20px_-6px_rgba(37,99,235,0.7)] ring-1 ring-white/20"
            />
          )}

          <span
            className={clsx(
              "relative z-10 flex items-center justify-center rounded-lg transition-colors",
              isCollapsed ? "h-8 w-8" : "h-7 w-7 shrink-0",
              isDashboardActive
                ? "bg-white/15 text-white"
                : "bg-white/[0.06] text-blue-200/80 group-hover:bg-white/[0.12] group-hover:text-white"
            )}
          >
            <DashboardIcon size={16} />
          </span>

          {!isCollapsed && (
            <>
              <span className="relative z-10 truncate text-[13px] font-semibold">
                {ADMIN_DASHBOARD_ITEM.title}
              </span>
              {isDashboardActive && (
                <span className="relative z-10 ml-auto h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
              )}
            </>
          )}
        </Link>

        {/* Subtle Divider Label */}
        {!isCollapsed ? (
          <div className="px-2.5 pt-2.5 pb-1">
            <span className="text-[10px] font-bold tracking-[0.14em] text-blue-300/45 uppercase">
              Workspace Modules
            </span>
          </div>
        ) : (
          <div className="my-2.5 mx-2 border-t border-white/[0.08]" />
        )}

        {/* Category Dropdown Groups */}
        <div className="space-y-1">
          {ADMIN_NAV_CATEGORIES.map((category) => {
            const CategoryIcon = category.icon;
            const hasActiveChild = category.items.some((item) =>
              isAdminHrefActive(pathname, item.href)
            );
            const isOpen = openCategoryId === category.id;
            const isFlyoutOpen = flyout?.category.id === category.id;

            if (isCollapsed) {
              return (
                <div
                  key={category.id}
                  onMouseEnter={(e) =>
                    openCollapsedFlyout(category, e.currentTarget)
                  }
                  onMouseLeave={scheduleCloseFlyout}
                  className="flex justify-center"
                >
                  <button
                    type="button"
                    aria-label={category.label}
                    aria-expanded={isFlyoutOpen}
                    onClick={(e) => {
                      if (isFlyoutOpen) {
                        setFlyout(null);
                      } else {
                        openCollapsedFlyout(category, e.currentTarget);
                      }
                    }}
                    className={clsx(
                      "group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 cursor-pointer",
                      hasActiveChild
                        ? "bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.65)] ring-1 ring-white/25"
                        : isFlyoutOpen
                          ? "bg-white/[0.14] text-white ring-1 ring-white/15"
                          : "text-blue-200/80 hover:bg-white/[0.08] hover:text-white"
                    )}
                  >
                    <CategoryIcon size={18} />
                    {hasActiveChild && (
                      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#071647] bg-emerald-400" />
                    )}
                  </button>
                </div>
              );
            }

            return (
              <div key={category.id} className="rounded-xl">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`admin-nav-panel-${category.id}`}
                  onClick={() => handleToggleCategory(category.id)}
                  className={clsx(
                    "group flex h-11 lg:h-10 w-full items-center gap-3 rounded-xl px-2.5 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/40 cursor-pointer",
                    hasActiveChild && !isOpen
                      ? "bg-white/[0.09] text-white ring-1 ring-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : isOpen
                        ? "bg-white/[0.06] text-white"
                        : "text-blue-100/80 hover:bg-white/[0.05] hover:text-white"
                  )}
                >
                  <span
                    className={clsx(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-150",
                      hasActiveChild
                        ? "bg-blue-500/25 text-blue-300 ring-1 ring-blue-400/35"
                        : isOpen
                          ? "bg-white/[0.11] text-white"
                          : "bg-white/[0.05] text-blue-200/75 group-hover:bg-white/[0.1] group-hover:text-white"
                    )}
                  >
                    <CategoryIcon size={15} />
                  </span>

                  <span className="flex-1 truncate text-[13px] font-semibold tracking-[-0.01em]">
                    {category.label}
                  </span>

                  <span className="flex items-center gap-2 shrink-0">
                    {hasActiveChild && !isOpen && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_#60A5FA]"
                      />
                    )}
                    <ChevronDown
                      size={15}
                      className={clsx(
                        "text-blue-300/65 transition-transform duration-200",
                        isOpen && "rotate-180 text-white"
                      )}
                    />
                  </span>
                </button>

                {/* Animated Dropdown Children */}
                <div
                  id={`admin-nav-panel-${category.id}`}
                  aria-hidden={!isOpen}
                  className={clsx(
                    "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="ml-[21px] mt-1 mb-1.5 space-y-0.5 border-l border-white/[0.12] pl-2.5">
                      {category.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isActive = isAdminHrefActive(pathname, item.href);

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            tabIndex={isOpen ? 0 : -1}
                            onClick={onNavigate}
                            className={clsx(
                              "group/item relative flex h-10 lg:h-[36px] items-center gap-2.5 rounded-lg px-2.5 text-xs transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50",
                              isActive
                                ? "text-white font-semibold"
                                : "text-blue-100/75 font-medium hover:bg-white/[0.07] hover:text-white"
                            )}
                          >
                            {isActive && (
                              <motion.span
                                layoutId={`adminSidebarActiveBg-${sidebarId}`}
                                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                                className="pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#3B82F6]/90 shadow-[0_6px_16px_-4px_rgba(37,99,235,0.65)] ring-1 ring-white/20"
                              />
                            )}
                            <ItemIcon
                              size={14}
                              className={clsx(
                                "relative z-10 shrink-0 transition-colors",
                                isActive
                                  ? "text-white"
                                  : "text-blue-300/70 group-hover/item:text-white"
                              )}
                            />
                            <span className="relative z-10 truncate">{item.title}</span>
                            {isActive && (
                              <span className="relative z-10 ml-auto h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)]" />
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </nav>
      </LayoutGroup>

      {/* Bottom: Frosted Account Summary & Sign Out */}
      <div className="relative shrink-0 border-t border-white/[0.08] bg-[#040E2E]/80 backdrop-blur-md p-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2">
        {isCollapsed ? (
          <div
            className="flex h-9 w-9 mx-auto items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-xs font-bold text-white shadow-sm ring-1 ring-white/20 cursor-default"
            title={`${userDisplayName} (${user?.email || ""})`}
            suppressHydrationWarning
          >
            {userInitial}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.05] p-2">
            <div className="relative shrink-0">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-xs font-bold text-white ring-1 ring-white/20"
                suppressHydrationWarning
              >
                {userInitial}
              </div>
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#061440] bg-emerald-400"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-xs font-semibold text-white"
                suppressHydrationWarning
              >
                {userDisplayName}
              </p>
              <p
                className="truncate text-[10px] text-blue-200/65"
                suppressHydrationWarning
              >
                {user?.email || ""}
              </p>
            </div>
          </div>
        )}

        {isCollapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="hidden lg:flex h-9 w-9 mx-auto items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-blue-200 transition hover:bg-white/[0.1] hover:text-white cursor-pointer"
          >
            <PanelLeftOpen size={17} />
          </button>
        )}

        <button
          type="button"
          onClick={handleLogout}
          title={isCollapsed ? "Sign out" : undefined}
          className={clsx(
            "group flex items-center rounded-xl text-xs font-medium text-blue-100/80 transition-all duration-150 hover:bg-rose-500/15 hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/40 cursor-pointer",
            isCollapsed
              ? "h-9 w-9 justify-center mx-auto"
              : "h-9 w-full justify-center gap-2 border border-white/[0.08] bg-white/[0.04] px-3 hover:border-rose-400/30"
          )}
        >
          <LogOut
            size={15}
            className="shrink-0 text-blue-300/75 group-hover:text-rose-300 transition-colors"
          />
          {!isCollapsed && <span>Sign out</span>}
        </button>
      </div>

      {/* Collapsed Rail Glass Flyout Popover */}
      <AnimatePresence>
        {isCollapsed && flyout && (
          <motion.div
            key={flyout.category.id}
            role="menu"
            aria-label={flyout.category.label}
            style={{ top: `${flyout.top}px` }}
            initial={{ opacity: 0, scale: 0.94, x: -6 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.94, x: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleCloseFlyout}
            className="fixed left-[78px] z-50 w-56 origin-left rounded-2xl border border-white/15 bg-[#091847]/95 p-2 text-white shadow-[0_24px_48px_-12px_rgba(2,6,23,0.75)] backdrop-blur-xl before:absolute before:-left-3 before:inset-y-0 before:w-3"
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-white/[0.08] px-2.5 pb-1.5 pt-0.5">
              <span className="text-[11px] font-bold tracking-wider text-blue-200/80 uppercase">
                {flyout.category.label}
              </span>
            </div>
            <div className="space-y-0.5">
              {flyout.category.items.map((item) => {
                const ItemIcon = item.icon;
                const isActive = isAdminHrefActive(pathname, item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    onClick={() => {
                      setFlyout(null);
                      onNavigate?.();
                    }}
                    className={clsx(
                      "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs transition-all duration-150",
                      isActive
                        ? "bg-gradient-to-r from-[#2563EB] to-[#3B82F6] text-white font-semibold shadow-sm"
                        : "text-blue-100/80 font-medium hover:bg-white/[0.09] hover:text-white"
                    )}
                  >
                    <ItemIcon
                      size={15}
                      className={clsx(
                        "shrink-0",
                        isActive ? "text-white" : "text-blue-300/75"
                      )}
                    />
                    <span className="truncate">{item.title}</span>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
