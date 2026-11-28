import { Router } from "express";
import {
  approveHospitalController,
  createHospitalController,
  listPendingHospitalsController,
  rejectHospitalController,
  signupHospitalController,
} from "../controllers/hospital.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createHospitalSchema,
  hospitalIdSchema,
  hospitalSignupSchema,
} from "../validators/hospital.validator.js";

const router = Router();

const validateHospitalId = (request, response, next) => {
  const { error } = hospitalIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid hospital ID",
    });
  }
  return next();
};

const platformAdministrators = [
  authenticate,
  authorize("superAdmin", "platformAdmin"),
];

router.post(
  "/signup",
  validateBody(hospitalSignupSchema),
  signupHospitalController
);
router.get(
  "/pending",
  ...platformAdministrators,
  listPendingHospitalsController
);
router.patch(
  "/:id/approve",
  ...platformAdministrators,
  validateHospitalId,
  approveHospitalController
);
router.patch(
  "/:id/reject",
  ...platformAdministrators,
  validateHospitalId,
  rejectHospitalController
);
router.post(
  "/",
  ...platformAdministrators,
  validateBody(createHospitalSchema),
  createHospitalController
);

export default router;
