"use client";

import React, { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, AlertCircle, Info, Loader2 } from "lucide-react";
import clsx from "clsx";

export type ConfirmDialogVariant = "danger" | "warning" | "primary";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string | ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  loading?: boolean;
  inputLabel?: string;
  inputValue?: string;
  onInputChange?: (value: string) => void;
  inputPlaceholder?: string;
  inputRequired?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const variantStyles: Record<
  ConfirmDialogVariant,
  {
    iconContainer: string;
    icon: typeof AlertTriangle;
    confirmButton: string;
  }
> = {
  danger: {
    iconContainer: "bg-rose-50 text-rose-600 border-rose-200",
    icon: AlertTriangle,
    confirmButton: "bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-500",
  },
  warning: {
    iconContainer: "bg-amber-50 text-amber-600 border-amber-200",
    icon: AlertCircle,
    confirmButton: "bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-500",
  },
  primary: {
    iconContainer: "bg-blue-50 text-blue-600 border-blue-200",
    icon: Info,
    confirmButton: "bg-[#1E5BFF] hover:bg-blue-700 text-white focus:ring-blue-500",
  },
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
  inputLabel,
  inputValue = "",
  onInputChange,
  inputPlaceholder,
  inputRequired = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isInputMissing = Boolean(onInputChange && inputRequired && !inputValue.trim());
  const currentVariant = variantStyles[variant] || variantStyles.danger;
  const IconComponent = currentVariant.icon;

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen && !loading) {
      onCancel();
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            {/* Backdrop */}
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="fixed inset-0 z-[110] bg-slate-900/45 backdrop-blur-xs"
              />
            </Dialog.Overlay>

            {/* Dialog Content Container */}
            <Dialog.Content
              forceMount
              aria-describedby="confirm-dialog-description"
              className="fixed left-1/2 top-1/2 z-[111] w-[calc(100vw-2rem)] max-w-md max-h-[90dvh] -translate-x-1/2 -translate-y-1/2 outline-none"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-100"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={clsx(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border",
                      currentVariant.iconContainer
                    )}
                  >
                    <IconComponent className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <Dialog.Title className="text-base font-bold text-slate-900">
                      {title}
                    </Dialog.Title>
                    <Dialog.Description asChild>
                      <div
                        id="confirm-dialog-description"
                        className="mt-1.5 text-xs text-slate-600 leading-relaxed"
                      >
                        {description}
                      </div>
                    </Dialog.Description>
                  </div>
                </div>

                {/* Optional Reason / Prompt Input */}
                {onInputChange && (
                  <div className="mt-4">
                    {inputLabel && (
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        {inputLabel}
                        {inputRequired && <span className="ml-0.5 text-rose-500">*</span>}
                      </label>
                    )}
                    <textarea
                      rows={3}
                      value={inputValue}
                      onChange={(e) => onInputChange(e.target.value)}
                      placeholder={inputPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1E5BFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E5BFF]/15"
                    />
                  </div>
                )}

                {/* Action Buttons */}
                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onCancel}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors active:scale-[0.97] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-slate-300 cursor-pointer"
                  >
                    {cancelLabel}
                  </button>

                  <button
                    type="button"
                    disabled={loading || isInputMissing}
                    onClick={onConfirm}
                    className={clsx(
                      "inline-flex items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold shadow-xs transition-all active:scale-[0.97] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-1 cursor-pointer",
                      currentVariant.confirmButton
                    )}
                  >
                    {loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    {confirmLabel}
                  </button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export default ConfirmDialog;
