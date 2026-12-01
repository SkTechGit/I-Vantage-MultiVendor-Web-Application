import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createPropertySchema,
  updatePropertyAdminSchema,
  updatePropertyConsultantSchema,
  assignPropertySchema,
  listPropertyQuerySchema,
} from "./property.validation.js";
import * as propertyService from "./property.service.js";
import { scopedToConsultant } from "../../utils/scopedQuery.js";

/* -------------------------------------------------------------------------- */
/*                                Admin Controllers                           */
/* -------------------------------------------------------------------------- */

export const getAdminProperties = asyncHandler(async (req, res) => {
  const query = listPropertyQuerySchema.parse(req.query);
  const result = await propertyService.getAdminProperties(query);
  return res.status(200).json({
    success: true,
    data: result,
    message: "Properties fetched successfully",
  });
});

export const getAdminPropertyById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const property = await propertyService.getAdminPropertyById(id);
  return res.status(200).json({
    success: true,
    data: property,
    message: "Property details fetched successfully",
  });
});

export const createAdminProperty = asyncHandler(async (req, res) => {
  const data = createPropertySchema.parse(req.body);
  const property = await propertyService.createProperty(data, req.user, req);
  return res.status(201).json({
    success: true,
    data: property,
    message: "Property created successfully",
  });
});

export const updateAdminProperty = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const data = updatePropertyAdminSchema.parse(req.body);
  const property = await propertyService.updatePropertyAdmin(id, data, req.user, req);
  return res.status(200).json({
    success: true,
    data: property,
    message: "Property updated successfully",
  });
});

export const deleteAdminProperty = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await propertyService.deletePropertyAdmin(id, req.user, req);
  return res.status(200).json({
    success: true,
    data: result,
    message: "Property archived successfully",
  });
});

export const assignAdminProperty = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const payload = assignPropertySchema.parse(req.body);
  const property = await propertyService.assignProperty(
    id,
    payload.consultantId || null,
    req.user,
    payload.reason || "",
    { capacityWarningAcknowledged: payload.capacityWarningAcknowledged },
    req
  );
  return res.status(200).json({
    success: true,
    data: property,
    message: "Property consultant assigned successfully",
  });
});

export const getAdminAllocationMatrix = asyncHandler(async (req, res) => {
  const matrix = await propertyService.getConsultantAllocationMatrix();
  return res.status(200).json({
    success: true,
    data: matrix,
    message: "Consultant allocation matrix fetched successfully",
  });
});

/* -------------------------------------------------------------------------- */
/*                            Consultant Controllers                          */
/* -------------------------------------------------------------------------- */

export const getConsultantProperties = asyncHandler(async (req, res) => {
  scopedToConsultant(req);
  const page = Math.max(1, parseInt(req.query.page || "1", 10));
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit || "20", 10)));
  const search = req.query.search || "";

  const result = await propertyService.getConsultantProperties(req.user._id, { page, limit, search });
  return res.status(200).json({
    success: true,
    data: result,
    message: "Consultant properties fetched successfully",
  });
});

export const getConsultantPropertyById = asyncHandler(async (req, res) => {
  scopedToConsultant(req);
  const { id } = req.params;
  const property = await propertyService.getConsultantPropertyById(req.user._id, id);
  return res.status(200).json({
    success: true,
    data: property,
    message: "Consultant property details fetched successfully",
  });
});

export const updateConsultantProperty = asyncHandler(async (req, res) => {
  scopedToConsultant(req);
  const { id } = req.params;
  const data = updatePropertyConsultantSchema.parse(req.body);
  const property = await propertyService.updateConsultantProperty(req.user._id, id, data, req.user, req);
  return res.status(200).json({
    success: true,
    data: property,
    message: "Property operational notes updated successfully",
  });
});
