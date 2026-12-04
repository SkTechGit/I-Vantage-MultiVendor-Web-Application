import { Router } from "express";
import multer from "multer";
import ApiError from "../../utils/ApiError.js";
import { authRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import { authenticate, authorize } from "../auth/auth.middleware.js";
import { submitDocumentGeneration } from "./documentGeneration.controller.js";
import {
  MAX_FILE_COUNT,
  MAX_SINGLE_FILE_BYTES,
  MAX_SINGLE_FILE_MB,
} from "./documentGeneration.validation.js";

const router = Router();
const superAdminOnly = [authenticate, authorize(["super_admin"])];
const docGenLimiter = authRateLimiter(30, 15 * 60 * 1000, "document_generation");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: MAX_FILE_COUNT,
    fileSize: MAX_SINGLE_FILE_BYTES,
    fieldSize: 2 * 1024 * 1024,
  },
});

function handleDocumentUpload(req, res, next) {
  const middleware = upload.array("user_documents", MAX_FILE_COUNT);
  middleware(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(
          new ApiError(
            400,
            `One or more files exceed the maximum allowed size of ${MAX_SINGLE_FILE_MB} MB per file.`
          )
        );
      }
      if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_TOO_MANY_FILES") {
        return next(
          new ApiError(
            400,
            `You can upload at most ${MAX_FILE_COUNT} supporting documents per request.`
          )
        );
      }
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        return next(
          new ApiError(
            400,
            "Supporting documents must be uploaded under the 'user_documents' field."
          )
        );
      }
      return next(new ApiError(400, err.message || "Invalid file upload request."));
    }
    return next(err);
  });
}

router.post(
  "/submit",
  docGenLimiter,
  ...superAdminOnly,
  handleDocumentUpload,
  submitDocumentGeneration
);

export default router;
