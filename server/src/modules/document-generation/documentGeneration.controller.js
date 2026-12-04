import asyncHandler from "../../utils/asyncHandler.js";
import * as documentGenerationService from "./documentGeneration.service.js";

export const submitDocumentGeneration = asyncHandler(async (req, res) => {
  const result = await documentGenerationService.submitDocumentGeneration(
    req.body,
    req.files,
    req.user,
    req
  );

  res.status(200).json({
    success: true,
    message: "Your document generation request has been submitted successfully.",
    data: result,
  });
});
