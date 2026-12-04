"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import Logo from "@/components/common/Logo";
import { AuthMode, Audience, AuthSwitcher } from "@/components/auth/AuthSwitcher";
import { ClientSignInForm, ClientSignUpForm } from "@/components/auth/ClientAuthForms";
import {
  ProfessionalSignInForm,
  ProfessionalSignUpForm,
} from "@/components/auth/ProfessionalAuthForms";
import { AdminSignInForm } from "@/components/auth/AdminAuthForms";
import ConsultantLoginForm from "@/components/consultants/ConsultantLoginForm";
import ConsultantRegisterWizard from "@/components/consultants/ConsultantRegisterWizard";
import PortalLogoutNotice from "@/components/auth/PortalLogoutNotice";
import { useAuth } from "@/context/AuthContext";
import { hasPortalTabSession } from "@/lib/portal-config";
import { soundEngine } from "@/lib/soundEngine";

export interface UnifiedPortalAuthShellProps {
  initialAudience: Audience;
  initialMode?: AuthMode;
  clientPortalScope?: "vendor" | "client";
}

function getTargetUrl(
  audience: Audience,
  mode: AuthMode,
  clientScope: "vendor" | "client"
): string {
  if (audience === "admin") return "/admin/login";
  if (audience === "professional") {
    return mode === "signup" ? "/professional/signup" : "/professional/login";
  }
  if (audience === "consultant") {
    return mode === "signup" ? "/consultants/login?mode=signup" : "/consultants/login";
  }
  if (clientScope === "client") {
    return mode === "signup" ? "/signup" : "/login";
  }
  return mode === "signup" ? "/vendor/signup" : "/vendor/login";
}

