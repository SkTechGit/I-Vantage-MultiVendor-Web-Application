"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import clsx from "clsx";
import { ReactNode } from "react";

export type SlideOverDrawerSize = "sm" | "md" | "lg" | "xl" | "2xl";

export interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  size?: SlideOverDrawerSize;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

const sizeClasses: Record<SlideOverDrawerSize, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-3xl",
  "2xl": "sm:max-w-4xl",
};

export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  headerExtra,
  footer,
  size = "lg",
  children,
  className,
  bodyClassName,
}: SlideOverDrawerProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            {/* Backdrop */}
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="fixed inset-0 z-[100] bg-slate-950/45 backdrop-blur-xs"
              />
            </Dialog.Overlay>

            {/* Right-edge Sheet */}
            <Dialog.Content
              asChild
              forceMount
              {...(!subtitle ? { "aria-describedby": undefined } : {})}
            >
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className={clsx(
                  "fixed inset-y-0 right-0 z-[101] flex flex-col w-full bg-white shadow-2xl border-l border-slate-200/80 sm:rounded-l-2xl overflow-hidden outline-none",
                  sizeClasses[size],
                  className
                )}
              >
                {/* Pinned Header */}
                <div className="shrink-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs px-4 py-3.5 sm:px-6 sm:py-4">
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="truncate text-lg sm:text-xl font-bold text-[#0A1F66]">
                      {title}
                    </Dialog.Title>
                    {subtitle && (
                      <Dialog.Description className="mt-0.5 truncate text-xs text-slate-500">
                        {subtitle}
                      </Dialog.Description>
                    )}
                  </div>

                  {headerExtra && (
                    <div className="flex items-center gap-2 shrink-0">
                      {headerExtra}
                    </div>
                  )}

                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close drawer"
                      className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BFF] focus-visible:ring-offset-2 active:scale-95 cursor-pointer"
                    >
                      <X size={20} />
                    </button>
                  </Dialog.Close>
                </div>

                {/* Scrollable Body */}
                <div
                  className={clsx(
                    "min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 scrollbar-thin",
                    bodyClassName
                  )}
                >
                  {children}
                </div>

                {/* Optional Sticky Footer */}
                {footer && (
                  <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 px-4 py-3 sm:px-6">
                    {footer}
                  </div>
                )}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export default SlideOverDrawer;
