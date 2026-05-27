import { Router } from "express";
import {
  create,
  getAll,
  getById,
  getHistory,
  getTimeline,
  remove,
  update,
  updateStatus
} from "./leads.controller.js";
import { create as createFollowup, listByLead as listFollowupsByLead } from "../followups/followups.controller.js";
import { create as createRfq, listByLead as listRfqsByLead } from "../rfqs/rfqs.controller.js";

const leadsRouter = Router();

leadsRouter.get("/", getAll);
leadsRouter.post("/", create);
leadsRouter.get("/:id", getById);
leadsRouter.patch("/:id", update);
leadsRouter.patch("/:id/status", updateStatus);
leadsRouter.delete("/:id", remove);
leadsRouter.get("/:id/history", getHistory);
leadsRouter.get("/:id/timeline", getTimeline);
leadsRouter.post("/:id/followups", createFollowup);
leadsRouter.get("/:id/followups", listFollowupsByLead);
leadsRouter.post("/:id/rfqs", createRfq);
leadsRouter.get("/:id/rfqs", listRfqsByLead);

export default leadsRouter;
