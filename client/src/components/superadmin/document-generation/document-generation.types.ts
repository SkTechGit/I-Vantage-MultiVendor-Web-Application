export type EntityStatus = "" | "Incorporated" | "Under Incorporation";

export type EntityType =
  | ""
  | "Private Limited Company"
  | "LLP"
  | "Partnership"
  | "Proprietorship"
  | "Other";

export type LicensorCompany =
  | ""
  | "Ultraview Hospitality Pvt Ltd"
  | "True Work Lounge LLP"
  | "Asset Sense Private Limited";

export type YesNoValue = "Yes" | "No";

export interface DocumentGenerationFormValues {
  letter_date: string;
  client_person_name: string;
  proposed_company_name: string;
  entity_status: EntityStatus;
  entity_type: EntityType;
  tenure_period: string;
  service_fee: string;
  start_date: string;
  end_date: string;
  auto_calc_end_date: boolean;
  witness_1_name: string;
  witness_2_name: string;
  licensor_company_name: LicensorCompany;
  gen_leave_license: boolean;
  gen_client_undertaking: boolean;
  gen_noc: boolean;
}

export type ValidationFieldKey =
  | "letter_date"
  | "client_person_name"
  | "proposed_company_name"
  | "entity_status"
  | "entity_type"
  | "tenure_period"
  | "service_fee"
  | "start_date"
  | "end_date"
  | "licensor_company_name"
  | "docs_to_generate"
  | "user_documents";

export type DocumentGenerationErrors = Partial<Record<ValidationFieldKey, string>>;

export type AlertType = "success" | "error" | "info";

export interface GlobalAlertState {
  type: AlertType;
  title: string;
  message: string;
  isSubmissionFailure?: boolean;
}

export interface DocumentGenerationSubmitResponse {
  success: boolean;
  message: string;
  data?: {
    requestId: string;
    workflowStatus: number;
    fileCount: number;
    totalBytes: number;
    workflowResponse: unknown;
  };
}
