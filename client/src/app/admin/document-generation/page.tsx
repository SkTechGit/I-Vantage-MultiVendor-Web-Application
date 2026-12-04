import type { Metadata } from "next";
import { DocumentGenerationForm } from "@/components/superadmin/document-generation/DocumentGenerationForm";

export const metadata: Metadata = {
  title: "Document Generation | i-VANTAGE Super Admin",
  description:
    "Fill in client details and upload supporting documents to generate agreements via the Super Admin workflow.",
  robots: { index: false, follow: false },
};

export default function AdminDocumentGenerationPage() {
  return <DocumentGenerationForm />;
}
