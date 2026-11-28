import { Router } from "express";
import {
  createPlanController,
  deletePlanController,
  getActivePlanController,
  getPlanController,
  listActivePlansController,
  listPlansController,
  setPlanStatusController,
  updatePlanController,
} from "../controllers/plan.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createPlanSchema,
  planIdSchema,
  planStatusSchema,
  updatePlanSchema,
} from "../validators/plan.validator.js";

const router = Router();
const platformAdministrators = [
  authenticate,
  authorize("superAdmin", "platformAdmin"),
];

const validatePlanId = (request, response, next) => {
  const { error } = planIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid plan ID",
    });
  }
  return next();
};

router.get("/", listActivePlansController);
router.get("/admin", ...platformAdministrators, listPlansController);
router.get("/admin/:id", ...platformAdministrators, validatePlanId, getPlanController);
router.get("/:id", validatePlanId, getActivePlanController);

router.post("/", ...platformAdministrators, validateBody(createPlanSchema), createPlanController);
router.patch("/:id", ...platformAdministrators, validatePlanId, validateBody(updatePlanSchema), updatePlanController);
router.patch("/:id/status", ...platformAdministrators, validatePlanId, validateBody(planStatusSchema), setPlanStatusController);
router.delete("/:id", ...platformAdministrators, validatePlanId, deletePlanController);

export default router;
