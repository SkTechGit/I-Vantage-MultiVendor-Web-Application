"use client";

import axios from "axios";
import {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import "./document-generation.css";
import { DocumentSelection } from "./DocumentSelection";
import { FormAlert } from "./FormAlert";
import { SupportingDocumentUpload } from "./SupportingDocumentUpload";
import { submitDocumentGenerationForm } from "./document-generation.api";
import {
  DocumentGenerationErrors,
  DocumentGenerationFormValues,
  EntityStatus,
  EntityType,
  GlobalAlertState,
  LicensorCompany,
} from "./document-generation.types";
import {
  addMonthsToDateString,
  buildDocumentGenerationFormData,
  computeFormattedServiceFeeWithCursor,
  DOC_GEN_CONFIG,
  formatInrDisplay,
  getRawNumericValue,
  getTodayDateString,
  INITIAL_DOCUMENT_FORM_VALUES,
  isValidDateString,
  MAX_TOTAL_FILE_BYTES,
  maskDateInput,
  normalizeDateOnBlur,
  validateFile,
} from "./document-generation.utils";
import {
  validateClientName,
  validateDateRange,
  validateDocumentsField,
  validateDocumentsToGenerate,
  validateEntityStatus,
  validateEntityType,
  validateEntireForm,
  validateLetterDate,
  validateLicensorCompany,
  validateProposedCompany,
  validateServiceFee,
  validateTenurePeriod,
} from "./document-generation.validation";

function extractSubmissionErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data as
      | {
          message?: unknown;
          error?: unknown;
          detail?: unknown;
        }
      | string
      | undefined;

    if (typeof responseData === "string" && responseData.trim()) {
      return responseData.trim();
    }

    if (responseData && typeof responseData === "object") {
      if (
        typeof responseData.message === "string" &&
        responseData.message.trim()
      ) {
        return responseData.message.trim();
      }
      if (
        typeof responseData.error === "string" &&
        responseData.error.trim()
      ) {
        return responseData.error.trim();
      }
      if (
        typeof responseData.detail === "string" &&
        responseData.detail.trim()
      ) {
        return responseData.detail.trim();
      }
      if (Array.isArray(responseData.detail)) {
        return JSON.stringify(responseData.detail);
      }
    }

    if (error.code === "ECONNABORTED") {
      return "The request timed out while waiting for the document generation workflow. Please check the n8n execution history before retrying.";
    }

    if (!error.response) {
      return `Unable to reach the server. ${error.message || "Please check your network connection and try again."}`;
    }

    return error.message || "Unable to complete document generation request.";
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return "An unexpected error occurred.";
}

