import UnifiedPortalAuthShell from "@/components/auth/UnifiedPortalAuthShell";

export default function VendorLoginPage() {
  return (
    <UnifiedPortalAuthShell
      initialAudience="client"
      initialMode="signin"
      clientPortalScope="vendor"
    />
  );
}
