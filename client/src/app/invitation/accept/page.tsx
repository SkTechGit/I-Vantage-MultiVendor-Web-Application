import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import InvitationAcceptance from "@/modules/auth/components/InvitationAcceptance";

export const metadata = {
  title: "Accept Invitation | i-VANTAGE",
  description: "Securely accept your i-VANTAGE team invitation.",
  robots: { index: false, follow: false },
};

export default function InvitationAcceptancePage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <Loader2 className="h-8 w-8 animate-spin text-[#1E5BFF]" aria-label="Loading invitation" />
      </div>
    }>
      <InvitationAcceptance />
    </Suspense>
  );
}
