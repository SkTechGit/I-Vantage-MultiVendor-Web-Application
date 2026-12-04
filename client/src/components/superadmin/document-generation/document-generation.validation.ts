import {
  DocumentGenerationErrors,
  DocumentGenerationFormValues,
  ValidationFieldKey,
} from "./document-generation.types";
import {
  dateToComparable,
  DOC_GEN_CONFIG,
  formatBytes,
  getRawNumericValue,
  isValidDateString,
  MAX_TOTAL_FILE_BYTES,
} from "./document-generation.utils";

export function validateLetterDate(value: string): string | null {
  return value.trim() ? null : "Letter date is required.";
}

export function validateClientName(value: string): string | null {
  return value.trim() ? null : "Client person name is required.";
}

export function validateProposedCompany(value: string): string | null {
  return value.trim() ? null : "Proposed company name is required.";
}

export function validateEntityStatus(value: string): string | null {
  return value ? null : "Please select an entity status.";
}

export function validateEntityType(value: string): string | null {
  return value ? null : "Please select an entity type.";
}

export function validateTenurePeriod(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) {
    return "Tenure period must be a positive number.";
  }
  return null;
}

export function validateServiceFee(value: string): string | null {
  const textVal = value.trim();
  if (!textVal) {
    return "Service fee is required.";
  }

  const rawVal = getRawNumericValue(textVal);
  if (rawVal === null || Number.isNaN(rawVal)) {
    return "Please enter a valid numeric service fee amount.";
  }

  if (rawVal <= 0) {
    return "Please enter a valid positive service fee amount.";
  }

  let numOnly = textVal;
  if (numOnly.startsWith("Rs.")) {
    numOnly = numOnly.replace(/^Rs\.\s*/, "");
  }
  numOnly = numOnly
    .replace(/\/-?$/, "")
    .replace(/-$/, "")
    .replace(/,/g, "")
    .trim();

  const dotIdx = numOnly.indexOf(".");
  if (dotIdx !== -1 && numOnly.slice(dotIdx + 1).length > 2) {
    return "Service fee cannot have more than 2 decimal places.";
  }

  return null;
}

export function validateDateRange(
  startDate: string,
  endDate: string
): { startError: string | null; endError: string | null } {
  const startValue = startDate.trim();
  const endValue = endDate.trim();

  if (startValue && !isValidDateString(startValue)) {
    return {
      startError: "Please enter a valid start date (DD-MM-YYYY).",
      endError: null,
    };
  }

  if (endValue && !isValidDateString(endValue)) {
    return {
      startError: null,
      endError: "Please enter a valid end date (DD-MM-YYYY).",
    };
  }

  if (startValue && endValue) {
    const startComp = dateToComparable(startValue);
    const endComp = dateToComparable(endValue);
    if (endComp < startComp) {
      return {
        startError: null,
        endError: "End date cannot be earlier than start date.",
      };
    }
  }

  return { startError: null, endError: null };
}

export function validateLicensorCompany(value: string): string | null {
  return value ? null : "Please select a licensor company.";
}

export function validateDocumentsToGenerate(
  genLeaveLicense: boolean,
  genClientUndertaking: boolean,
  genNoc: boolean
): string | null {
  if (!genLeaveLicense && !genClientUndertaking && !genNoc) {
    return "Please select at least one document to generate.";
  }
  return null;
}

export function validateDocumentsField(selectedFiles: File[]): string | null {
  if (selectedFiles.length === 0) {
    return "At least one supporting document must be uploaded.";
  }

  const totalBytes = selectedFiles.reduce((total, file) => total + file.size, 0);
  if (totalBytes > MAX_TOTAL_FILE_BYTES) {
    return `Total upload size (${formatBytes(totalBytes)}) exceeds the allowed limit of ${DOC_GEN_CONFIG.maxTotalFileMB} MB.`;
  }

  return null;
}

const VALIDATION_FOCUS_MAP: Array<{
  key: ValidationFieldKey;
  elementId: string;
}> = [
  { key: "letter_date", elementId: "letter_date" },
  { key: "client_person_name", elementId: "client_person_name" },
  { key: "proposed_company_name", elementId: "proposed_company_name" },
  { key: "entity_status", elementId: "entity_status" },
  { key: "entity_type", elementId: "entity_type" },
  { key: "tenure_period", elementId: "tenure_period" },
  { key: "service_fee", elementId: "service_fee" },
  { key: "start_date", elementId: "start_date" },
  { key: "end_date", elementId: "end_date" },
  { key: "licensor_company_name", elementId: "licensor_company_name" },
  { key: "docs_to_generate", elementId: "docs_to_generate_group" },
  { key: "user_documents", elementId: "dropZone" },
];

export function validateEntireForm(
  values: DocumentGenerationFormValues,
  selectedFiles: File[]
): {
  valid: boolean;
  errors: DocumentGenerationErrors;
  firstInvalidElementId: string | null;
} {
  const errors: DocumentGenerationErrors = {};

  const letterErr = validateLetterDate(values.letter_date);
  if (letterErr) errors.letter_date = letterErr;

  const clientErr = validateClientName(values.client_person_name);
  if (clientErr) errors.client_person_name = clientErr;

  const companyErr = validateProposedCompany(values.proposed_company_name);
  if (companyErr) errors.proposed_company_name = companyErr;

  const statusErr = validateEntityStatus(values.entity_status);
  if (statusErr) errors.entity_status = statusErr;

  const typeErr = validateEntityType(values.entity_type);
  if (typeErr) errors.entity_type = typeErr;

  const tenureErr = validateTenurePeriod(values.tenure_period);
  if (tenureErr) errors.tenure_period = tenureErr;

  const feeErr = validateServiceFee(values.service_fee);
  if (feeErr) errors.service_fee = feeErr;

  const { startError, endError } = validateDateRange(
    values.start_date,
    values.end_date
  );
  if (startError) errors.start_date = startError;
  if (endError) errors.end_date = endError;

  const licensorErr = validateLicensorCompany(values.licensor_company_name);
  if (licensorErr) errors.licensor_company_name = licensorErr;

  const docsSelErr = validateDocumentsToGenerate(
    values.gen_leave_license,
    values.gen_client_undertaking,
    values.gen_noc
  );
  if (docsSelErr) errors.docs_to_generate = docsSelErr;

  const docsUploadErr = validateDocumentsField(selectedFiles);
  if (docsUploadErr) errors.user_documents = docsUploadErr;

  const firstInvalid = VALIDATION_FOCUS_MAP.find(({ key }) => Boolean(errors[key]));

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstInvalidElementId: firstInvalid ? firstInvalid.elementId : null,
  };
}
