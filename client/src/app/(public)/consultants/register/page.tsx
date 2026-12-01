import type { Metadata } from "next";
import Container from "@/components/common/Container";
import ConsultantRegisterWizard from "@/components/consultants/ConsultantRegisterWizard";

export const metadata: Metadata = {
  title: "Apply as i-VANTAGE Consultant (i-VC) | Registration",
  robots: { index: false, follow: false },
};

export default function ConsultantRegisterPage() {
  return (
    <div className="bg-[#F8FAFC] min-h-screen py-12">
      <Container>
        <ConsultantRegisterWizard />
      </Container>
    </div>
  );
}
