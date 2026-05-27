import { Router } from "express";
import {
  create,
  getById,
  listByLead,
  listGlobal,
  listVendorRecommendations,
  recommendVendors,
  remove,
  update,
  updateStatus,
  updateVendorRecommendationStatus
} from "./rfqs.controller.js";

const rfqsRouter = Router();

rfqsRouter.post("/:id/rfqs", create);
rfqsRouter.get("/:id/rfqs", listByLead);

export const directRfqsRouter = Router();
directRfqsRouter.get("/", listGlobal);
directRfqsRouter.get("/:id", getById);
directRfqsRouter.patch("/:id", update);
directRfqsRouter.patch("/:id/status", updateStatus);
directRfqsRouter.post("/:rfqId/recommend-vendors", recommendVendors);
directRfqsRouter.get("/:rfqId/vendor-recommendations", listVendorRecommendations);
directRfqsRouter.patch("/:rfqId/vendor-recommendations/:recommendationId/status", updateVendorRecommendationStatus);
directRfqsRouter.delete("/:id", remove);

export default rfqsRouter;
