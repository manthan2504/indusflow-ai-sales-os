import { Router } from "express";
import { overview } from "./analytics.controller.js";

const analyticsRouter = Router();

analyticsRouter.get("/overview", overview);

export default analyticsRouter;
