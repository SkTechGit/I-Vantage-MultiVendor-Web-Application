import { ButtonHTMLAttributes } from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "soft";
  size?: "xs" | "sm" | "md" | "lg" | "icon";
  loading?: boolean;
  shimmer?: boolean;
}

export default function Button({
  variant = "primary",
  size = "md",
  loading = false,
  shimmer = false,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={clsx(
        // =====================================================
        // BASE
        // =====================================================
        "inline-flex w-auto max-w-full min-w-0 shrink-0",
        "items-center justify-center gap-2",
        "rounded-xl border border-transparent",
        "font-semibold leading-none",
        "whitespace-nowrap",
        "transition-all duration-300 ease-out",
        "active:scale-[0.97]",
        "focus:outline-none focus-visible:ring-4",
        "disabled:cursor-not-allowed disabled:opacity-60",
        shimmer && "group relative overflow-hidden",

        // Make icons inside button never shrink
        "[&>svg]:shrink-0",

        // =====================================================
        // SIZES
        // =====================================================
        size === "xs" &&
          "min-h-8 px-3 text-xs rounded-lg",

        size === "icon" &&
          "h-9 w-9 p-0 rounded-lg",

        size === "sm" &&
          "min-h-9 px-4 text-xs sm:min-h-10 sm:px-5 sm:text-sm",

        size === "md" &&
          "min-h-11 px-4 text-sm sm:min-h-12 sm:px-6",

        size === "lg" &&
          "min-h-12 px-5 text-sm sm:min-h-14 sm:px-8 sm:text-base",

        // =====================================================
        // PRIMARY
        // =====================================================
        variant === "primary" && [
          "bg-gradient-to-r cursor-pointer from-[#0A1F66] to-[#1E5BFF]",
          "text-white shadow-lg",
          "hover:-translate-y-0.5 hover:shadow-xl",
          "focus-visible:ring-blue-200",
          "active:translate-y-0 active:shadow-md",
        ],

        // =====================================================
        // SECONDARY
        // =====================================================
        variant === "secondary" && [
          "bg-[#C8942C] text-white shadow-md",
          "hover:-translate-y-0.5 cursor-pointer hover:bg-[#B37F22] hover:shadow-lg",
          "focus-visible:ring-amber-200",
          "active:translate-y-0 active:shadow-md",
        ],

        // =====================================================
        // OUTLINE
        // =====================================================
        variant === "outline" && (
          className?.includes("border-white") || className?.includes("bg-white/10") || className?.includes("text-white")
            ? [
                "border border-white/40",
                "bg-white/10 text-white",
                "hover:bg-white hover:text-[#0A1F66] cursor-pointer",
                "backdrop-blur-sm",
                "focus-visible:ring-white/30",
              ]
            : [
                "border-[#1E5BFF]",
                "bg-white text-[#1E5BFF]",
                "hover:bg-[#1E5BFF] cursor-pointer hover:text-white",
                "focus-visible:ring-blue-200",
              ]
        ),

        // =====================================================
        // GHOST
        // =====================================================
        variant === "ghost" && [
          "bg-transparent text-[#0A1F66] cursor-pointer",
          "hover:bg-blue-50",
          "focus-visible:ring-blue-100",
        ],

        // =====================================================
        // DANGER
        // =====================================================
        variant === "danger" && [
          "bg-rose-600 text-white shadow-md cursor-pointer",
          "hover:-translate-y-0.5 hover:bg-rose-700 hover:shadow-lg",
          "focus-visible:ring-rose-200",
          "active:translate-y-0 active:shadow-md",
        ],

        // =====================================================
        // SOFT
        // =====================================================
        variant === "soft" && [
          "border-[#1E5BFF]/20 bg-[#F5F9FF] text-[#0A1F66] cursor-pointer",
          "hover:bg-blue-100/70 hover:border-[#1E5BFF]/40",
          "focus-visible:ring-blue-100",
        ],

        // =====================================================
        // CUSTOM CLASS
        // =====================================================
        className
      )}
    >
      {shimmer && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
        />
      )}

      {loading && (
        <Loader2
          aria-hidden="true"
          className="shrink-0 animate-spin"
          size={
            size === "xs"
              ? 13
              : size === "sm"
              ? 15
              : size === "icon"
              ? 16
              : size === "lg"
              ? 19
              : 17
          }
        />
      )}

      {children}
    </button>
  );
}