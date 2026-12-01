import UnifiedPortalAuthShell from "@/components/auth/UnifiedPortalAuthShell";

export default function SignupPage() {
  return (
    <UnifiedPortalAuthShell
      initialAudience="client"
      initialMode="signup"
      clientPortalScope="client"
    />
  );
}
