import { Router } from "express";
import { forbidRoles } from "../middleware/role.middleware.js";
import {
  createPurchaseOrder,
  getNextPONumber,
  getPurchaseOrder,
  getPurchaseOrderPdf,
  listPurchaseOrders,
  removePurchaseOrder,
  updatePurchaseOrder,
  updatePurchaseOrderStatus
} from "./purchase-orders.controller.js";

const purchaseOrdersRouter = Router();

purchaseOrdersRouter.get("/", listPurchaseOrders);
purchaseOrdersRouter.get("/next-number", forbidRoles("accountant"), getNextPONumber);
purchaseOrdersRouter.post("/", forbidRoles("accountant"), createPurchaseOrder);
purchaseOrdersRouter.get("/:id", getPurchaseOrder);
purchaseOrdersRouter.patch("/:id", forbidRoles("accountant"), updatePurchaseOrder);
purchaseOrdersRouter.patch("/:id/status", forbidRoles("accountant"), updatePurchaseOrderStatus);
purchaseOrdersRouter.delete("/:id", forbidRoles("accountant"), removePurchaseOrder);
purchaseOrdersRouter.get("/:id/pdf", getPurchaseOrderPdf);

export default purchaseOrdersRouter;
