import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoSanitize from "express-mongo-sanitize";
import apiRouter from "./routes/index.js";
import { corsMiddleware } from "./middleware/cors.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { requireAuth } from "./middleware/auth.middleware.js";
import companiesRouter from "./companies/companies.routes.js";
import leadsRouter from "./leads/leads.routes.js";
import notesRouter from "./notes/notes.routes.js";
import followupsRouter from "./followups/followups.routes.js";
import { directRfqsRouter } from "./rfqs/rfqs.routes.js";
import quotationsByRfqRouter, { directQuotationsRouter } from "./quotations/quotations.routes.js";
import documentsRouter from "./documents/documents.routes.js";
import aiRouter from "./routes/ai.routes.js";
import notificationsRouter from "./routes/notifications.routes.js";
import companyContactsRouter from "./company-contacts/company-contacts.routes.js";
import analyticsRouter from "./analytics/analytics.routes.js";
import rfqInboxRouter from "./rfq-inbox/rfq-inbox.routes.js";
import vendorsRouter from "./vendors/vendors.routes.js";
import purchaseOrdersRouter from "./purchase-orders/purchase-orders.routes.js";
import settingsRouter from "./settings/settings.routes.js";
import searchRouter from "./search/search.routes.js";
import paymentsReceivedRouter from "./payments-received/payments-received.routes.js";
import { forbidRoles } from "./middleware/role.middleware.js";
import { env } from "./config/env.js";

export function createApp() {
  const app = express();
  const authWindowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000);
  const authMax = Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10);
  const apiWindowMs = Number(process.env.API_RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000);
  const apiMax = Number(process.env.API_RATE_LIMIT_MAX ?? 100);
  const skipRateLimit = env.nodeEnv !== "production";
  const authLimiter = rateLimit({
    windowMs: authWindowMs,
    max: authMax,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipRateLimit,
    message: { message: "Too many auth requests, please try again later." }
  });
  const apiLimiter = rateLimit({
    windowMs: apiWindowMs,
    max: apiMax,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipRateLimit,
    message: { message: "Too many API requests, please try again later." }
  });

  app.use(helmet());
  app.use(corsMiddleware);
  app.use(express.json({ limit: "10mb" }));
  app.use(mongoSanitize());
  app.use("/api", apiLimiter);
  app.use("/api/auth", authLimiter);
  app.use("/api", apiRouter);
  app.use("/api/companies", requireAuth, forbidRoles("accountant"), companiesRouter);
  app.use("/api/companies/:companyId/contacts", requireAuth, forbidRoles("accountant"), companyContactsRouter);
  app.use("/api/leads", requireAuth, forbidRoles("accountant"), leadsRouter);
  app.use("/api", requireAuth, forbidRoles("accountant"), notesRouter);
  app.use("/api/followups", requireAuth, forbidRoles("accountant"), followupsRouter);
  app.use("/api/rfqs", requireAuth, forbidRoles("accountant"), directRfqsRouter);
  app.use("/api/rfqs", requireAuth, forbidRoles("accountant"), quotationsByRfqRouter);
  app.use("/api/quotations", requireAuth, directQuotationsRouter);
  app.use("/api/documents", requireAuth, forbidRoles("accountant"), documentsRouter);
  app.use("/api/ai", requireAuth, forbidRoles("accountant"), aiRouter);
  app.use("/api/notifications", requireAuth, forbidRoles("accountant"), notificationsRouter);
  app.use("/api/analytics", requireAuth, forbidRoles("accountant"), analyticsRouter);
  app.use("/api/rfq-inbox", requireAuth, forbidRoles("accountant"), rfqInboxRouter);
  app.use("/api/vendors", requireAuth, forbidRoles("accountant"), vendorsRouter);
  app.use("/api/purchase-orders", requireAuth, purchaseOrdersRouter);
  app.use("/api/payments-received", requireAuth, paymentsReceivedRouter);
  app.use("/api/settings", requireAuth, settingsRouter);
  app.use("/api/search", requireAuth, forbidRoles("accountant"), searchRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
