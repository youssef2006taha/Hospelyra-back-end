import { Router } from "express";
import {
  createPatientController,
  getPatientController,
  listPatientsController,
  updatePatientController,
} from "../controllers/patient.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, EMPLOYEE_ROLES } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createPatientSchema,
  patientIdSchema,
  patientListQuerySchema,
  updatePatientSchema,
} from "../validators/patient.validator.js";
import { requireFeature } from "../middleware/featureAuthorization.js";

const router = Router();

const validatePatientId = (request, response, next) => {
  const { error } = patientIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid patient ID",
    });
  }
  return next();
};

const validatePatientQuery = (request, response, next) => {
  const { error, value } = patientListQuerySchema.validate(request.query, {
    abortEarly: false,
    convert: true,
  });
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid patient filters",
      errors: error.details.map(({ message, path }) => ({
        field: path.join("."),
        message,
      })),
    });
  }

  request.validatedQuery = value;
  return next();
};

router.use(authenticate, authorize(...EMPLOYEE_ROLES), requireFeature("patientManagement"));

router.post("/", validateBody(createPatientSchema), createPatientController);
router.get("/", validatePatientQuery, listPatientsController);
router.get("/:id", validatePatientId, getPatientController);
router.patch(
  "/:id",
  validatePatientId,
  validateBody(updatePatientSchema),
  updatePatientController
);

export default router;