export function DocumentGenerationForm() {
  const { user, loading } = useAuth();
  const [values, setValues] = useState<DocumentGenerationFormValues>(
    INITIAL_DOCUMENT_FORM_VALUES
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<DocumentGenerationErrors>({});
  const [globalAlert, setGlobalAlert] = useState<GlobalAlertState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const alertRef = useRef<HTMLDivElement>(null);
  const serviceFeeInputRef = useRef<HTMLInputElement>(null);
  const pendingServiceFeeCursorRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const pendingCursor = pendingServiceFeeCursorRef.current;
    const input = serviceFeeInputRef.current;
    if (pendingCursor !== null && input && document.activeElement === input) {
      try {
        input.setSelectionRange(pendingCursor, pendingCursor);
      } catch {
        // Ignored when input selection range is unavailable
      }
    }
    pendingServiceFeeCursorRef.current = null;
  }, [values.service_fee]);

  useEffect(() => {
    if (globalAlert && alertRef.current) {
      alertRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [globalAlert]);

  const isSuperAdmin =
    user?.role === "super_admin" || user?.role === "superadmin";

  if (!loading && user && !isSuperAdmin) {
    return (
      <div id="document-generation-root">
        <div className="page-container">
          <div className="form-card">
            <div className="alert-banner alert-error" role="alert">
              <div className="alert-icon" aria-hidden="true" />
              <div className="alert-content">
                <strong className="alert-title">Access Restricted</strong>
                <p className="alert-message">
                  Only Super Administrators are authorized to access the Document
                  Generation workflow.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const updateDateErrors = (startValue: string, endValue: string) => {
    const { startError, endError } = validateDateRange(startValue, endValue);
    setErrors((prev) => ({
      ...prev,
      start_date: startError || undefined,
      end_date: endError || undefined,
    }));
  };

  const handleLetterDateChange = (nextValue: string) => {
    setValues((prev) => ({ ...prev, letter_date: nextValue }));
    const err = validateLetterDate(nextValue);
    setErrors((prev) => ({ ...prev, letter_date: err || undefined }));
  };

  const handleClientNameChange = (nextValue: string) => {
    setValues((prev) => ({ ...prev, client_person_name: nextValue }));
    const err = validateClientName(nextValue);
    setErrors((prev) => ({ ...prev, client_person_name: err || undefined }));
  };

  const handleProposedCompanyChange = (nextValue: string) => {
    setValues((prev) => ({ ...prev, proposed_company_name: nextValue }));
    const err = validateProposedCompany(nextValue);
    setErrors((prev) => ({
      ...prev,
      proposed_company_name: err || undefined,
    }));
  };

  const handleEntityStatusChange = (nextValue: EntityStatus) => {
    setValues((prev) => ({ ...prev, entity_status: nextValue }));
    const err = validateEntityStatus(nextValue);
    setErrors((prev) => ({ ...prev, entity_status: err || undefined }));
  };

  const handleEntityTypeChange = (nextValue: EntityType) => {
    setValues((prev) => ({ ...prev, entity_type: nextValue }));
    const err = validateEntityType(nextValue);
    setErrors((prev) => ({ ...prev, entity_type: err || undefined }));
  };

  const handleTenurePeriodChange = (nextTenure: string) => {
    const tenureMonths = Number.parseInt(nextTenure.trim(), 10);
    let nextStart = values.start_date;
    let nextEnd = values.end_date;

    if (Number.isFinite(tenureMonths) && tenureMonths > 0) {
      if (!nextStart.trim()) {
        nextStart = getTodayDateString();
      }
      if (values.auto_calc_end_date && isValidDateString(nextStart.trim())) {
        const calculatedEnd = addMonthsToDateString(
          nextStart.trim(),
          tenureMonths
        );
        if (calculatedEnd) {
          nextEnd = calculatedEnd;
        }
      }
    }

    setValues((prev) => ({
      ...prev,
      tenure_period: nextTenure,
      start_date: nextStart,
      end_date: nextEnd,
    }));

    const tenureErr = validateTenurePeriod(nextTenure);
    const { startError, endError } = validateDateRange(nextStart, nextEnd);
    setErrors((prev) => ({
      ...prev,
      tenure_period: tenureErr || undefined,
      start_date: startError || undefined,
      end_date: endError || undefined,
    }));
  };

  const applyFormattedServiceFee = (
    rawInput: string,
    cursorPos: number,
    forceValidate = false
  ) => {
    const { formatted, cursorPos: nextCursor } =
      computeFormattedServiceFeeWithCursor(rawInput, cursorPos);

    pendingServiceFeeCursorRef.current = formatted ? nextCursor : 0;
    setValues((prev) => ({ ...prev, service_fee: formatted }));

    if (forceValidate) {
      const feeErr = validateServiceFee(formatted);
      setErrors((prev) => ({ ...prev, service_fee: feeErr || undefined }));
      return;
    }

    if (!formatted) {
      setErrors((prev) => ({ ...prev, service_fee: undefined }));
      return;
    }

    const currentRaw = getRawNumericValue(formatted);
    if (currentRaw !== null && currentRaw > 0) {
      setErrors((prev) => ({ ...prev, service_fee: undefined }));
    }
  };

  const handleServiceFeeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === "-" ||
      event.key === "+" ||
      event.key === "e" ||
      event.key === "E"
    ) {
      event.preventDefault();
      return;
    }

    const input = event.currentTarget;
    const val = input.value;
    if (!val) return;

    const selStart = input.selectionStart ?? 0;
    const selEnd = input.selectionEnd ?? 0;
    const prefixLen = val.startsWith("Rs. ") ? 4 : val.startsWith("Rs.") ? 3 : 0;

    if (event.key === "Backspace" && selStart === selEnd) {
      if (selStart <= prefixLen) {
        event.preventDefault();
        return;
      }

      const suffixIdx = val.indexOf("/-");
      if (suffixIdx !== -1 && selStart > suffixIdx) {
        event.preventDefault();
        const newRaw = val.slice(0, suffixIdx - 1) + val.slice(suffixIdx);
        applyFormattedServiceFee(newRaw, suffixIdx - 1);
        return;
      }

      if (val[selStart - 1] === ",") {
        event.preventDefault();
        const newRaw = val.slice(0, selStart - 2) + val.slice(selStart);
        applyFormattedServiceFee(newRaw, selStart - 2);
      }
      return;
    }

    if (event.key === "Delete" && selStart === selEnd) {
      if (selStart < prefixLen) {
        event.preventDefault();
        const newRaw = val.slice(0, prefixLen) + val.slice(prefixLen + 1);
        applyFormattedServiceFee(newRaw, prefixLen);
        return;
      }

      const suffixIdx = val.indexOf("/-");
      if (suffixIdx !== -1 && selStart >= suffixIdx) {
        event.preventDefault();
        return;
      }

      if (val[selStart] === ",") {
        event.preventDefault();
        const newRaw = val.slice(0, selStart) + val.slice(selStart + 2);
        applyFormattedServiceFee(newRaw, selStart);
      }
    }
  };

  const handleServiceFeePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pastedText = event.clipboardData?.getData("text") || "";
    if (!pastedText) return;

    const formatted = formatInrDisplay(pastedText);
    const targetPos = formatted ? formatted.length - 2 : 0;
    pendingServiceFeeCursorRef.current = targetPos;

    setValues((prev) => ({ ...prev, service_fee: formatted }));
    const err = validateServiceFee(formatted);
    setErrors((prev) => ({ ...prev, service_fee: err || undefined }));
  };

  const handleServiceFeeClick = (event: MouseEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const val = input.value;
    if (!val || !val.startsWith("Rs.")) return;

    const prefixLen = val.startsWith("Rs. ") ? 4 : 3;
    const suffixIdx = val.indexOf("/-");
    if (suffixIdx === -1) return;

    const selStart = input.selectionStart ?? 0;
    const selEnd = input.selectionEnd ?? 0;

    if (selStart < prefixLen && selEnd < prefixLen) {
      input.setSelectionRange(prefixLen, prefixLen);
    } else if (selStart > suffixIdx && selEnd > suffixIdx) {
      input.setSelectionRange(suffixIdx, suffixIdx);
    }
  };

  const handleStartDateInput = (rawValue: string, inputType?: string) => {
    const masked = maskDateInput(rawValue, inputType);
    let nextEnd = values.end_date;

    if (values.auto_calc_end_date) {
      const tenureValue = values.tenure_period.trim() || "11";
      const tenureMonths = Number.parseInt(tenureValue, 10);
      if (
        isValidDateString(masked.trim()) &&
        Number.isFinite(tenureMonths) &&
        tenureMonths > 0
      ) {
        const calculatedEnd = addMonthsToDateString(
          masked.trim(),
          tenureMonths
        );
        if (calculatedEnd) {
          nextEnd = calculatedEnd;
        }
      }
    }

    setValues((prev) => ({ ...prev, start_date: masked, end_date: nextEnd }));
    updateDateErrors(masked, nextEnd);
  };

  const handleStartDateBlur = () => {
    const normalized = normalizeDateOnBlur(values.start_date);
    let nextEnd = values.end_date;

    if (values.auto_calc_end_date) {
      const tenureValue = values.tenure_period.trim() || "11";
      const tenureMonths = Number.parseInt(tenureValue, 10);
      if (
        normalized &&
        isValidDateString(normalized) &&
        Number.isFinite(tenureMonths) &&
        tenureMonths > 0
      ) {
        const calculatedEnd = addMonthsToDateString(normalized, tenureMonths);
        if (calculatedEnd) {
          nextEnd = calculatedEnd;
        }
      }
    }

    if (normalized !== values.start_date || nextEnd !== values.end_date) {
      setValues((prev) => ({
        ...prev,
        start_date: normalized,
        end_date: nextEnd,
      }));
    }
    updateDateErrors(normalized, nextEnd);
  };

  const handleEndDateInput = (rawValue: string, inputType?: string) => {
    const masked = maskDateInput(rawValue, inputType);
    setValues((prev) => ({
      ...prev,
      end_date: masked,
      auto_calc_end_date: false,
    }));
    updateDateErrors(values.start_date, masked);
  };

  const handleEndDateBlur = () => {
    const normalized = normalizeDateOnBlur(values.end_date);
    if (normalized !== values.end_date) {
      setValues((prev) => ({ ...prev, end_date: normalized }));
    }
    updateDateErrors(values.start_date, normalized);
  };

  const handleAutoCalcToggleChange = (checked: boolean) => {
    if (!checked) {
      setValues((prev) => ({ ...prev, auto_calc_end_date: false }));
      return;
    }

    let nextEnd = values.end_date;
    const startTrimmed = values.start_date.trim();
    const tenureValue = values.tenure_period.trim() || "11";
    const tenureMonths = Number.parseInt(tenureValue, 10);

    if (
      isValidDateString(startTrimmed) &&
      Number.isFinite(tenureMonths) &&
      tenureMonths > 0
    ) {
      const calculatedEnd = addMonthsToDateString(startTrimmed, tenureMonths);
      if (calculatedEnd) {
        nextEnd = calculatedEnd;
      }
    }

    setValues((prev) => ({
      ...prev,
      auto_calc_end_date: true,
      end_date: nextEnd,
    }));
    updateDateErrors(values.start_date, nextEnd);
  };

  const handleLicensorCompanyChange = (nextValue: LicensorCompany) => {
    setValues((prev) => ({ ...prev, licensor_company_name: nextValue }));
    const err = validateLicensorCompany(nextValue);
    setErrors((prev) => ({
      ...prev,
      licensor_company_name: err || undefined,
    }));
  };

  const handleDocumentCheckboxChange = (
    field: "gen_leave_license" | "gen_client_undertaking" | "gen_noc",
    checked: boolean
  ) => {
    const nextValues = { ...values, [field]: checked };
    setValues(nextValues);
    const docsErr = validateDocumentsToGenerate(
      nextValues.gen_leave_license,
      nextValues.gen_client_undertaking,
      nextValues.gen_noc
    );
    setErrors((prev) => ({
      ...prev,
      docs_to_generate: docsErr || undefined,
    }));
  };

  const handleFilesAdded = (fileListObj: FileList | null) => {
    if (!fileListObj || fileListObj.length === 0) return;

    const incoming = Array.from(fileListObj);
    const nextFiles = [...selectedFiles];
    const fileErrors: string[] = [];
    let duplicatesCount = 0;

    incoming.forEach((file) => {
      const isDuplicate = nextFiles.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified
      );

      if (isDuplicate) {
        duplicatesCount += 1;
        return;
      }

      const fileError = validateFile(file);
      if (fileError) {
        fileErrors.push(fileError);
        return;
      }

      const currentTotal = nextFiles.reduce(
        (total, existing) => total + existing.size,
        0
      );
      if (currentTotal + file.size > MAX_TOTAL_FILE_BYTES) {
        fileErrors.push(
          `Adding "${file.name}" would exceed the total upload limit of ${DOC_GEN_CONFIG.maxTotalFileMB} MB.`
        );
        return;
      }

      if (nextFiles.length >= DOC_GEN_CONFIG.maxFiles) {
        fileErrors.push(
          `A maximum of ${DOC_GEN_CONFIG.maxFiles} files can be uploaded per request.`
        );
        return;
      }

      nextFiles.push(file);
    });

    setSelectedFiles(nextFiles);

    if (fileErrors.length > 0) {
      setErrors((prev) => ({ ...prev, user_documents: fileErrors.join(" ") }));
    } else if (duplicatesCount > 0) {
      setErrors((prev) => ({
        ...prev,
        user_documents: `${duplicatesCount} duplicate file(s) were ignored.`,
      }));
    } else {
      const baseErr = validateDocumentsField(nextFiles);
      setErrors((prev) => ({ ...prev, user_documents: baseErr || undefined }));
    }
  };

  const handleRemoveFile = (index: number) => {
    const nextFiles = selectedFiles.filter((_, idx) => idx !== index);
    setSelectedFiles(nextFiles);
    const docsErr = validateDocumentsField(nextFiles);
    setErrors((prev) => ({ ...prev, user_documents: docsErr || undefined }));
  };

  const handleResetClick = () => {
    setResetConfirmOpen(true);
  };

  const confirmResetForm = () => {
    setValues(INITIAL_DOCUMENT_FORM_VALUES);
    setSelectedFiles([]);
    setErrors({});
    setGlobalAlert(null);
    setResetConfirmOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const validation = validateEntireForm(values, selectedFiles);
    setErrors(validation.errors);

    if (!validation.valid) {
      if (validation.firstInvalidElementId) {
        const firstInvalid = document.getElementById(
          validation.firstInvalidElementId
        );
        if (firstInvalid) {
          const focusable = firstInvalid.matches(
            "input, select, textarea, button"
          )
            ? firstInvalid
            : firstInvalid.querySelector<HTMLElement>(
                "input, select, textarea, button"
              ) || firstInvalid;

          if (focusable && typeof focusable.focus === "function") {
            focusable.focus();
          }

          firstInvalid.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
      }

      setGlobalAlert({
        type: "error",
        title: "Validation Error",
        message: "Please correct the highlighted errors before submitting.",
      });
      return;
    }

    const formData = buildDocumentGenerationFormData(values, selectedFiles);

    setIsSubmitting(true);
    setGlobalAlert(null);

    try {
      const result = await submitDocumentGenerationForm(formData);

      if (!result?.success) {
        throw new Error(
          result?.message || "The workflow reported that processing failed."
        );
      }

      // Reset inputs & files strictly after confirmed workflow success
      setValues(INITIAL_DOCUMENT_FORM_VALUES);
      setSelectedFiles([]);
      setErrors({});
      setGlobalAlert({
        type: "success",
        title: "Submission Successful!",
        message:
          "Your document generation request has been submitted successfully.",
      });
    } catch (error) {
      const errorMessage = extractSubmissionErrorMessage(error);
      setGlobalAlert({
        type: "error",
        title: "Submission Failed",
        message: errorMessage,
        isSubmissionFailure: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div id="document-generation-root">
      <div className="page-container">
        <div className="form-card">
          {/* Form Header */}
          <header className="form-header">
            <div className="header-badge">Legal &amp; Operations</div>
            <h1 className="form-title">Document Generation Form</h1>
            <p className="form-subtitle">
              Fill in the required details and upload client documents below to
              trigger automated document generation.
            </p>
          </header>

          {/* Global Alert Container */}
          <FormAlert
            ref={alertRef}
            alert={globalAlert}
            onClose={() => setGlobalAlert(null)}
          />

          {/* Main Document Form */}
          <form
            id="docGenForm"
            noValidate
            autoComplete="off"
            onSubmit={handleSubmit}
          >
            {/* Section 1: Basic & Letter Details */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">1</span>
                Letter &amp; Client Details
              </legend>

              <div className="form-grid">
                {/* 1. letter_date */}
                <div className="form-group">
                  <label htmlFor="letter_date" className="form-label required">
                    Letter Date
                  </label>
                  <input
                    type="text"
                    id="letter_date"
                    name="letter_date"
                    className={`form-control${errors.letter_date ? " is-invalid" : ""}`}
                    required
                    aria-required="true"
                    aria-invalid={errors.letter_date ? "true" : "false"}
                    aria-describedby="letter_date_error"
                    value={values.letter_date}
                    onChange={(e) => handleLetterDateChange(e.target.value)}
                  />
                  <span
                    id="letter_date_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.letter_date || ""}
                  </span>
                </div>

                {/* 2. client_person_name */}
                <div className="form-group">
                  <label
                    htmlFor="client_person_name"
                    className="form-label required"
                  >
                    Client Person Name
                  </label>
                  <input
                    type="text"
                    id="client_person_name"
                    name="client_person_name"
                    className={`form-control${errors.client_person_name ? " is-invalid" : ""}`}
                    placeholder="e.g. John Doe"
                    required
                    aria-required="true"
                    aria-invalid={errors.client_person_name ? "true" : "false"}
                    aria-describedby="client_person_name_error"
                    value={values.client_person_name}
                    onChange={(e) => handleClientNameChange(e.target.value)}
                  />
                  <span
                    id="client_person_name_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.client_person_name || ""}
                  </span>
                </div>

                {/* 3. proposed_company_name */}
                <div className="form-group full-width">
                  <label
                    htmlFor="proposed_company_name"
                    className="form-label required"
                  >
                    Proposed Company Name
                  </label>
                  <input
                    type="text"
                    id="proposed_company_name"
                    name="proposed_company_name"
                    className={`form-control${errors.proposed_company_name ? " is-invalid" : ""}`}
                    placeholder="e.g. Acme Innovations Pvt Ltd"
                    required
                    aria-required="true"
                    aria-invalid={
                      errors.proposed_company_name ? "true" : "false"
                    }
                    aria-describedby="proposed_company_name_error"
                    value={values.proposed_company_name}
                    onChange={(e) =>
                      handleProposedCompanyChange(e.target.value)
                    }
                  />
                  <span
                    id="proposed_company_name_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.proposed_company_name || ""}
                  </span>
                </div>
              </div>
            </fieldset>

            {/* Section 2: Entity Classification */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">2</span>
                Entity Classification
              </legend>

              <div className="form-grid">
                {/* 4. entity_status */}
                <div className="form-group">
                  <label htmlFor="entity_status" className="form-label required">
                    Entity Status
                  </label>
                  <div className="select-wrapper">
                    <select
                      id="entity_status"
                      name="entity_status"
                      className={`form-control${errors.entity_status ? " is-invalid" : ""}`}
                      required
                      aria-required="true"
                      aria-invalid={errors.entity_status ? "true" : "false"}
                      aria-describedby="entity_status_error"
                      value={values.entity_status}
                      onChange={(e) =>
                        handleEntityStatusChange(e.target.value as EntityStatus)
                      }
                    >
                      <option value="" disabled>
                        Select Entity Status
                      </option>
                      <option value="Incorporated">Incorporated</option>
                      <option value="Under Incorporation">
                        Under Incorporation
                      </option>
                    </select>
                  </div>
                  <span
                    id="entity_status_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.entity_status || ""}
                  </span>
                </div>

                {/* 5. entity_type */}
                <div className="form-group">
                  <label htmlFor="entity_type" className="form-label required">
                    Entity Type
                  </label>
                  <div className="select-wrapper">
                    <select
                      id="entity_type"
                      name="entity_type"
                      className={`form-control${errors.entity_type ? " is-invalid" : ""}`}
                      required
                      aria-required="true"
                      aria-invalid={errors.entity_type ? "true" : "false"}
                      aria-describedby="entity_type_error"
                      value={values.entity_type}
                      onChange={(e) =>
                        handleEntityTypeChange(e.target.value as EntityType)
                      }
                    >
                      <option value="" disabled>
                        Select Entity Type
                      </option>
                      <option value="Private Limited Company">
                        Private Limited Company
                      </option>
                      <option value="LLP">LLP</option>
                      <option value="Partnership">Partnership</option>
                      <option value="Proprietorship">Proprietorship</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <span
                    id="entity_type_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.entity_type || ""}
                  </span>
                </div>
              </div>
            </fieldset>

            {/* Section 3: Tenure & Agreement Dates */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">3</span>
                Tenure &amp; Commercials
              </legend>

              <div className="form-grid">
                {/* 6. tenure_period */}
                <div className="form-group">
                  <label htmlFor="tenure_period" className="form-label">
                    Tenure Period <span className="optional-tag">(Months)</span>
                  </label>
                  <input
                    type="number"
                    id="tenure_period"
                    name="tenure_period"
                    className={`form-control${errors.tenure_period ? " is-invalid" : ""}`}
                    placeholder="e.g. 11"
                    min={1}
                    step={1}
                    aria-invalid={errors.tenure_period ? "true" : "false"}
                    aria-describedby="tenure_period_error"
                    value={values.tenure_period}
                    onChange={(e) => handleTenurePeriodChange(e.target.value)}
                  />
                  <span
                    id="tenure_period_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.tenure_period || ""}
                  </span>
                </div>

                {/* 7. service_fee */}
                <div className="form-group">
                  <label htmlFor="service_fee" className="form-label required">
                    Service Fee
                  </label>
                  <input
                    ref={serviceFeeInputRef}
                    type="text"
                    id="service_fee"
                    name="service_fee"
                    className={`form-control${errors.service_fee ? " is-invalid" : ""}`}
                    placeholder="e.g. 10000"
                    required
                    aria-required="true"
                    aria-invalid={errors.service_fee ? "true" : "false"}
                    inputMode="decimal"
                    autoComplete="off"
                    aria-describedby="service_fee_error"
                    value={values.service_fee}
                    onChange={(e) =>
                      applyFormattedServiceFee(
                        e.target.value,
                        e.target.selectionStart ?? e.target.value.length
                      )
                    }
                    onKeyDown={handleServiceFeeKeyDown}
                    onPaste={handleServiceFeePaste}
                    onClick={handleServiceFeeClick}
                    onBlur={() => {
                      const err = validateServiceFee(values.service_fee);
                      setErrors((prev) => ({
                        ...prev,
                        service_fee: err || undefined,
                      }));
                    }}
                  />
                  <span
                    id="service_fee_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.service_fee || ""}
                  </span>
                </div>

                {/* 8. start_date */}
                <div className="form-group">
                  <label htmlFor="start_date" className="form-label">
                    Start Date <span className="optional-tag">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="start_date"
                    name="start_date"
                    className={`form-control${errors.start_date ? " is-invalid" : ""}`}
                    placeholder="DD-MM-YYYY"
                    aria-invalid={errors.start_date ? "true" : "false"}
                    aria-describedby="start_date_error"
                    value={values.start_date}
                    onChange={(e) => {
                      const nativeEvent = e.nativeEvent as InputEvent;
                      handleStartDateInput(
                        e.target.value,
                        nativeEvent?.inputType
                      );
                    }}
                    onBlur={handleStartDateBlur}
                  />
                  <span
                    id="start_date_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.start_date || ""}
                  </span>
                </div>

                {/* 9. end_date */}
                <div className="form-group">
                  <div className="label-with-toggle">
                    <label htmlFor="end_date" className="form-label">
                      End Date <span className="optional-tag">(Optional)</span>
                    </label>
                    <label
                      className="auto-calc-toggle"
                      title="Auto calculate End Date based on Tenure and Start Date"
                    >
                      <input
                        type="checkbox"
                        id="auto_calc_end_date"
                        name="auto_calc_end_date"
                        checked={values.auto_calc_end_date}
                        onChange={(e) =>
                          handleAutoCalcToggleChange(e.target.checked)
                        }
                      />
                      <span className="toggle-switch-track">
                        <span className="toggle-switch-thumb" />
                      </span>
                      <span>Auto</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    id="end_date"
                    name="end_date"
                    className={`form-control${errors.end_date ? " is-invalid" : ""}`}
                    placeholder="DD-MM-YYYY"
                    aria-invalid={errors.end_date ? "true" : "false"}
                    aria-describedby="end_date_error"
                    value={values.end_date}
                    onChange={(e) => {
                      const nativeEvent = e.nativeEvent as InputEvent;
                      handleEndDateInput(
                        e.target.value,
                        nativeEvent?.inputType
                      );
                    }}
                    onBlur={handleEndDateBlur}
                  />
                  <span
                    id="end_date_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.end_date || ""}
                  </span>
                </div>
              </div>
            </fieldset>

            {/* Section 4: Witnesses */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">4</span>
                Witness Information
              </legend>

              <div className="form-grid">
                {/* witness_1_name */}
                <div className="form-group">
                  <label htmlFor="witness_1_name" className="form-label">
                    Witness 1 Name{" "}
                    <span className="optional-tag">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="witness_1_name"
                    name="witness_1_name"
                    className="form-control"
                    placeholder="e.g. Jane Smith"
                    aria-describedby="witness_1_name_error"
                    value={values.witness_1_name}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        witness_1_name: e.target.value,
                      }))
                    }
                  />
                  <span
                    id="witness_1_name_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  />
                </div>

                {/* witness_2_name */}
                <div className="form-group">
                  <label htmlFor="witness_2_name" className="form-label">
                    Witness 2 Name{" "}
                    <span className="optional-tag">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="witness_2_name"
                    name="witness_2_name"
                    className="form-control"
                    placeholder="e.g. Robert Brown"
                    aria-describedby="witness_2_name_error"
                    value={values.witness_2_name}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        witness_2_name: e.target.value,
                      }))
                    }
                  />
                  <span
                    id="witness_2_name_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  />
                </div>
              </div>
            </fieldset>

            {/* Section 5: Licensor & Document Generation Preferences */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">5</span>
                Licensor &amp; Generation Options
              </legend>

              <div className="form-grid">
                {/* licensor_company_name */}
                <div className="form-group full-width">
                  <label
                    htmlFor="licensor_company_name"
                    className="form-label required"
                  >
                    Licensor Company Name
                  </label>
                  <div className="select-wrapper">
                    <select
                      id="licensor_company_name"
                      name="licensor_company_name"
                      className={`form-control${errors.licensor_company_name ? " is-invalid" : ""}`}
                      required
                      aria-required="true"
                      aria-invalid={
                        errors.licensor_company_name ? "true" : "false"
                      }
                      aria-describedby="licensor_company_name_error"
                      value={values.licensor_company_name}
                      onChange={(e) =>
                        handleLicensorCompanyChange(
                          e.target.value as LicensorCompany
                        )
                      }
                    >
                      <option value="" disabled>
                        Select Licensor Company
                      </option>
                      <option value="Ultraview Hospitality Pvt Ltd">
                        Ultraview Hospitality Pvt Ltd
                      </option>
                      <option value="True Work Lounge LLP">
                        True Work Lounge LLP
                      </option>
                      <option value="Asset Sense Private Limited">
                        Asset Sense Private Limited
                      </option>
                    </select>
                  </div>
                  <span
                    id="licensor_company_name_error"
                    className="error-text"
                    role="alert"
                    aria-live="polite"
                  >
                    {errors.licensor_company_name || ""}
                  </span>
                </div>

                {/* Documents to Generate Checkbox Group */}
                <DocumentSelection
                  genLeaveLicense={values.gen_leave_license}
                  genClientUndertaking={values.gen_client_undertaking}
                  genNoc={values.gen_noc}
                  error={errors.docs_to_generate}
                  onToggle={handleDocumentCheckboxChange}
                />
              </div>
            </fieldset>

            {/* Section 6: User Document Uploads */}
            <fieldset className="form-section">
              <legend className="section-title">
                <span className="section-number">6</span>
                Supporting Documents
              </legend>

              <SupportingDocumentUpload
                selectedFiles={selectedFiles}
                error={errors.user_documents}
                onAddFiles={handleFilesAdded}
                onRemoveFile={handleRemoveFile}
              />
            </fieldset>

            {/* Form Submission Actions */}
            <div className="form-actions">
              <button
                type="button"
                id="resetBtn"
                className="btn btn-secondary"
                disabled={isSubmitting}
                onClick={handleResetClick}
              >
                Reset Form
              </button>
              <button
                type="submit"
                id="submitBtn"
                className="btn btn-primary"
                disabled={isSubmitting}
              >
                <span
                  className="btn-spinner"
                  aria-hidden="true"
                  hidden={!isSubmitting}
                />
                <span className="btn-text">
                  {isSubmitting ? "Submitting..." : "Generate Documents"}
                </span>
              </button>
            </div>

            {/* Integration notice */}
            <div className="integration-footer">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <span>
                Submissions are securely transmitted via multipart{" "}
                <code>FormData</code> to the configured n8n Webhook.
              </span>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Document Generation Form?"
        description="Are you sure you want to clear the entire form and all selected files?"
        variant="warning"
        confirmLabel="Clear Form"
        onConfirm={confirmResetForm}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
