import { Router } from "express";
import { addLineItem, convertToInvoice, create, createRevision, duplicate, generateEmailDraft, getById, getNextBestAction, getNextInvoiceNumber, getNextQuoteNumber, getPdf, getRevisionComparison, listByRfq, listGlobal, remove, removeLineItem, sendQuotation, sendQuotationEmail, update, updateApproval, updateInvoiceFinance, updateLineItem, updateNegotiation, updateStatus } from "./quotations.controller.js";
import { forbidRoles } from "../middleware/role.middleware.js";

const quotationsRouter = Router();
quotationsRouter.post("/:id/quotations", create);
quotationsRouter.get("/:id/quotations", listByRfq);

export const directQuotationsRouter = Router();
directQuotationsRouter.get("/", listGlobal);
directQuotationsRouter.get("/next-number", forbidRoles("accountant"), getNextQuoteNumber);
directQuotationsRouter.get("/next-invoice-number", forbidRoles("accountant"), getNextInvoiceNumber);
directQuotationsRouter.get("/:id", getById);
directQuotationsRouter.patch("/:id", forbidRoles("accountant"), update);
directQuotationsRouter.delete("/:id", forbidRoles("accountant"), remove);
directQuotationsRouter.patch("/:id/status", forbidRoles("accountant"), updateStatus);
directQuotationsRouter.patch("/:id/approval", forbidRoles("accountant"), updateApproval);
directQuotationsRouter.patch("/:id/negotiation", forbidRoles("accountant"), updateNegotiation);
directQuotationsRouter.patch("/:id/invoice-finance", updateInvoiceFinance);
directQuotationsRouter.patch("/:id/send", forbidRoles("accountant"), sendQuotation);
directQuotationsRouter.get("/:id/revision-compare", forbidRoles("accountant"), getRevisionComparison);
directQuotationsRouter.get("/:id/next-best-action", forbidRoles("accountant"), getNextBestAction);
directQuotationsRouter.post("/:id/email-draft", forbidRoles("accountant"), generateEmailDraft);
directQuotationsRouter.post("/:id/email-send", forbidRoles("accountant"), sendQuotationEmail);
directQuotationsRouter.post("/:id/duplicate", forbidRoles("accountant"), duplicate);
directQuotationsRouter.post("/:id/convert-to-invoice", forbidRoles("accountant"), convertToInvoice);
directQuotationsRouter.post("/:id/revision", forbidRoles("accountant"), createRevision);
directQuotationsRouter.get("/:id/pdf", getPdf);
directQuotationsRouter.post("/:id/line-items", forbidRoles("accountant"), addLineItem);
directQuotationsRouter.put("/:id/line-items/:lineId", forbidRoles("accountant"), updateLineItem);
directQuotationsRouter.delete("/:id/line-items/:lineId", forbidRoles("accountant"), removeLineItem);

export default quotationsRouter;
