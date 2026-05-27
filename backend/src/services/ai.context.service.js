import { pool } from "../config/database.js";

function toIsoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function diffDaysFromNow(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
}

function daysUntil(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function truncate(text, max) {
  const raw = String(text ?? "");
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max)}...`;
}

function deadlineUrgency(status, submissionDeadline) {
  if (!submissionDeadline || ["won", "lost", "cancelled"].includes(String(status ?? ""))) return "normal";
  const remaining = daysUntil(submissionDeadline);
  if (remaining === null) return "normal";
  if (remaining < 0) return "overdue";
  if (remaining <= 3) return "urgent";
  return "normal";
}

function isOverdue(status, dueDate) {
  if (status !== "pending" || !dueDate) return false;
  return daysUntil(dueDate) < 0;
}

export async function buildLeadContext(leadId) {
  const [leadRes, contactsRes, stageRes, notesRes, followupsRes, rfqsRes, quotationsRes, docsRes] = await Promise.all([
    pool.query(
      `SELECT l.id, l.title, l.status AS stage, l.priority, l.estimated_value, l.source, l.expected_close_date,
              l.created_at, l.last_activity_at, l.health_score, l.company_id,
              l.estimated_value_source, l.contact_name, l.contact_phone, l.contact_email,
              c.company_name, c.industry, c.company_type, c.city, c.state, c.turnover_bucket, c.billing_address
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       WHERE l.id = $1`,
      [leadId]
    ),
    pool.query(
      `SELECT id, name, designation AS title, phone, email, is_primary
       FROM company_contacts
       WHERE company_id = (SELECT company_id FROM leads WHERE id = $1)
         AND is_active = TRUE
       ORDER BY is_primary DESC, created_at ASC`,
      [leadId]
    ),
    pool.query(
      `SELECT from_stage, to_stage, note, changed_at
       FROM lead_stage_history
       WHERE lead_id = $1
       ORDER BY changed_at DESC
       LIMIT 4`,
      [leadId]
    ),
    pool.query(
      `SELECT n.body, n.note_type, n.interaction_date, n.created_at,
              cc.name AS contact_name, cc.designation AS contact_title
       FROM notes n
       LEFT JOIN company_contacts cc ON cc.id = n.contact_id
       WHERE n.lead_id = $1
       ORDER BY n.created_at DESC
       LIMIT 6`,
      [leadId]
    ),
    pool.query(
      `SELECT f.title, f.due_date, f.priority, f.type, f.status, f.outcome, f.completed_at,
              u.full_name AS assigned_to_name
       FROM followups f
       LEFT JOIN users u ON u.id = f.assigned_to
       WHERE f.lead_id = $1
       ORDER BY COALESCE(f.completed_at, f.due_date, f.created_at) DESC`,
      [leadId]
    ),
    pool.query(
      `SELECT id, title, rfq_number, status, received_date, submission_deadline, scope_description, total_estimated_value
       FROM rfqs
       WHERE lead_id = $1 AND is_archived = FALSE
       ORDER BY created_at DESC`,
      [leadId]
    ),
    pool.query(
      `SELECT q.id, q.rfq_id, q.quote_number, q.version, q.status, q.total_amount, q.valid_until, q.sent_at, q.accepted_at,
              q.revision_note, q.rejection_reason, q.discount_amount, q.created_at, q.document_type
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       WHERE r.lead_id = $1 AND q.is_archived = FALSE AND q.document_type = 'quotation'
       ORDER BY q.created_at DESC`,
      [leadId]
    ),
    pool.query(
      `WITH lead_rfqs AS (SELECT id FROM rfqs WHERE lead_id = $1 AND is_archived = FALSE),
            lead_quotes AS (SELECT q.id FROM quotations q JOIN lead_rfqs r ON r.id = q.rfq_id WHERE q.is_archived = FALSE)
       SELECT category, COUNT(*)::int AS count
       FROM documents d
       WHERE (d.entity_type = 'lead' AND d.entity_id = $1)
          OR (d.entity_type = 'rfq' AND d.entity_id IN (SELECT id FROM lead_rfqs))
          OR (d.entity_type = 'quotation' AND d.entity_id IN (SELECT id FROM lead_quotes))
       GROUP BY category`,
      [leadId]
    )
  ]);

  const leadRow = leadRes.rows[0] ?? null;
  if (!leadRow) return null;

  const primaryContactRow = contactsRes.rows.find((c) => c.is_primary) ?? null;
  const stageLatest = stageRes.rows[0];
  const daysInCurrentStage = stageLatest?.changed_at ? diffDaysFromNow(stageLatest.changed_at) : diffDaysFromNow(leadRow.created_at);

  const noteTypeSummary = notesRes.rows.reduce((acc, row) => {
    const key = String(row.note_type ?? "general");
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const openFollowups = followupsRes.rows
    .filter((f) => f.status === "pending")
    .map((f) => ({
      title: f.title,
      due_date: toIsoDate(f.due_date),
      priority: f.priority,
      type: f.type,
      is_overdue: isOverdue(f.status, f.due_date),
      assigned_to: f.assigned_to_name ?? null
    }));

  const completedLast5 = followupsRes.rows
    .filter((f) => f.status === "completed")
    .slice(0, 5)
    .map((f) => ({
      title: f.title,
      outcome: f.outcome ?? null,
      completed_at: f.completed_at
    }));

  const overdueCount = openFollowups.filter((f) => f.is_overdue).length;

  const acceptedQuoteTotal = quotationsRes.rows
    .filter((q) => q.status === "accepted")
    .reduce((sum, q) => sum + Number(q.total_amount ?? 0), 0);

  const latestCommercialQuote = quotationsRes.rows.find((q) => Number(q.total_amount ?? 0) > 0) ?? quotationsRes.rows[0] ?? null;
  const leadEstimatedValue = leadRow.estimated_value != null && Number(leadRow.estimated_value) > 0
    ? leadRow.estimated_value
    : (latestCommercialQuote?.total_amount ?? null);

  const quotationRows = quotationsRes.rows.map((q) => ({
    quote_number: q.quote_number,
    version: q.version,
    status: q.status,
    total_amount: q.total_amount,
    valid_until: toIsoDate(q.valid_until),
    sent_at: q.sent_at,
    accepted_at: q.accepted_at,
    revision_note: q.revision_note ?? null,
    rejection_reason: q.status === "rejected" ? q.rejection_reason ?? null : null,
    days_until_expiry: q.status === "sent" ? daysUntil(q.valid_until) : null
  }));

  const latestSent = quotationRows.find((q) => q.status === "sent") ?? null;
  const revisionCount = quotationRows.reduce((max, q) => Math.max(max, Number(q.version ?? 0)), 0);

  const rfqIds = new Set(rfqsRes.rows.map((r) => r.id));
  const totalDiscountGiven = quotationsRes.rows
    .filter((q) => rfqIds.has(q.rfq_id))
    .reduce((sum, q) => sum + Number(q.discount_amount ?? 0), 0);

  const byCategory = {};
  for (const row of docsRes.rows) byCategory[row.category] = Number(row.count ?? 0);
  const totalDocs = Object.values(byCategory).reduce((sum, count) => sum + Number(count), 0);

  return {
    lead: {
      id: leadRow.id,
      title: leadRow.title,
      stage: leadRow.stage,
      priority: leadRow.priority,
      estimated_value: leadEstimatedValue,
      source: leadRow.source,
      expected_close_date: leadRow.expected_close_date,
      created_at: leadRow.created_at,
      last_activity_at: leadRow.last_activity_at,
      health_score: leadRow.health_score,
      days_since_activity: diffDaysFromNow(leadRow.last_activity_at),
      days_in_current_stage: daysInCurrentStage,
      estimated_value_source: leadRow.estimated_value != null && Number(leadRow.estimated_value) > 0 ? "lead" : (latestCommercialQuote?.total_amount != null ? "quotation" : null)
    },
    company: {
      company_name: leadRow.company_name,
      industry: leadRow.industry,
      company_type: leadRow.company_type,
      city: leadRow.city,
      state: leadRow.state,
      turnover_bucket: leadRow.turnover_bucket,
      billing_address: leadRow.billing_address
    },
    primary_contact: primaryContactRow
      ? { name: primaryContactRow.name, title: primaryContactRow.title, phone: primaryContactRow.phone, email: primaryContactRow.email }
      : null,
    lead_contacts: contactsRes.rows.map((c) => ({ name: c.name, title: c.title, phone: c.phone })),
    stage_history: stageRes.rows.map((row) => ({
      from_stage: row.from_stage,
      to_stage: row.to_stage,
      note: row.note ?? null,
      changed_at: row.changed_at
    })),
    notes: notesRes.rows.map((row) => ({
      body: truncate(row.body, 400),
      note_type: row.note_type,
      contact_person: row.contact_name ? { name: row.contact_name, title: row.contact_title ?? null } : null,
      interaction_date: toIsoDate(row.interaction_date),
      created_at: row.created_at
    })),
    note_type_summary: noteTypeSummary,
    follow_ups: {
      open: openFollowups,
      completed_last_5: completedLast5,
      overdue_count: overdueCount
    },
    rfqs: rfqsRes.rows.map((row) => ({
        id: row.id,
        title: row.title,
        rfq_number: row.rfq_number,
        status: row.status,
        received_date: toIsoDate(row.received_date),
        submission_deadline: toIsoDate(row.submission_deadline),
        deadline_urgency: deadlineUrgency(row.status, row.submission_deadline),
        scope_description: truncate(row.scope_description, 300),
        total_estimated_value: row.total_estimated_value
      })),
    rfq_summary: {
      total_count: rfqsRes.rows.length,
      active_count: rfqsRes.rows.filter((r) => !["won", "lost", "cancelled"].includes(String(r.status))).length,
      won_count: rfqsRes.rows.filter((r) => r.status === "won").length,
      lost_count: rfqsRes.rows.filter((r) => r.status === "lost").length,
      total_quoted_value: acceptedQuoteTotal
    },
    quotations: quotationRows,
    quotation_summary: {
      total_sent: quotationRows.filter((q) => q.status === "sent").length,
      total_accepted: quotationRows.filter((q) => q.status === "accepted").length,
      total_rejected: quotationRows.filter((q) => q.status === "rejected").length,
      latest_sent_quote_number: latestSent?.quote_number ?? null,
      latest_sent_quote_value: latestSent?.total_amount ?? null,
      latest_sent_quote_days_until_expiry: latestSent?.days_until_expiry ?? null,
      total_discount_given: totalDiscountGiven,
      revision_count: revisionCount
    },
    documents: {
      total_count: totalDocs,
      by_category: byCategory
    },
    current_date: new Date().toISOString().slice(0, 10),
    meta: {
      estimated_value_source: leadRow.estimated_value_source ?? null,
      legacy_contact: {
        name: leadRow.contact_name ?? null,
        phone: leadRow.contact_phone ?? null,
        email: leadRow.contact_email ?? null
      }
    }
  };
}
