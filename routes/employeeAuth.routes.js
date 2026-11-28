import { Router } from "express";
import { currentEmployee, login } from "../controllers/employeeAuth.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, EMPLOYEE_ROLES } from "../middleware/authorization.js";
import { loginRateLimit } from "../middleware/loginRateLimit.js";
import { validateBody } from "../middleware/validateBody.js";
import { employeeLoginSchema } from "../validators/auth.validator.js";

const router = Router();

router.post("/login", loginRateLimit, validateBody(employeeLoginSchema), login);
router.get("/me", authenticate, authorize(...EMPLOYEE_ROLES), currentEmployee);

export default router;
