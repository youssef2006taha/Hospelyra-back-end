import { Router } from "express";
import {
  activateSubscriptionController,
  cancelSubscriptionController,
  currentSubscriptionController,
  getSubscriptionController,
  listSubscriptionsController,
  subscribeController,
} from "../controllers/subscription.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createSubscriptionSchema,
  subscriptionIdSchema,
} from "../validators/subscription.validator.js";

const router = Router();

const validateSubscriptionId = (request, response, next) => {
  const { error } = subscriptionIdSchema.validate(request.params.id);
  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid subscription ID",
    });
  }
  return next();
};

router.post(
  "/",
  authenticate,
  authorize("hospitalAccount"),
  validateBody(createSubscriptionSchema),
  subscribeController
);

router.get(
  "/me",
  authenticate,
  authorize("hospitalAccount"),
  currentSubscriptionController
);

router.get(
  "/",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  listSubscriptionsController
);

router.get(
  "/:id",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  validateSubscriptionId,
  getSubscriptionController
);

router.patch(
  "/:id/activate",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  validateSubscriptionId,
  activateSubscriptionController
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  validateSubscriptionId,
  cancelSubscriptionController
);

export default router;
