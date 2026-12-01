import type { Metadata } from "next";
import Container from "@/components/common/Container";
import ConsultantSetPasswordForm from "@/components/consultants/ConsultantSetPasswordForm";

export const metadata: Metadata = {
  title: "Set Password | i-VANTAGE Consultants (i-VC)",
  robots: { index: false, follow: false },
};

export default function ConsultantSetPasswordPage() {
  return (
    <div className="bg-[#F8FAFC] min-h-[80vh] py-16">
      <Container>
        <ConsultantSetPasswordForm />
      </Container>
    </div>
  );
}
