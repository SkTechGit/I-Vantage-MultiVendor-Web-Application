import axiosInstance from "@/lib/axios";
import { DocumentGenerationSubmitResponse } from "./document-generation.types";

export async function submitDocumentGenerationForm(
  formData: FormData
): Promise<DocumentGenerationSubmitResponse> {
  const { data } = await axiosInstance.post<DocumentGenerationSubmitResponse>(
    "/document-generation/submit",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 70_000,
    }
  );
  return data;
}
