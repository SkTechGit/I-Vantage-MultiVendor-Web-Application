import multer from "multer";

const storage = multer.memoryStorage();

const ALLOWED_DOCUMENT_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/**
 * Magic-byte signature verification for private consultant documents (F-13).
 */
export function hasValidDocumentSignature(buffer, mimetype) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  // PDF: %PDF
  if (mimetype === "application/pdf") {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  }
  // JPEG: FF D8 FF
  if (mimetype === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  // PNG: 89 50 4E 47
  if (mimetype === "image/png") {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  // WEBP: RIFF....WEBP
  if (mimetype === "image/webp" && buffer.length >= 12) {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB images
  },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype || file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"), false);
    }
  },
});

export const uploadDocument = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB private KYC/agreement docs
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && ALLOWED_DOCUMENT_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, JPG, PNG, or WEBP documents are allowed."), false);
    }
  },
});

export default upload;
