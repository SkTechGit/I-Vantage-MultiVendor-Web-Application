import { Router } from "express";
import multer from "multer";
import ApiError from "../../utils/ApiError.js";
import { authenticate, authorize } from "../auth/auth.middleware.js";
import * as controller from "./team.controller.js";
import { TEAM_IMAGE_MAX_BYTES, TEAM_IMAGE_MIME_TYPES } from "./team.validation.js";

const publicRouter = Router();
const adminRouter = Router();
const superAdminOnly = [authenticate, authorize(["super_admin"])];

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: TEAM_IMAGE_MAX_BYTES,
    files: 1,
    fields: 5,
    fieldSize: 1024 * 10,
  },
  fileFilter: (_req, file, callback) => {
    if (!TEAM_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return callback(new ApiError(415, "Only JPG, PNG, and WebP photographs are accepted.", "UNSUPPORTED_TEAM_IMAGE_TYPE"));
    }
    callback(null, true);
  },
});

function handlePhotoUpload(req, res, next) {
  photoUpload.single("photo")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(new ApiError(413, "Profile photographs must be 5 MB or smaller.", "TEAM_IMAGE_TOO_LARGE"));
      }
      return next(new ApiError(400, error.message || "Invalid profile photo upload.", "INVALID_TEAM_IMAGE_UPLOAD"));
    }
    return next(error);
  });
}

publicRouter.get("/", controller.listPublic);
publicRouter.get("/:slug", controller.getPublicBySlug);

adminRouter.use(...superAdminOnly);
adminRouter.get("/", controller.listAdmin);
adminRouter.post("/", controller.createAdmin);
adminRouter.patch("/reorder", controller.reorderAdmin);
adminRouter.get("/:id", controller.getAdminById);
adminRouter.patch("/:id", controller.updateAdmin);
adminRouter.delete("/:id", controller.deleteAdmin);
adminRouter.post("/:id/image", handlePhotoUpload, controller.uploadImageAdmin);
adminRouter.post("/:id/publish", controller.publishAdmin);
adminRouter.post("/:id/unpublish", controller.unpublishAdmin);
adminRouter.post("/:id/archive", controller.archiveAdmin);
adminRouter.post("/:id/restore", controller.restoreAdmin);

export { adminRouter as teamAdminRouter };
export default publicRouter;
