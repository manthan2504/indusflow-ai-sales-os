import { pool } from "../config/database.js";

const DEFAULT_SETTINGS = {
  quote_followup_enabled: true,
  quote_followup_days: 2,
  rfq_deadline_alert_enabled: true,
  rfq_deadline_alert_hours: 48,
  quotation_expiry_reminder_enabled: true,
  quotation_expiry_reminder_days: 3,
  manager_approval_enabled: true,
  manager_approval_threshold: 100000
};

function mapSettingsRow(row) {
  return {
    quote_followup_enabled: row ? Boolean(row.quote_followup_enabled) : DEFAULT_SETTINGS.quote_followup_enabled,
    quote_followup_days: row ? Number(row.quote_followup_days ?? DEFAULT_SETTINGS.quote_followup_days) : DEFAULT_SETTINGS.quote_followup_days,
    rfq_deadline_alert_enabled: row ? Boolean(row.rfq_deadline_alert_enabled) : DEFAULT_SETTINGS.rfq_deadline_alert_enabled,
    rfq_deadline_alert_hours: row ? Number(row.rfq_deadline_alert_hours ?? DEFAULT_SETTINGS.rfq_deadline_alert_hours) : DEFAULT_SETTINGS.rfq_deadline_alert_hours,
    quotation_expiry_reminder_enabled: row ? Boolean(row.quotation_expiry_reminder_enabled) : DEFAULT_SETTINGS.quotation_expiry_reminder_enabled,
    quotation_expiry_reminder_days: row ? Number(row.quotation_expiry_reminder_days ?? DEFAULT_SETTINGS.quotation_expiry_reminder_days) : DEFAULT_SETTINGS.quotation_expiry_reminder_days,
    manager_approval_enabled: row ? Boolean(row.manager_approval_enabled) : DEFAULT_SETTINGS.manager_approval_enabled,
    manager_approval_threshold: row ? Number(row.manager_approval_threshold ?? DEFAULT_SETTINGS.manager_approval_threshold) : DEFAULT_SETTINGS.manager_approval_threshold,
    updated_at: row?.updated_at?.toISOString?.() ?? null
  };
}

export async function getWorkflowAutomationSettings(client = pool) {
  try {
    const result = await client.query(
      `SELECT quote_followup_enabled, quote_followup_days, rfq_deadline_alert_enabled, rfq_deadline_alert_hours,
              quotation_expiry_reminder_enabled, quotation_expiry_reminder_days,
              manager_approval_enabled, manager_approval_threshold, updated_at
       FROM workflow_automation_settings
       WHERE id = TRUE`
    );
    return mapSettingsRow(result.rows[0]);
  } catch (error) {
    if (error?.code === "42P01") return { ...DEFAULT_SETTINGS, updated_at: null };
    throw error;
  }
}

export async function updateWorkflowAutomationSettings(payload, userId) {
  const current = await getWorkflowAutomationSettings();
  const next = { ...current, ...payload };
  const result = await pool.query(
    `UPDATE workflow_automation_settings
     SET quote_followup_enabled = $1,
         quote_followup_days = $2,
         rfq_deadline_alert_enabled = $3,
         rfq_deadline_alert_hours = $4,
         quotation_expiry_reminder_enabled = $5,
         quotation_expiry_reminder_days = $6,
         manager_approval_enabled = $7,
         manager_approval_threshold = $8,
         updated_by = $9,
         updated_at = NOW()
     WHERE id = TRUE
     RETURNING quote_followup_enabled, quote_followup_days, rfq_deadline_alert_enabled, rfq_deadline_alert_hours,
               quotation_expiry_reminder_enabled, quotation_expiry_reminder_days,
               manager_approval_enabled, manager_approval_threshold, updated_at`,
    [
      next.quote_followup_enabled,
      next.quote_followup_days,
      next.rfq_deadline_alert_enabled,
      next.rfq_deadline_alert_hours,
      next.quotation_expiry_reminder_enabled,
      next.quotation_expiry_reminder_days,
      next.manager_approval_enabled,
      next.manager_approval_threshold,
      userId
    ]
  );
  return mapSettingsRow(result.rows[0]);
}

export function buildQuotationApprovalState(quotation, settings) {
  const threshold = Number(settings?.manager_approval_threshold ?? DEFAULT_SETTINGS.manager_approval_threshold);
  const approvalEnabled = Boolean(settings?.manager_approval_enabled);
  const totalAmount = Number(quotation?.total_amount ?? 0);
  const approvalRequired = approvalEnabled && totalAmount >= threshold;
  const approved = approvalRequired ? Boolean(quotation?.approved_at) : true;
  return {
    approval_required: approvalRequired,
    approved,
    can_send: !approvalRequired || Boolean(quotation?.approved_at),
    approval_threshold: threshold
  };
}

export async function ensureQuoteFollowup(client, quotation, actorUserId, settings) {
  if (!settings?.quote_followup_enabled) return;
  if (!quotation?.lead_id) return;

  const existing = await client.query(
    `SELECT id
     FROM followups
     WHERE lead_id = $1
       AND status = 'pending'
       AND title = $2
     LIMIT 1`,
    [quotation.lead_id, `Follow up on ${quotation.quote_number}`]
  );
  if (existing.rows[0]) return;

  await client.query(
    `INSERT INTO followups (
      lead_id, created_by, assigned_to, type, title, description, status, priority, due_date, contact_id
    ) VALUES (
      $1, $2, $3, 'email', $4, $5, 'pending', 'high', CURRENT_DATE + $6::int, $7
    )`,
    [
      quotation.lead_id,
      actorUserId,
      quotation.owner_id ?? actorUserId,
      `Follow up on ${quotation.quote_number}`,
      `Check customer response for ${quotation.quote_number} sent to ${quotation.company_name ?? quotation.lead_title ?? "customer"}.`,
      Number(settings.quote_followup_days ?? DEFAULT_SETTINGS.quote_followup_days),
      quotation.effective_contact_id ?? quotation.contact_id ?? null
    ]
  );
}
