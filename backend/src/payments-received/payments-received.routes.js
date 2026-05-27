import { Router } from "express";
import {
  createPaymentReceived,
  deletePaymentReceived,
  getPaymentReceivedById,
  listOutstandingInvoices,
  listPaymentsReceived,
  updatePaymentReceived
} from "./payments-received.controller.js";

const paymentsReceivedRouter = Router();

paymentsReceivedRouter.get("/", listPaymentsReceived);
paymentsReceivedRouter.get("/outstanding-invoices", listOutstandingInvoices);
paymentsReceivedRouter.get("/:id", getPaymentReceivedById);
paymentsReceivedRouter.post("/", createPaymentReceived);
paymentsReceivedRouter.patch("/:id", updatePaymentReceived);
paymentsReceivedRouter.delete("/:id", deletePaymentReceived);

export default paymentsReceivedRouter;
