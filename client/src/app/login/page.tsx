import UnifiedPortalAuthShell from "@/components/auth/UnifiedPortalAuthShell";

export default function LoginPage() {
  return (
    <UnifiedPortalAuthShell
      initialAudience="client"
      initialMode="signin"
      clientPortalScope="client"
    />
  );
}
