import { Router } from "express";
import {
  hospitalDashboardController,
  platformDashboardController,
} from "../controllers/dashboard.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorization.js";

const router = Router();

router.get(
  "/hospital",
  authenticate,
  authorize("hospitalAccount", "admin", "supervisor"),
  hospitalDashboardController
);
router.get(
  "/platform",
  authenticate,
  authorize("superAdmin", "platformAdmin"),
  platformDashboardController
);

export default router;
