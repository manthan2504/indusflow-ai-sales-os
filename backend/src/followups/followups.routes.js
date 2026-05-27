import { Router } from "express";
import { cancel, complete, listGlobal, remove, update } from "./followups.controller.js";

const followupsRouter = Router();

followupsRouter.get("/", listGlobal);
followupsRouter.patch("/:id", update);
followupsRouter.patch("/:id/complete", complete);
followupsRouter.patch("/:id/cancel", cancel);
followupsRouter.delete("/:id", remove);

export default followupsRouter;
