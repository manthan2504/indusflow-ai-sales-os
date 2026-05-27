import { Router } from "express";
import { pool } from "../config/database.js";
import { computeNotifications } from "../services/notifications.service.js";
import { sendError, sendSuccess } from "../utils/api-response.js";

const notificationsRouter = Router();

const VALID_KEY_TYPES = [
  "followup_overdue",
  "followup_today",
  "followup_tomorrow",
  "quotation_expiring",
  "quotation_expiring_soon",
  "rfq_deadline_missed",
  "rfq_deadline_soon",
  "stale_lead"
];

const uuidPattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}";
const suffixPattern = "[A-Za-z0-9_-]{1,30}";
const notificationKeyRegex = new RegExp(`^(${VALID_KEY_TYPES.join("|")}):${uuidPattern}(?::${suffixPattern})?$`);

function getUserId(req) {
  return req.auth?.userId;
}

notificationsRouter.get("/", (req, res, next) => {
  void (async () => {
    const unreadOnly = String(req.query?.unread_only ?? "true").toLowerCase() !== "false";
    const result = await computeNotifications(getUserId(req), { unreadOnly });
    sendSuccess(res, result);
  })().catch(next);
});

notificationsRouter.get("/count", (req, res, next) => {
  void (async () => {
    const { unread_count } = await computeNotifications(getUserId(req));
    sendSuccess(res, { unread_count });
  })().catch(next);
});

notificationsRouter.post("/dismiss", (req, res, next) => {
  void (async () => {
    const userId = getUserId(req);
    const notificationKey = String(req.body?.notification_key ?? "").trim();
    if (!notificationKeyRegex.test(notificationKey)) {
      sendError(res, 400, "INVALID_NOTIFICATION_KEY", "Invalid notification key");
      return;
    }

    await pool.query(
      `INSERT INTO dismissed_notifications (user_id, notification_key)
       VALUES ($1, $2)
       ON CONFLICT (user_id, notification_key) DO NOTHING`,
      [userId, notificationKey]
    );

    sendSuccess(res, { success: true });
  })().catch(next);
});

notificationsRouter.post("/dismiss-all", (req, res, next) => {
  void (async () => {
    const userId = getUserId(req);
    const { notifications } = await computeNotifications(userId);
    const keys = notifications.map((n) => n.notification_key);

    if (!keys.length) {
      sendSuccess(res, { dismissed_count: 0 });
      return;
    }

    await pool.query(
      `INSERT INTO dismissed_notifications (user_id, notification_key)
       SELECT $1, x.notification_key
       FROM UNNEST($2::text[]) AS x(notification_key)
       ON CONFLICT (user_id, notification_key) DO NOTHING`,
      [userId, keys]
    );

    sendSuccess(res, { dismissed_count: keys.length });
  })().catch(next);
});

export default notificationsRouter;

