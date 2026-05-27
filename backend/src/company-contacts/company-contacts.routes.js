import { Router } from "express";
import { create, listByCompany, remove, setPrimary, update } from "./company-contacts.controller.js";

const companyContactsRouter = Router({ mergeParams: true });

companyContactsRouter.get("/", listByCompany);
companyContactsRouter.post("/", create);
companyContactsRouter.patch("/:contactId", update);
companyContactsRouter.delete("/:contactId", remove);
companyContactsRouter.patch("/:contactId/set-primary", setPrimary);

export default companyContactsRouter;

