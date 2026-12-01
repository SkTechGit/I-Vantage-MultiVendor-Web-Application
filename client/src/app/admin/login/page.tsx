import UnifiedPortalAuthShell from "@/components/auth/UnifiedPortalAuthShell";

export default function AdminLoginPage() {
  return <UnifiedPortalAuthShell initialAudience="admin" initialMode="signin" />;
}
