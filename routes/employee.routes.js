import { Router } from "express";
import {
  createEmployeeController,
  getEmployeeController,
  listEmployeesController,
  setEmployeeStatusController,
  updateEmployeeController,
} from "../controllers/employee.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createEmployeeSchema,
  employeeIdSchema,
  employeeStatusSchema,
  updateEmployeeSchema,
} from "../validators/employee.validator.js";
import { requireFeature } from "../middleware/featureAuthorization.js";

const router = Router();

const validateEmployeeId = (request, response, next) => {
  const { error } = employeeIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid employee ID",
    });
  }
  return next();
};

router.use(authenticate, authorize("hospitalAccount"), requireFeature("employeeManagement"));

router.post("/", validateBody(createEmployeeSchema), createEmployeeController);
router.get("/", listEmployeesController);
router.get("/:id", validateEmployeeId, getEmployeeController);
router.patch(
  "/:id/status",
  validateEmployeeId,
  validateBody(employeeStatusSchema),
  setEmployeeStatusController
);
router.patch(
  "/:id",
  validateEmployeeId,
  validateBody(updateEmployeeSchema),
  updateEmployeeController
);

export default router;
