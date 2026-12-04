"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { ReactNode } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: Props) {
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
            {/* Overlay */}
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-sm"
              />
            </Dialog.Overlay>

            {/* Bottom sheet on mobile, centered dialog on wider screens */}
            <Dialog.Content
              forceMount
              {...(!subtitle ? { "aria-describedby": undefined } : {})}
              className="fixed inset-x-0 bottom-0 top-auto z-[101] flex max-h-[94dvh] w-full flex-col outline-none sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:max-h-[90dvh] sm:w-[calc(100vw-3rem)] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-2xl"
              >
                {/* Header */}
                <div className="shrink-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-6 sm:py-5">
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="truncate text-lg sm:text-2xl font-bold text-[#0A1F66]">
                      {title}
                    </Dialog.Title>
                    {subtitle && (
                      <Dialog.Description className="mt-0.5 truncate text-xs sm:text-sm text-slate-500">
                        {subtitle}
                      </Dialog.Description>
                    )}
                  </div>

                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close modal"
                      className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BFF] focus-visible:ring-offset-2 active:scale-95 cursor-pointer"
                    >
                      <X size={20} />
                    </button>
                  </Dialog.Close>
                </div>

                {/* Body */}
                <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
                  {children}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
