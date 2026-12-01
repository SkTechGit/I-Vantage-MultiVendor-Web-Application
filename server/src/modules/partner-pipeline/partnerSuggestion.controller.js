import { asyncHandler } from "../../utils/asyncHandler.js";
import * as partnerSuggestionService from "./partnerSuggestion.service.js";

export const createMine = asyncHandler(async (req, res) => {
  const data = await partnerSuggestionService.createMyPartnerSuggestion(req, req.body);
  res.status(201).json({ success: true, data });
});

export const listMine = asyncHandler(async (req, res) => {
  const data = await partnerSuggestionService.listMyPartnerSuggestions(req);
  res.status(200).json({ success: true, data });
});

export const listAdmin = asyncHandler(async (req, res) => {
  const result = await partnerSuggestionService.listPartnerSuggestionsAdmin(req.query);
  res.status(200).json({
    success: true,
    data: result.suggestions,
    pagination: result.pagination,
  });
});

export const updateAdminStatus = asyncHandler(async (req, res) => {
  const data = await partnerSuggestionService.updatePartnerSuggestionStatus(
    req.params.id,
    req.body,
    req
  );
  res.status(200).json({ success: true, data });
});

export const uploadAdminDocument = asyncHandler(async (req, res) => {
  const data = await partnerSuggestionService.uploadPartnerDocument(
    req.params.id,
    req.file,
    req.user,
    req
  );
  res.status(201).json({ success: true, data });
});

export const getAdminDocumentUrl = asyncHandler(async (req, res) => {
  const data = await partnerSuggestionService.getPartnerDocumentUrl(
    req.params.id,
    req.params.documentId
  );
  res.status(200).json({ success: true, data });
});
