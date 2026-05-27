import { Router } from "express";
import {
  create,
  getAll,
  getById,
  getLeads,
  getTimeline,
  remove,
  update
} from "./companies.controller.js";

const companiesRouter = Router();

companiesRouter.get("/", getAll);
companiesRouter.post("/", create);
companiesRouter.get("/:id", getById);
companiesRouter.patch("/:id", update);
companiesRouter.delete("/:id", remove);
companiesRouter.get("/:id/leads", getLeads);
companiesRouter.get("/:id/timeline", getTimeline);

export default companiesRouter;
