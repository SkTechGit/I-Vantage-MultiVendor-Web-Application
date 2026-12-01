import cloudinary from "../config/cloudinary.config.js";
import streamifier from "streamifier";
import { hasValidDocumentSignature } from "../middlewares/upload.middleware.js";

export const uploadImage = (file, folder = "uploads", options = {}) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "auto",
        ...options,
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary Upload Error:", error);
          return reject(error);
        }

        resolve(result);
      }
    );

    streamifier.createReadStream(file.buffer).pipe(uploadStream);
  });
};

export const uploadPrivateDocument = (file, folder = "ivc-private-docs") => {
  return new Promise((resolve, reject) => {
    if (!file || !hasValidDocumentSignature(file.buffer, file.mimetype)) {
      return reject(new Error("Invalid or spoofed private document signature."));
    }

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        type: "authenticated", // Never publicly listable or anonymous CDN access (F-13)
        resource_type: file.mimetype === "application/pdf" ? "raw" : "image",
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary Private Doc Upload Error:", error);
          return reject(error);
        }
        resolve(result);
      }
    );

    streamifier.createReadStream(file.buffer).pipe(uploadStream);
  });
};

export const getSignedPrivateDocUrl = (
  publicId,
  resourceType = "image",
  expiresInSeconds = 300,
  format = ""
) => {
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const resolvedFormat = format || (resourceType === "raw" ? "pdf" : "");
  return cloudinary.utils.private_download_url(publicId, resolvedFormat, {
    resource_type: resourceType,
    type: "authenticated",
    expires_at: expiresAt,
  });
};

export const deletePrivateDocument = (publicId, resourceType = "raw") =>
  cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: "authenticated",
  });

export const deleteImage = async (publicId) => {
  return cloudinary.uploader.destroy(publicId);
};
