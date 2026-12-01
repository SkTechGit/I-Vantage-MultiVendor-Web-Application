import UnifiedPortalAuthShell from "@/components/auth/UnifiedPortalAuthShell";

export default function VendorSignupPage() {
  return (
    <UnifiedPortalAuthShell
      initialAudience="client"
      initialMode="signup"
      clientPortalScope="vendor"
    />
  );
}
