import { pool } from "../config/database.js";
import { getWorkflowAutomationSettings } from "./workflow-automation.service.js";

const PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 };

function toDateOnly(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function toTimestamp(value) {
  return new Date(value).toISOString();
}

export async function computeNotifications(userId, options = {}) {
  const unreadOnly = options.unreadOnly !== false;
  const workflow = await getWorkflowAutomationSettings();
  const rfqAlertInterval = `${Number(workflow.rfq_deadline_alert_hours || 48)} hours`;
  const quoteUrgentInterval = `${Number(workflow.quotation_expiry_reminder_days || 3)} days`;

  const [
    overdueFollowups,
    missedRfqDeadlines,
    followupsToday,
    urgentExpiringQuotations,
    soonRfqDeadlines,
    staleLeads,
    followupsTomorrow,
    soonExpiringQuotations
  ] = await Promise.all([
    pool.query(
      `SELECT f.id, f.title, f.due_date, l.id AS lead_id, l.title AS lead_title
       FROM followups f
       JOIN leads l ON l.id = f.lead_id
       WHERE f.assigned_to = $1
         AND f.status = 'pending'
         AND f.due_date < CURRENT_DATE`,
      [userId]
    ),
    pool.query(
      `SELECT r.id, r.title, r.submission_deadline, l.id AS lead_id, l.title AS lead_title
       FROM rfqs r
       JOIN leads l ON l.id = r.lead_id
       WHERE r.status IN ('received', 'under_review')
         AND r.submission_deadline < CURRENT_DATE
         AND l.owner_id = $1`,
      [userId]
    ),
    pool.query(
      `SELECT f.id, f.title, f.due_date, l.id AS lead_id, l.title AS lead_title
       FROM followups f
       JOIN leads l ON l.id = f.lead_id
       WHERE f.assigned_to = $1
         AND f.status = 'pending'
         AND f.due_date = CURRENT_DATE`,
      [userId]
    ),
    pool.query(
      `SELECT q.id, q.quote_number, q.valid_until, r.lead_id, l.title AS lead_title
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       JOIN leads l ON l.id = r.lead_id
       WHERE q.status IN ('sent', 'under_negotiation')
         AND q.valid_until BETWEEN CURRENT_DATE AND CURRENT_DATE + $2::interval
         AND NOT EXISTS (
           SELECT 1
           FROM rfq_email_detections rd
           WHERE rd.created_rfq_id = r.id
             AND rd.received_at > COALESCE(q.sent_at, q.created_at)
             AND LOWER(COALESCE(rd.sender_email, '')) <> LOWER(COALESCE(q.sent_to_email, ''))
         )
         AND l.owner_id = $1`,
      [userId, quoteUrgentInterval]
    ),
    pool.query(
      `SELECT r.id, r.title, r.submission_deadline, l.id AS lead_id, l.title AS lead_title
       FROM rfqs r
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN quotations q ON q.rfq_id = r.id AND q.is_archived = FALSE AND q.document_type = 'quotation'
       WHERE r.status IN ('received', 'under_review')
         AND r.submission_deadline IS NOT NULL
         AND r.submission_deadline <= NOW() + $2::interval
         AND l.owner_id = $1
       GROUP BY r.id, l.id
       HAVING COUNT(q.id) = 0`,
      [userId, rfqAlertInterval]
    ),
    pool.query(
      `SELECT l.id, l.title, l.last_activity_at,
              EXTRACT(DAY FROM NOW() - l.last_activity_at)::int AS days_since_activity,
              TO_CHAR(CURRENT_DATE, 'IYYY-IW') AS iso_week
       FROM leads l
       WHERE l.owner_id = $1
         AND l.status NOT IN ('won', 'lost')
         AND l.last_activity_at < NOW() - INTERVAL '7 days'`,
      [userId]
    ),
    pool.query(
      `SELECT f.id, f.title, f.due_date, l.id AS lead_id, l.title AS lead_title
       FROM followups f
       JOIN leads l ON l.id = f.lead_id
       WHERE f.assigned_to = $1
         AND f.status = 'pending'
         AND f.due_date = CURRENT_DATE + INTERVAL '1 day'`,
      [userId]
    ),
    pool.query(
      `SELECT q.id, q.quote_number, q.valid_until, r.lead_id, l.title AS lead_title
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       JOIN leads l ON l.id = r.lead_id
       WHERE q.status IN ('sent', 'under_negotiation')
         AND q.valid_until BETWEEN CURRENT_DATE + INTERVAL '4 days' AND CURRENT_DATE + INTERVAL '7 days'
         AND l.owner_id = $1`,
      [userId]
    )
  ]);

  const notifications = [
    ...overdueFollowups.rows.map((f) => ({
      notification_key: `followup_overdue:${f.id}`,
      type: "followup_overdue",
      priority: "urgent",
      title: "Overdue follow-up",
      message: `${f.title} on ${f.lead_title} was due on ${toDateOnly(f.due_date)}`,
      entity_type: "lead",
      entity_id: f.lead_id,
      entity_name: f.lead_title,
      link: `/leads/${f.lead_id}`,
      created_sort_key: toTimestamp(f.due_date)
    })),
    ...missedRfqDeadlines.rows.map((r) => ({
      notification_key: `rfq_deadline_missed:${r.id}`,
      type: "rfq_deadline_missed",
      priority: "urgent",
      title: "RFQ deadline missed",
      message: `Submission deadline for ${r.title} passed on ${toDateOnly(r.submission_deadline)}`,
      entity_type: "rfq",
      entity_id: r.id,
      entity_name: r.title ?? r.lead_title,
      link: `/rfqs/${r.id}`,
      created_sort_key: toTimestamp(r.submission_deadline)
    })),
    ...followupsToday.rows.map((f) => ({
      notification_key: `followup_today:${f.id}:${toDateOnly(f.due_date)}`,
      type: "followup_today",
      priority: "high",
      title: "Follow-up due today",
      message: `${f.title} on ${f.lead_title} is due today`,
      entity_type: "lead",
      entity_id: f.lead_id,
      entity_name: f.lead_title,
      link: `/leads/${f.lead_id}`,
      created_sort_key: toTimestamp(f.due_date)
    })),
    ...(workflow.quotation_expiry_reminder_enabled
      ? urgentExpiringQuotations.rows.map((q) => ({
          notification_key: `quotation_expiring:${q.id}`,
          type: "quotation_expiring_urgent",
          priority: "high",
          title: "Quotation expiring soon",
          message: `${q.quote_number} expires on ${toDateOnly(q.valid_until)} for ${q.lead_title} and there is no customer reply yet`,
          entity_type: "quotation",
          entity_id: q.id,
          entity_name: q.lead_title,
          link: `/quotations/${q.id}`,
          created_sort_key: toTimestamp(q.valid_until)
        }))
      : []),
    ...(workflow.rfq_deadline_alert_enabled
      ? soonRfqDeadlines.rows.map((r) => ({
          notification_key: `rfq_deadline_soon:${r.id}`,
          type: "rfq_deadline_soon",
          priority: "high",
          title: "RFQ deadline near with no quotation",
          message: `${r.title} is due on ${toDateOnly(r.submission_deadline)} and still has no quotation`,
          entity_type: "rfq",
          entity_id: r.id,
          entity_name: r.title ?? r.lead_title,
          link: `/rfqs/${r.id}`,
          created_sort_key: toTimestamp(r.submission_deadline)
        }))
      : []),
    ...staleLeads.rows.map((l) => ({
      notification_key: `stale_lead:${l.id}:${l.iso_week}`,
      type: "stale_lead",
      priority: "medium",
      title: "Stale lead",
      message: `${l.title} has had no activity for ${l.days_since_activity} days`,
      entity_type: "lead",
      entity_id: l.id,
      entity_name: l.title,
      link: `/leads/${l.id}`,
      created_sort_key: toTimestamp(l.last_activity_at)
    })),
    ...followupsTomorrow.rows.map((f) => ({
      notification_key: `followup_tomorrow:${f.id}:${toDateOnly(f.due_date)}`,
      type: "followup_tomorrow",
      priority: "medium",
      title: "Follow-up due tomorrow",
      message: `${f.title} on ${f.lead_title} is due tomorrow`,
      entity_type: "lead",
      entity_id: f.lead_id,
      entity_name: f.lead_title,
      link: `/leads/${f.lead_id}`,
      created_sort_key: toTimestamp(f.due_date)
    })),
    ...(workflow.quotation_expiry_reminder_enabled
      ? soonExpiringQuotations.rows.map((q) => ({
          notification_key: `quotation_expiring_soon:${q.id}`,
          type: "quotation_expiring_soon",
          priority: "low",
          title: "Quotation expiring in 4-7 days",
          message: `${q.quote_number} expires on ${toDateOnly(q.valid_until)} for ${q.lead_title}`,
          entity_type: "quotation",
          entity_id: q.id,
          entity_name: q.lead_title,
          link: `/quotations/${q.id}`,
          created_sort_key: toTimestamp(q.valid_until)
        }))
      : [])
  ];

  const dismissed = await pool.query(
    "SELECT notification_key FROM dismissed_notifications WHERE user_id = $1",
    [userId]
  );
  const dismissedKeys = new Set(dismissed.rows.map((row) => row.notification_key));

  const activeNotifications = notifications
    .filter((n) => (unreadOnly ? !dismissedKeys.has(n.notification_key) : true))
    .sort((a, b) => {
      const pr = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (pr !== 0) return pr;
      return new Date(a.created_sort_key).getTime() - new Date(b.created_sort_key).getTime();
    });

  return {
    notifications: activeNotifications,
    unread_count: activeNotifications.length
  };
}
