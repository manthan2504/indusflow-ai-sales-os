import { Router } from "express";
import { create, list, listByCompany, listGlobal, pin, remove, update } from "./notes.controller.js";

const notesRouter = Router();

notesRouter.post("/leads/:id/notes", create);
notesRouter.get("/leads/:id/notes", list);
notesRouter.patch("/notes/:id", update);
notesRouter.delete("/notes/:id", remove);
notesRouter.patch("/notes/:id/pin", pin);
notesRouter.get("/companies/:id/notes", listByCompany);
notesRouter.get("/notes", listGlobal);

export default notesRouter;
