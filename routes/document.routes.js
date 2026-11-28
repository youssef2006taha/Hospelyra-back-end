import { Router } from "express";
import {
  getHospitalPrivateDocumentController,
  getPatientPrivateDocumentController,
  uploadHospitalApplicationManagerIdentityController,
  uploadHospitalApplicationOwnershipDocumentsController,
  uploadHospitalManagerIdentityController,
  uploadHospitalOwnershipDocumentsController,
  uploadPatientGuardianIdentityController,
} from "../controllers/document.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authenticateHospitalApplicant } from "../middleware/authenticateHospitalApplicant.js";
import { authorize } from "../middleware/authorization.js";
import { requireFeature } from "../middleware/featureAuthorization.js";
import { receiveDocument } from "../middleware/documentUpload.js";
import { patientIdSchema } from "../validators/patient.validator.js";
import { hospitalIdSchema } from "../validators/hospital.validator.js";

const router = Router();

const validateId = (schema, label) => (request, response, next) => {
  const { error } = schema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: `Invalid ${label} ID`,
    });
  }
  return next();
};

const validateOwnershipIndex = (request, response, next) => {
  if (!/^(0|[1-9]\d*)$/.test(request.params.index)) {
    return response.status(400).json({
      success: false,
      message: "Invalid ownership document index",
    });
  }
  return next();
};

const setHospitalDocumentContext = (documentType, useAuthenticatedHospital = false) => (
  (request, response, next) => {
    if (useAuthenticatedHospital) {
      request.params.id = request.authenticatedHospital?._id?.toString();
      if (!request.params.id) {
        return response.status(403).json({
          success: false,
          message: "An approved hospital account is required",
        });
      }
    }
    request.params.documentType = documentType;
    return next();
  }
);

const hospitalAccount = [authenticate, authorize("hospitalAccount")];
const patientDocumentEmployees = [
  authenticate,
  authorize("admin", "supervisor"),
  requireFeature("patientManagement"),
];

const hospitalApplicant = [authenticateHospitalApplicant];

router.post(
  "/applications/me/manager-identity",
  ...hospitalApplicant,
  receiveDocument("file"),
  uploadHospitalApplicationManagerIdentityController
);
router.post(
  "/applications/me/ownership",
  ...hospitalApplicant,
  receiveDocument("files", true),
  uploadHospitalApplicationOwnershipDocumentsController
);
router.get(
  "/applications/me/manager-identity",
  ...hospitalApplicant,
  setHospitalDocumentContext("manager-identity", true),
  getHospitalPrivateDocumentController
);
router.get(
  "/applications/me/ownership/:index",
  ...hospitalApplicant,
  setHospitalDocumentContext("ownership", true),
  validateOwnershipIndex,
  getHospitalPrivateDocumentController
);

router.post(
  "/hospitals/me/manager-identity",
  ...hospitalAccount,
  receiveDocument("file"),
  uploadHospitalManagerIdentityController
);
router.post(
  "/hospitals/me/ownership",
  ...hospitalAccount,
  receiveDocument("files", true),
  uploadHospitalOwnershipDocumentsController
);
router.get(
  "/hospitals/me/manager-identity",
  ...hospitalAccount,
  setHospitalDocumentContext("manager-identity", true),
  getHospitalPrivateDocumentController
);
router.get(
  "/hospitals/me/ownership/:index",
  ...hospitalAccount,
  setHospitalDocumentContext("ownership", true),
  validateOwnershipIndex,
  getHospitalPrivateDocumentController
);
router.get(
  "/hospitals/:id/manager-identity",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  validateId(hospitalIdSchema, "hospital"),
  setHospitalDocumentContext("manager-identity"),
  getHospitalPrivateDocumentController
);
router.get(
  "/hospitals/:id/ownership/:index",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  validateId(hospitalIdSchema, "hospital"),
  setHospitalDocumentContext("ownership"),
  validateOwnershipIndex,
  getHospitalPrivateDocumentController
);
router.post(
  "/patients/:id/guardian-identity",
  ...patientDocumentEmployees,
  validateId(patientIdSchema, "patient"),
  receiveDocument("file"),
  uploadPatientGuardianIdentityController
);
router.get(
  "/patients/:id/guardian-identity",
  ...patientDocumentEmployees,
  validateId(patientIdSchema, "patient"),
  getPatientPrivateDocumentController
);

export default router;
