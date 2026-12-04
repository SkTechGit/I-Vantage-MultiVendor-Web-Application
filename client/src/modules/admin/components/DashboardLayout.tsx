"use client";

import { ReactNode, useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import Header from "./Header";
import Sidebar from "./Sidebar";
import CommandPalette from "./CommandPalette";

interface Props {
  children: ReactNode;
}

export default function DashboardLayout({ children }: Props) {
  const pathname = usePathname();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lock background scroll & support Escape to dismiss mobile sidebar drawer
  useEffect(() => {
    if (!mobileDrawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileDrawerOpen]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans antialiased">
      {/* =========================================================
          COMMAND PALETTE MODAL (Ctrl+K)
          ========================================================= */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
      />

      {/* =========================================================
          MOBILE DRAWER OVERLAY
          ========================================================= */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* =========================================================
          MOBILE SLIDE-OVER SIDEBAR
          ========================================================= */}
      <div
        aria-hidden={!mobileDrawerOpen}
        inert={!mobileDrawerOpen ? true : undefined}
        className={clsx(
          "fixed inset-y-0 left-0 z-50 w-[min(86vw,300px)] transform transition-transform duration-200 ease-out lg:hidden",
          mobileDrawerOpen ? "translate-x-0 pointer-events-auto" : "-translate-x-full pointer-events-none"
        )}
      >
        <Sidebar
          onNavigate={() => setMobileDrawerOpen(false)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          isCollapsed={false}
        />
      </div>

      {/* =========================================================
          DESKTOP FIXED SIDEBAR
          ========================================================= */}
      <div
        className={clsx(
          "hidden lg:block fixed inset-y-0 left-0 z-40 transition-[width] duration-200 ease-in-out",
          isSidebarCollapsed ? "w-[72px]" : "w-[260px]"
        )}
      >
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />
      </div>

      {/* =========================================================
          MAIN APPLICATION WORKSPACE
          ========================================================= */}
      <div
        className={clsx(
          "flex min-h-screen min-w-0 flex-col transition-[margin] duration-200 ease-in-out",
          isSidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[260px]"
        )}
      >
        {/* Sticky Command Header */}
        <Header
          onOpenMobileSidebar={() => setMobileDrawerOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8">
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