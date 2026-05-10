import { Router } from "express";
import { healthCheckController } from "../controllers/health.controller.js";

const healthRouter = Router();

healthRouter.get("/health", healthCheckController);

export default healthRouter;
