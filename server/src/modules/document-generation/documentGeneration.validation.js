import { z } from "zod";
import path from "path";
import ApiError from "../../utils/ApiError.js";

export const ENTITY_STATUS_OPTIONS = [
  "Incorporated",
  "Under Incorporation",
];

export const ENTITY_TYPE_OPTIONS = [
  "Private Limited Company",
  "LLP",
  "Partnership",
  "Proprietorship",
  "Other",
];

export const LICENSOR_COMPANY_OPTIONS = [
  "Ultraview Hospitality Pvt Ltd",
  "True Work Lounge LLP",
  "Asset Sense Private Limited",
];

export const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx", "jpg", "jpeg", "png"];

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
]);

export const MAX_SINGLE_FILE_MB = 15;
export const MAX_TOTAL_FILE_MB = 50;
export const MAX_SINGLE_FILE_BYTES = MAX_SINGLE_FILE_MB * 1024 * 1024;
export const MAX_TOTAL_FILE_BYTES = MAX_TOTAL_FILE_MB * 1024 * 1024;
export const MAX_FILE_COUNT = 25;

export function isValidDateString(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return false;
  const trimmed = dateStr.trim();
  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (!match) return false;

  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);

  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return false;
  }

  const isLeapYear =
    (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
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

export function toDdMmYyyyDateString(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return "";
  const trimmed = dateStr.trim();
  if (!trimmed) return "";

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

export function dateToComparable(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return "";
  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(dateStr.trim());
  if (!match) return "";
  return `${match[3]}${match[2]}${match[1]}`;
}

export function getRawNumericValue(formattedStr) {
  if (!formattedStr || typeof formattedStr !== "string") return null;
  let str = formattedStr.trim();
  if (str.startsWith("Rs.")) {
    str = str.replace(/^Rs\.\s*/, "");
  }
  str = str.replace(/\/-?$/, "").replace(/-$/, "");

  const isNegative = str.includes("-");
  str = str.replace(/[^\d.]/g, "");
  if (!str) return null;

  const num = Number.parseFloat(str);
  if (!Number.isFinite(num)) return null;
  return isNegative ? -num : num;
}

function hasAtMostTwoDecimals(formattedStr) {
  let numOnly = String(formattedStr || "").trim();
  if (numOnly.startsWith("Rs.")) {
    numOnly = numOnly.replace(/^Rs\.\s*/, "");
  }
  numOnly = numOnly.replace(/\/-?$/, "").replace(/-$/, "").replace(/,/g, "").trim();
  const dotIdx = numOnly.indexOf(".");
  return dotIdx === -1 || numOnly.slice(dotIdx + 1).length <= 2;
}

const ONES_WORDS = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS_WORDS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
];

function twoDigitsToWords(n) {
  if (n < 20) return ONES_WORDS[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit ? `${TENS_WORDS[ten]} ${ONES_WORDS[unit]}` : TENS_WORDS[ten];
}

function threeDigitsToWords(n) {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts = [];
  if (hundred > 0) parts.push(`${ONES_WORDS[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(" ");
}

function convertIntegerToIndianWords(n) {
  if (n === 0) return "Zero";
  const parts = [];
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

export function convertAmountToIndianWords(amount) {
  if (amount === null || amount === undefined || amount === "") return "";
  let str = String(amount).trim();
  if (str.startsWith("Rs.")) {
    str = str.replace(/^Rs\.\s*/, "");
  }
  str = str.replace(/\/-?$/, "").replace(/-$/, "").replace(/,/g, "").trim();
  if (!str) return "";

  const parts = str.split(".");
  const intStr = parts[0] || "0";
  const decStr = parts.length > 1 ? parts[1].slice(0, 2) : "";

  const intNum = Number.parseInt(intStr, 10);
  if (!Number.isFinite(intNum)) return "";

  let paiseNum = 0;
  if (decStr) {
    const paddedDec = decStr.length === 1 ? `${decStr}0` : decStr;
    paiseNum = Number.parseInt(paddedDec, 10);
  }

  if (intNum === 0 && paiseNum === 0) return "Zero Rupees Only";

  const resultParts = [];
  if (intNum > 0) {
    const rupeeUnit = intNum === 1 ? "Rupee" : "Rupees";
    resultParts.push(`${convertIntegerToIndianWords(intNum)} ${rupeeUnit}`);
  }
  if (paiseNum > 0) {
    const paiseUnit = paiseNum === 1 ? "Paisa" : "Paise";
    const paiseText = `${convertIntegerToIndianWords(paiseNum)} ${paiseUnit}`;
    resultParts.push(resultParts.length > 0 ? `and ${paiseText}` : paiseText);
  }
  return `${resultParts.join(" ")} Only`;
}

const optionalTrimmedString = (maxLen = 300) =>
  z.preprocess(
    (val) => (val === undefined || val === null ? "" : String(val).trim()),
    z.string().max(maxLen)
  );

const yesNoSchema = z.enum(["Yes", "No"], {
  error: "Value must be 'Yes' or 'No'.",
});

export const documentGenerationSchema = z
  .object({
    letter_date: z
      .string({ error: "Letter date is required." })
      .trim()
      .min(1, "Letter date is required.")
      .max(100, "Letter date cannot exceed 100 characters."),
    client_person_name: z
      .string({ error: "Client person name is required." })
      .trim()
      .min(1, "Client person name is required.")
      .max(200, "Client person name cannot exceed 200 characters."),
    proposed_company_name: z
      .string({ error: "Proposed company name is required." })
      .trim()
      .min(1, "Proposed company name is required.")
      .max(250, "Proposed company name cannot exceed 250 characters."),
    entity_status: z.enum(ENTITY_STATUS_OPTIONS, {
      error: "Please select a valid entity status.",
    }),
    entity_type: z.enum(ENTITY_TYPE_OPTIONS, {
      error: "Please select a valid entity type.",
    }),
    tenure_period: optionalTrimmedString(20).refine(
      (val) => val === "" || (Number.isFinite(Number(val)) && Number(val) > 0),
      { message: "Tenure period must be a positive number." }
    ),
    service_fee: z
      .string({ error: "Service fee is required." })
      .trim()
      .min(1, "Service fee is required.")
      .max(60, "Service fee value is too long.")
      .refine(
        (val) => {
          const raw = getRawNumericValue(val);
          return raw !== null && !Number.isNaN(raw) && raw > 0;
        },
        { message: "Please enter a valid positive service fee amount." }
      )
      .refine((val) => hasAtMostTwoDecimals(val), {
        message: "Service fee cannot have more than 2 decimal places.",
      }),
    service_fee_word: optionalTrimmedString(300),
    start_date: optionalTrimmedString(20)
      .refine((val) => val === "" || isValidDateString(val), {
        message: "Please enter a valid start date (DD-MM-YYYY).",
      })
      .transform((val) => (val ? toDdMmYyyyDateString(val) : "")),
    end_date: optionalTrimmedString(20)
      .refine((val) => val === "" || isValidDateString(val), {
        message: "Please enter a valid end date (DD-MM-YYYY).",
      })
      .transform((val) => (val ? toDdMmYyyyDateString(val) : "")),
    witness_1_name: optionalTrimmedString(200),
    witness_2_name: optionalTrimmedString(200),
    licensor_company_name: z.enum(LICENSOR_COMPANY_OPTIONS, {
      error: "Please select a valid licensor company.",
    }),
    gen_leave_license: yesNoSchema,
    gen_client_undertaking: yesNoSchema,
    gen_noc: yesNoSchema,
  })
  .strip()
  .superRefine((data, ctx) => {
    if (data.start_date && data.end_date) {
      if (dateToComparable(data.end_date) < dateToComparable(data.start_date)) {
        ctx.addIssue({
          code: "custom",
          path: ["end_date"],
          message: "End date cannot be earlier than start date.",
        });
      }
    }

    const hasDocumentSelection =
      data.gen_leave_license === "Yes" ||
      data.gen_client_undertaking === "Yes" ||
      data.gen_noc === "Yes";

    if (!hasDocumentSelection) {
      ctx.addIssue({
        code: "custom",
        path: ["gen_leave_license"],
        message: "Please select at least one document to generate.",
      });
    }
  })
  .transform((data) => ({
    ...data,
    service_fee_word:
      data.service_fee_word || convertAmountToIndianWords(data.service_fee),
  }));

export function getFileExtension(filename) {
  const parts = String(filename || "").split(".");
  return parts.length > 1 ? parts.pop().toLowerCase() : "";
}

export function sanitizeFilename(originalname, fallbackIndex = 0) {
  const base = path.basename(String(originalname || "")).replace(/\0/g, "").trim();
  if (!base || base === "." || base === "..") {
    return `document_${fallbackIndex + 1}`;
  }
  return base;
}

export function hasValidDocumentFileSignature(buffer, ext, mimetype) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;

  if (ext === "pdf" || mimetype === "application/pdf") {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  }

  if (ext === "jpg" || ext === "jpeg" || mimetype === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (ext === "png" || mimetype === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (
    ext === "docx" ||
    mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
    );
  }

  if (ext === "doc" || mimetype === "application/msword") {
    const isOle2 =
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;
    const isRtf = buffer.subarray(0, 5).toString("ascii") === "{\\rtf";
    const isZipDoc = buffer[0] === 0x50 && buffer[1] === 0x4b;
    return isOle2 || isRtf || isZipDoc;
  }

  return false;
}

export function validateUploadedDocuments(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, "At least one supporting document must be uploaded.");
  }

  if (files.length > MAX_FILE_COUNT) {
    throw new ApiError(
      400,
      `You can upload at most ${MAX_FILE_COUNT} supporting documents per request.`
    );
  }

  let totalBytes = 0;
  const validatedFiles = files.map((file, index) => {
    const safeName = sanitizeFilename(file?.originalname, index);
    const ext = getFileExtension(safeName);
    const mime = String(file?.mimetype || "").toLowerCase();
    const size = Number(file?.size ?? file?.buffer?.length ?? 0);

    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      throw new ApiError(
        400,
        `File "${safeName}" has an unsupported format (.${ext || "unknown"}). Allowed formats: ${ALLOWED_EXTENSIONS.join(", ").toUpperCase()}.`
      );
    }

    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new ApiError(
        400,
        `File "${safeName}" has an unsupported MIME type (${mime || "unknown"}).`
      );
    }

    if (size <= 0) {
      throw new ApiError(400, `File "${safeName}" cannot be empty.`);
    }

    if (size > MAX_SINGLE_FILE_BYTES) {
      throw new ApiError(
        400,
        `File "${safeName}" exceeds the maximum allowed size of ${MAX_SINGLE_FILE_MB} MB.`
      );
    }

    if (!hasValidDocumentFileSignature(file.buffer, ext, mime)) {
      throw new ApiError(
        400,
        `File "${safeName}" failed security signature verification for type .${ext}.`
      );
    }

    totalBytes += size;
    if (totalBytes > MAX_TOTAL_FILE_BYTES) {
      throw new ApiError(
        400,
        `Total upload size exceeds the allowed limit of ${MAX_TOTAL_FILE_MB} MB.`
      );
    }

    return {
      safeName,
      ext,
      mimetype: mime,
      size,
      buffer: file.buffer,
    };
  });

  return { files: validatedFiles, totalBytes };
}