function UnifiedPortalAuthInner({
  initialAudience,
  initialMode = "signin",
  clientPortalScope = "vendor",
}: UnifiedPortalAuthShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const urlMode = searchParams?.get("mode") as AuthMode | null;
  const redirectUrl = searchParams?.get("redirect") || "/";

  const [audience, setAudience] = useState<Audience>(initialAudience);
  const [mode, setMode] = useState<AuthMode>(() => {
    if (initialAudience === "admin") return "signin";
    if (urlMode === "signup" || urlMode === "signin") return urlMode;
    return initialMode;
  });
  const [activeReason, setActiveReason] = useState<string | null>(
    () => searchParams?.get("reason") || null
  );

  // Preserve Admin already-authenticated auto-redirect (only when active tab grant exists)
  useEffect(() => {
    if (
      audience === "admin" &&
      !activeReason &&
      hasPortalTabSession("admin") &&
      user &&
      (user.role === "superadmin" || user.role === "super_admin" || user.role === "admin")
    ) {
      router.push("/admin/dashboard");
    }
  }, [audience, activeReason, user, router]);

  // Preserve public /login & /signup already-authenticated redirect when on public client hub
  useEffect(() => {
    if (
      clientPortalScope === "client" &&
      audience === "client" &&
      !activeReason &&
      user &&
      (user.email || user.name || user.fullName)
    ) {
      if (user.role === "superadmin" || user.role === "super_admin" || user.role === "admin") {
        if (hasPortalTabSession("admin")) router.push("/admin/dashboard");
      } else if (user.role === "professional") {
        if (hasPortalTabSession("professional")) router.push("/dashboard/professional");
      } else if (user.role === "vendor") {
        if (hasPortalTabSession("vendor")) router.push("/vendor");
      } else if (user.role === "consultant") {
        if (hasPortalTabSession("consultant")) router.push("/consultants/dashboard/home");
      } else {
        router.push(redirectUrl);
      }
    }
  }, [clientPortalScope, audience, activeReason, user, router, redirectUrl]);

  const syncBrowserUrl = (nextAudience: Audience, nextMode: AuthMode) => {
    if (typeof window === "undefined") return;
    const targetPath = getTargetUrl(nextAudience, nextMode, clientPortalScope);
    window.history.replaceState(null, "", targetPath);
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    syncBrowserUrl(audience, nextMode);
  };

  const handleAudienceChange = (nextAudience: Audience) => {
    if (nextAudience === audience) return;
    const nextMode: AuthMode = nextAudience === "admin" ? "signin" : "signin";
    setActiveReason(null);
    setAudience(nextAudience);
    setMode(nextMode);
    syncBrowserUrl(nextAudience, nextMode);
  };

  const navigateHard = (path: string) => {
    if (typeof window !== "undefined") {
      window.location.href = path;
    } else {
      router.push(path);
    }
  };

  const handleClientSignInSuccess = (role?: string) => {
    if (clientPortalScope === "client") {
      if (role === "superadmin" || role === "super_admin" || role === "admin") {
        router.push("/admin/dashboard");
      } else if (role === "professional") {
        router.push("/dashboard/professional");
      } else if (role === "vendor") {
        router.push("/vendor");
      } else {
        router.push(redirectUrl);
      }
      return;
    }
    navigateHard("/vendor");
  };

  const handleClientSignUpSuccess = () => {
    if (clientPortalScope === "client") {
      router.push(redirectUrl);
      return;
    }
    navigateHard("/vendor");
  };

  const activeClientScope: "vendor" | "client" =
    clientPortalScope === "client" && initialAudience === "client" ? "client" : "vendor";

  const renderSignInForm = () => {
    if (audience === "admin") {
      return (
        <AdminSignInForm
          onSwitchToNotice={() => handleModeChange("signup")}
          onSuccess={() => navigateHard("/admin/dashboard")}
        />
      );
    }
    if (audience === "professional") {
      return (
        <ProfessionalSignInForm
          onSwitchToSignUp={() => handleModeChange("signup")}
          onSuccess={() => navigateHard("/dashboard/professional")}
        />
      );
    }
    if (audience === "consultant") {
      return (
        <ConsultantLoginForm
          embedded
          onSwitchToSignUp={() => handleModeChange("signup")}
        />
      );
    }
    return (
      <ClientSignInForm
        portal={activeClientScope}
        onSwitchToSignUp={() => handleModeChange("signup")}
        onSuccess={handleClientSignInSuccess}
      />
    );
  };

  const renderSignUpForm = () => {
    if (audience === "admin") return undefined;
    if (audience === "professional") {
      return (
        <ProfessionalSignUpForm
          onSwitchToSignIn={() => handleModeChange("signin")}
          onSuccess={() => navigateHard("/dashboard/professional")}
        />
      );
    }
    if (audience === "consultant") {
      return (
        <ConsultantRegisterWizard
          embedded
          onSwitchToSignIn={() => handleModeChange("signin")}
        />
      );
    }
    return (
      <ClientSignUpForm
        portal={activeClientScope}
        onSwitchToSignIn={() => handleModeChange("signin")}
        onSuccess={handleClientSignUpSuccess}
      />
    );
  };

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#F8FAFC] text-[#0F172A] flex flex-col items-center px-3 sm:px-4 py-4 sm:py-6 overflow-x-hidden overflow-y-auto selection:bg-[#1E5BFF]/15 selection:text-[#0A1F66]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-1/4 -left-20 w-[450px] h-[450px] bg-[#1E5BFF]/5 rounded-full blur-[140px]" />
        <div className="absolute bottom-10 right-10 w-[400px] h-[400px] bg-[#D99000]/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-[940px] my-auto flex flex-col items-center">
        <div className="w-full mb-2 sm:mb-3 flex items-center justify-between shrink-0">
          <Link
            href="/"
            onClick={() => soundEngine.playBack()}
            onMouseEnter={() => soundEngine.playHover()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A1F66] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            <span>Back to Home</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Logo href="/" width={80} height={60} priority />
          </div>
        </div>

        <PortalLogoutNotice
          reason={activeReason}
          className="w-full mb-2.5 shrink-0"
        />

        <AuthSwitcher
          audience={audience}
          mode={mode}
          onModeChange={handleModeChange}
          onAudienceChange={handleAudienceChange}
          signInForm={renderSignInForm()}
          signUpForm={renderSignUpForm()}
        />
      </div>
    </div>
  );
}

export default function UnifiedPortalAuthShell(props: UnifiedPortalAuthShellProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
          <Loader2 className="h-8 w-8 animate-spin text-[#1E5BFF]" />
        </div>
      }
    >
      <UnifiedPortalAuthInner
        key={`${props.initialAudience}-${props.clientPortalScope || "vendor"}`}
        {...props}
      />
    </Suspense>
  );
}
