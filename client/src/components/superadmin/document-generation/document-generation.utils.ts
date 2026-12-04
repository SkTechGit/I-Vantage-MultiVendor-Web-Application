import { DocumentGenerationFormValues } from "./document-generation.types";

export const DOC_GEN_CONFIG = {
  maxSingleFileMB: 15,
  maxTotalFileMB: 50,
  maxFiles: 25,
  allowedExtensions: ["pdf", "doc", "docx", "jpg", "jpeg", "png"] as const,
  allowedMimeTypes: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
  ] as const,
} as const;

export const MAX_SINGLE_FILE_BYTES = DOC_GEN_CONFIG.maxSingleFileMB * 1024 * 1024;
export const MAX_TOTAL_FILE_BYTES = DOC_GEN_CONFIG.maxTotalFileMB * 1024 * 1024;

export const INITIAL_DOCUMENT_FORM_VALUES: DocumentGenerationFormValues = {
  letter_date: "",
  client_person_name: "",
  proposed_company_name: "",
  entity_status: "",
  entity_type: "",
  tenure_period: "",
  service_fee: "",
  start_date: "",
  end_date: "",
  auto_calc_end_date: true,
  witness_1_name: "",
  witness_2_name: "",
  licensor_company_name: "",
  gen_leave_license: false,
  gen_client_undertaking: false,
  gen_noc: false,
};

/**
 * Format bytes into a readable size.
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) {
    return "0 Bytes";
  }

  const k = 1024;
  const dm = Math.max(0, decimals);
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Extract file extension.
 */
export function getFileExtension(filename: string): string {
  const parts = filename.split(".");
  return parts.length > 1 ? (parts.pop() || "").toLowerCase() : "";
}

/**
 * Determine the file badge class.
 */
export function getBadgeClass(ext: string): string {
  if (ext === "pdf") return "badge-pdf";
  if (ext === "doc" || ext === "docx") return "badge-doc";
  if (["jpg", "jpeg", "png"].includes(ext)) return "badge-img";
  return "";
}

/**
 * Validate file extension and single file size limit.
 */
export function validateFile(file: File): string | null {
  const ext = getFileExtension(file.name);

  if (!(DOC_GEN_CONFIG.allowedExtensions as readonly string[]).includes(ext)) {
    return (
      `File "${file.name}" has an unsupported format ` +
      `(.${ext || "unknown"}). Allowed formats: ` +
      `${DOC_GEN_CONFIG.allowedExtensions.join(", ").toUpperCase()}.`
    );
  }

  if (file.size > MAX_SINGLE_FILE_BYTES) {
    return (
      `File "${file.name}" exceeds the maximum allowed size of ` +
      `${DOC_GEN_CONFIG.maxSingleFileMB} MB. Actual size: ${formatBytes(file.size)}.`
    );
  }

  return null;
}

/**
 * Validate that a string matches DD/MM/YYYY or DD-MM-YYYY and is a valid calendar date
 * without Date object timezone conversions.
 */
export function isValidDateString(dateStr: string): boolean {
  if (!dateStr || typeof dateStr !== "string") {
    return false;
  }

  const trimmed = dateStr.trim();
  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (!match) {
    return false;
  }

  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);

  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return false;
  }

  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonths = [
    0,
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  return day <= daysInMonths[month];
}

/**
 * Normalize a date string into DD-MM-YYYY without Date object timezone shifts.
 * Supports DD/MM/YYYY, DD-MM-YYYY, and YYYY-MM-DD.
 */
export function toDdMmYyyyDateString(dateStr: string): string {
  if (!dateStr || typeof dateStr !== "string") {
    return "";
  }

  const trimmed = dateStr.trim();
  if (!trimmed) {
    return "";
  }

  const dmyMatch = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return `${dmyMatch[1]}-${dmyMatch[2]}-${dmyMatch[3]}`;
  }

  const ymdMatch = /^(\d{4})[/-](\d{2})[/-](\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    return `${ymdMatch[3]}-${ymdMatch[2]}-${ymdMatch[1]}`;
  }

  return trimmed;
}

export function toIsoDateString(dateStr: string): string {
  return toDdMmYyyyDateString(dateStr);
}

/**
 * Convert DD/MM/YYYY or DD-MM-YYYY into YYYYMMDD comparable string.
 */
export function dateToComparable(dateStr: string): string {
  if (!dateStr || typeof dateStr !== "string") {
    return "";
  }

  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(dateStr.trim());
  if (!match) {
    return "";
  }

  return `${match[3]}${match[2]}${match[1]}`;
}

/**
 * Get today's local date as a normalized DD-MM-YYYY string.
 */
export function getTodayDateString(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());

  return `${day}-${month}-${year}`;
}

/**
 * Add tenure months to a DD-MM-YYYY date string with month-end pinning
 * (e.g., 31-01 + 1 month -> 28-02 or 29-02 in a leap year).
 */
