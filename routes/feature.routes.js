import { Router } from "express";
import { listFeaturesController } from "../controllers/plan.controller.js";

const router = Router();

router.get("/", listFeaturesController);

export default router;
