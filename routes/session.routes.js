import { Router } from "express";
import {
  approveSessionController,
  cancelSessionController,
  completeSessionController,
  createSessionController,
  getSessionController,
  listSessionsController,
  rejectSessionController,
  updateSessionController,
} from "../controllers/session.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, EMPLOYEE_ROLES } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  approveSessionSchema,
  createSessionSchema,
  emptySessionBodySchema,
  sessionIdSchema,
  sessionListQuerySchema,
  updateSessionSchema,
} from "../validators/session.validator.js";
import { requireFeature } from "../middleware/featureAuthorization.js";

const router = Router();

const validateSessionId = (request, response, next) => {
  const { error } = sessionIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid session ID",
    });
  }
  return next();
};

const validateSessionQuery = (request, response, next) => {
  const { error, value } = sessionListQuerySchema.validate(request.query, {
    abortEarly: false,
    convert: true,
  });
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid session filters",
      errors: error.details.map(({ message, path }) => ({
        field: path.join("."),
        message,
      })),
    });
  }
  request.validatedQuery = value;
  return next();
};

router.use(authenticate, authorize(...EMPLOYEE_ROLES), requireFeature("sessionManagement"));
router.post("/", validateBody(createSessionSchema), createSessionController);
router.get("/", validateSessionQuery, listSessionsController);
router.get("/:id", validateSessionId, getSessionController);
router.patch(
  "/:id/approve",
  validateSessionId,
  validateBody(approveSessionSchema),
  approveSessionController
);
router.patch(
  "/:id/reject",
  validateSessionId,
  validateBody(emptySessionBodySchema),
  rejectSessionController
);
router.patch(
  "/:id/complete",
  validateSessionId,
  validateBody(emptySessionBodySchema),
  completeSessionController
);
router.patch(
  "/:id/cancel",
  validateSessionId,
  validateBody(emptySessionBodySchema),
  cancelSessionController
);
router.patch(
  "/:id",
  validateSessionId,
  validateBody(updateSessionSchema),
  updateSessionController
);

export default router;