export function addMonthsToDateString(dateStr: string, monthsToAdd: number): string {
  if (!dateStr || typeof dateStr !== "string") {
    return "";
  }

  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(dateStr.trim());
  if (!match) {
    return "";
  }

  const startDay = Number.parseInt(match[1], 10);
  const startMonth = Number.parseInt(match[2], 10);
  const startYear = Number.parseInt(match[3], 10);

  if (!Number.isFinite(monthsToAdd) || monthsToAdd <= 0) {
    return "";
  }

  const totalMonths = startMonth - 1 + monthsToAdd;
  const newYear = startYear + Math.floor(totalMonths / 12);
  const newMonth = (totalMonths % 12) + 1;

  const isLeapYear =
    (newYear % 4 === 0 && newYear % 100 !== 0) || newYear % 400 === 0;
  const daysInMonths = [
    0,
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  const targetDay = Math.min(startDay, daysInMonths[newMonth]);
  const formattedDay = String(targetDay).padStart(2, "0");
  const formattedMonth = String(newMonth).padStart(2, "0");

  return `${formattedDay}-${formattedMonth}-${newYear}`;
}

/**
 * Mask date input during typing without creating Date objects.
 */
export function maskDateInput(value: string, inputType?: string): string {
  if (inputType && inputType.startsWith("delete")) {
    return value;
  }

  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return "";
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 8)}`;
}

/**
 * Normalize date input on blur (slashes/dots -> hyphen, 8-digit string -> DD-MM-YYYY).
 */
export function normalizeDateOnBlur(value: string): string {
  let val = value.trim();
  if (!val) return "";
  val = val.replace(/[./]/g, "-");
  if (/^\d{8}$/.test(val)) {
    val = `${val.slice(0, 2)}-${val.slice(2, 4)}-${val.slice(4, 8)}`;
  }
  return val;
}

/**
 * Format a raw numeric string into INR display notation (e.g. "Rs. 10,000/-").
 */
export function formatInrDisplay(rawVal: string | number | null | undefined): string {
  if (rawVal === null || rawVal === undefined || rawVal === "") {
    return "";
  }

  let str = String(rawVal).trim();
  if (str.startsWith("Rs.")) {
    str = str.replace(/^Rs\.\s*/, "");
  }
  str = str.replace(/\/-?$/, "").replace(/-$/, "");

  let cleaned = "";
  let hasDot = false;
  let decimalCount = 0;

  for (const char of str) {
    if (/\d/.test(char)) {
      if (hasDot) {
        if (decimalCount < 2) {
          cleaned += char;
          decimalCount++;
        }
      } else {
        cleaned += char;
      }
    } else if (char === "." && !hasDot) {
      hasDot = true;
      cleaned += ".";
    }
  }

  if (!cleaned) {
    return "";
  }

  const parts = cleaned.split(".");
  let integerPart = parts[0];
  const hasDecimal = parts.length > 1;
  const decimalPart = hasDecimal ? parts[1] : null;

  if (integerPart.length > 1) {
    integerPart = integerPart.replace(/^0+/, "") || "0";
  } else if (!integerPart && hasDecimal) {
    integerPart = "0";
  }

  let formattedInt = "";
  if (integerPart) {
    const num = Number(integerPart);
    formattedInt = new Intl.NumberFormat("en-IN").format(num);
  }

  let result = `Rs. ${formattedInt}`;
  if (hasDecimal) {
    result += `.${decimalPart}`;
  }
  result += "/-";

  return result;
}

/**
 * Compute formatted INR display value and preserved cursor offset.
 */
export function computeFormattedServiceFeeWithCursor(
  rawValue: string,
  cursorPos: number
): { formatted: string; cursorPos: number } {
  let charsBeforeCursor = 0;
  const prefixLen = rawValue.startsWith("Rs. ")
    ? 4
    : rawValue.startsWith("Rs.")
      ? 3
      : 0;

  for (let i = 0; i < cursorPos; i++) {
    if (i < prefixLen) continue;
    if (/[\d.]/.test(rawValue[i])) {
      charsBeforeCursor++;
    }
  }

  const formatted = formatInrDisplay(rawValue);
  if (!formatted) {
    return { formatted: "", cursorPos: 0 };
  }

  const outPrefixLen = formatted.startsWith("Rs. ") ? 4 : 3;
  let targetCursorPos = outPrefixLen;
  let counted = 0;

  for (let i = outPrefixLen; i < formatted.length - 2; i++) {
    if (/[\d.]/.test(formatted[i])) {
      counted++;
      if (counted === charsBeforeCursor) {
        targetCursorPos = i + 1;
        break;
      }
    }
  }

  if (charsBeforeCursor === 0) {
    targetCursorPos = outPrefixLen;
  } else if (counted < charsBeforeCursor) {
    targetCursorPos = formatted.length - 2;
  }

  return { formatted, cursorPos: targetCursorPos };
}

/**
 * Extract raw numeric value from formatted INR string (e.g. "Rs. 10,000/-" -> 10000).
 */
export function getRawNumericValue(formattedStr: string): number | null {
  if (!formattedStr || typeof formattedStr !== "string") {
    return null;
  }

  let str = formattedStr.trim();
  if (str.startsWith("Rs.")) {
    str = str.replace(/^Rs\.\s*/, "");
  }
  str = str.replace(/\/-?$/, "").replace(/-$/, "");

  const isNegative = str.includes("-");
  str = str.replace(/[^\d.]/g, "");
  if (!str) {
    return null;
  }

  const num = Number.parseFloat(str);
  if (!Number.isFinite(num)) {
    return null;
  }

  return isNegative ? -num : num;
}

const ONES_WORDS = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS_WORDS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES_WORDS[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit ? `${TENS_WORDS[ten]} ${ONES_WORDS[unit]}` : TENS_WORDS[ten];
}

function threeDigitsToWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];

  if (hundred > 0) parts.push(`${ONES_WORDS[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(" ");
}

function convertIntegerToIndianWords(n: number): string {
  if (n === 0) return "Zero";

  const parts: string[] = [];
  const crores = Math.floor(n / 10000000);
  n %= 10000000;
  const lakhs = Math.floor(n / 100000);
  n %= 100000;
  const thousands = Math.floor(n / 1000);
  n %= 1000;
  const hundreds = n;

  if (crores > 0) parts.push(`${convertIntegerToIndianWords(crores)} Crore`);
  if (lakhs > 0) parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${twoDigitsToWords(thousands)} Thousand`);
  if (hundreds > 0) parts.push(threeDigitsToWords(hundreds));

  return parts.join(" ");
}

/**
 * Convert numeric or formatted INR amount into Indian currency words.
 * E.g., "Rs. 10,000/-" -> "Ten Thousand Rupees Only"
 */
export function convertAmountToIndianWords(
  amount: string | number | null | undefined
): string {
  if (amount === null || amount === undefined || amount === "") {
    return "";
  }

  let str = String(amount).trim();
  if (str.startsWith("Rs.")) {
    str = str.replace(/^Rs\.\s*/, "");
  }
  str = str.replace(/\/-?$/, "").replace(/-$/, "").replace(/,/g, "").trim();

  if (!str) {
    return "";
  }

  const parts = str.split(".");
  const intStr = parts[0] || "0";
  const decStr = parts.length > 1 ? parts[1].slice(0, 2) : "";

  const intNum = Number.parseInt(intStr, 10);
  if (!Number.isFinite(intNum)) {
    return "";
  }

  let paiseNum = 0;
  if (decStr) {
    const paddedDec = decStr.length === 1 ? `${decStr}0` : decStr;
    paiseNum = Number.parseInt(paddedDec, 10);
  }

  if (intNum === 0 && paiseNum === 0) {
    return "Zero Rupees Only";
  }

  const resultParts: string[] = [];
  if (intNum > 0) {
    const rupeesWords = convertIntegerToIndianWords(intNum);
    const rupeeUnit = intNum === 1 ? "Rupee" : "Rupees";
    resultParts.push(`${rupeesWords} ${rupeeUnit}`);
  }

  if (paiseNum > 0) {
    const paiseWords = convertIntegerToIndianWords(paiseNum);
    const paiseUnit = paiseNum === 1 ? "Paisa" : "Paise";
    if (resultParts.length > 0) {
      resultParts.push(`and ${paiseWords} ${paiseUnit}`);
    } else {
      resultParts.push(`${paiseWords} ${paiseUnit}`);
    }
  }

  return `${resultParts.join(" ")} Only`;
}

/**
 * Build outgoing FormData strictly matching the original 17-part payload contract & field order.
 * Notice `auto_calc_end_date` is intentionally excluded.
 */
export function buildDocumentGenerationFormData(
  values: DocumentGenerationFormValues,
  selectedFiles: File[]
): FormData {
  const formData = new FormData();

  const rawLetterDate = values.letter_date.trim();
  const rawStartDate = values.start_date.trim();
  const rawEndDate = values.end_date.trim();
  const rawTenure = values.tenure_period.trim();

  const startDate = rawStartDate ? toDdMmYyyyDateString(rawStartDate) : "";
  const endDate = rawEndDate ? toDdMmYyyyDateString(rawEndDate) : "";

  const displayServiceFee = values.service_fee.trim();
  const serviceFeeWord = convertAmountToIndianWords(displayServiceFee);

  formData.append("letter_date", rawLetterDate);
  formData.append("client_person_name", values.client_person_name.trim());
  formData.append("proposed_company_name", values.proposed_company_name.trim());
  formData.append("entity_status", values.entity_status);
  formData.append("entity_type", values.entity_type);
  formData.append("tenure_period", rawTenure);
  formData.append("service_fee", displayServiceFee);
  formData.append("service_fee_word", serviceFeeWord);
  formData.append("start_date", startDate);
  formData.append("end_date", endDate);
  formData.append("witness_1_name", values.witness_1_name.trim());
  formData.append("witness_2_name", values.witness_2_name.trim());
  formData.append("licensor_company_name", values.licensor_company_name);
  formData.append("gen_leave_license", values.gen_leave_license ? "Yes" : "No");
  formData.append(
    "gen_client_undertaking",
    values.gen_client_undertaking ? "Yes" : "No"
  );
  formData.append("gen_noc", values.gen_noc ? "Yes" : "No");

  selectedFiles.forEach((file) => {
    formData.append("user_documents", file, file.name);
  });

  return formData;
}
