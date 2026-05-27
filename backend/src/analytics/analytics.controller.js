import { pool } from "../config/database.js";
import { sendSuccess } from "../utils/api-response.js";

const RANGE_SQL = {
  all: null,
  "30d": "NOW() - INTERVAL '30 days'",
  "90d": "NOW() - INTERVAL '90 days'",
  this_month: "date_trunc('month', NOW())"
};

function normalizeRange(raw) {
  const key = String(raw ?? "all").toLowerCase();
  return Object.prototype.hasOwnProperty.call(RANGE_SQL, key) ? key : "all";
}

function num(value, digits = 2) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(digits));
}

function int(value) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.trunc(n));
}

function pct(part, total) {
  if (!total) return 0;
  return num((Number(part || 0) / Number(total || 1)) * 100, 2);
}

function toDateOnly(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function diffDays(target, base = new Date()) {
  const lhs = toDateOnly(target);
  const rhs = toDateOnly(base);
  if (!lhs || !rhs) return null;
  return Math.round((lhs.getTime() - rhs.getTime()) / (1000 * 60 * 60 * 24));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function buildForecastReason(row) {
  const reasons = [];
  if (row.expected_close_in_days !== null && row.expected_close_in_days <= 14 && row.expected_close_in_days >= 0) {
    reasons.push("expected close is within the next 14 days");
  } else if (row.expected_close_in_days !== null && row.expected_close_in_days < 0) {
    reasons.push("expected close date has slipped past due");
  }

  if (row.status === "negotiation") reasons.push("deal is already in negotiation");
  else if (row.status === "proposal_sent") reasons.push("commercial proposal is already with the customer");
  else if (row.status === "qualified") reasons.push("lead is qualified but still pre-proposal");

  if (row.latest_quote_status === "under_negotiation") reasons.push("quotation is actively under negotiation");
  else if (row.latest_quote_status === "sent") reasons.push("quotation has been sent and is awaiting response");

  if (row.quote_expires_in_days !== null && row.quote_expires_in_days >= 0 && row.quote_expires_in_days <= 7) {
    reasons.push("quotation validity is close to expiry");
  }

  if (row.health_score !== null && row.health_score >= 75) reasons.push("health score is strong");
  else if (row.health_score !== null && row.health_score < 45) reasons.push("health score is weak");

  if (row.days_since_last_activity !== null && row.days_since_last_activity >= 14) {
    reasons.push("activity has gone stale for over two weeks");
  }

  if (row.overdue_followups > 0) reasons.push("there are overdue follow-ups");
  if (row.total_followups > 0 && row.completed_followups === 0) reasons.push("no follow-up has been completed yet");

  return reasons.slice(0, 3).join("; ");
}

function scoreForecastLead(row) {
  let score = 35;

  if (row.status === "negotiation") score += 24;
  else if (row.status === "proposal_sent") score += 16;
  else if (row.status === "qualified") score += 8;

  if (row.latest_quote_status === "under_negotiation") score += 18;
  else if (row.latest_quote_status === "sent") score += 12;
  else if (row.latest_quote_status === "draft") score -= 10;

  if (row.health_score !== null) {
    if (row.health_score >= 80) score += 18;
    else if (row.health_score >= 65) score += 10;
    else if (row.health_score >= 50) score += 4;
    else if (row.health_score < 35) score -= 18;
    else if (row.health_score < 50) score -= 10;
  }

  if (row.expected_close_in_days !== null) {
    if (row.expected_close_in_days >= 0 && row.expected_close_in_days <= 7) score += 14;
    else if (row.expected_close_in_days <= 21) score += 8;
    else if (row.expected_close_in_days > 45) score -= 8;
    else if (row.expected_close_in_days < 0) score -= 14;
  }

  if (row.days_since_last_activity !== null) {
    if (row.days_since_last_activity <= 3) score += 8;
    else if (row.days_since_last_activity <= 7) score += 4;
    else if (row.days_since_last_activity >= 21) score -= 18;
    else if (row.days_since_last_activity >= 14) score -= 10;
  }

  if (row.overdue_followups > 0) score -= Math.min(12, row.overdue_followups * 4);
  if (row.quote_expires_in_days !== null && row.quote_expires_in_days < 0) score -= 10;
  else if (row.quote_expires_in_days !== null && row.quote_expires_in_days <= 7) score -= 4;

  return clamp(Math.round(score), 5, 95);
}

function rangeFilter(alias, column, rangeSql) {
  if (!rangeSql) return "";
  return ` AND ${alias}.${column} >= ${rangeSql}`;
}

async function queryOne(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows[0] ?? {};
}

export function overview(req, res, next) {
  void (async () => {
    const range = normalizeRange(req.query.range);
    const rangeSql = RANGE_SQL[range];

    const leadFilter = `WHERE l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("l", "created_at", rangeSql)}`;
    const rfqFilter = `WHERE r.is_archived = FALSE AND l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("r", "created_at", rangeSql)}`;
    const quoteFilter = `WHERE q.is_archived = FALSE AND r.is_archived = FALSE AND l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("q", "created_at", rangeSql)}`;

    const revenuePromise = queryOne(
      `SELECT
         COALESCE(SUM(COALESCE(l.estimated_value, 0)), 0) AS total_pipeline_value,
         COALESCE(SUM(CASE WHEN l.status NOT IN ('won', 'lost') THEN COALESCE(l.estimated_value, 0) ELSE 0 END), 0) AS open_pipeline_value,
         COALESCE(SUM(CASE WHEN l.status = 'won' THEN COALESCE(l.estimated_value, 0) ELSE 0 END), 0) AS won_value,
         COALESCE((
           SELECT SUM(COALESCE(q.total_amount, 0))
           FROM quotations q
           JOIN rfqs r ON r.id = q.rfq_id
           JOIN leads l2 ON l2.id = r.lead_id
           LEFT JOIN companies c2 ON c2.id = l2.company_id
           WHERE q.is_archived = FALSE AND q.status = 'accepted'
             AND r.is_archived = FALSE AND l2.is_archived = FALSE AND COALESCE(c2.is_archived, FALSE) = FALSE
             ${rangeFilter("q", "created_at", rangeSql)}
         ), 0) AS accepted_quotation_value,
         COALESCE(AVG(NULLIF(l.estimated_value, 0)), 0) AS average_deal_value
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       ${leadFilter}`
    );

    const leadsPromise = queryOne(
      `WITH lead_base AS (
         SELECT l.*
         FROM leads l
         LEFT JOIN companies c ON c.id = l.company_id
         ${leadFilter}
       )
       SELECT
         COUNT(*)::int AS total_leads,
         COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost'))::int AS open_leads,
         COUNT(*) FILTER (WHERE status = 'won')::int AS won_leads,
         COUNT(*) FILTER (WHERE status = 'lost')::int AS lost_leads,
         COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost') AND (last_activity_at IS NULL OR last_activity_at < NOW() - INTERVAL '14 days'))::int AS stale_leads,
         COALESCE((SELECT json_agg(x) FROM (SELECT status AS key, COUNT(*)::int AS value FROM lead_base GROUP BY status ORDER BY status) x), '[]'::json) AS leads_by_stage,
         COALESCE((SELECT json_agg(x) FROM (SELECT priority AS key, COUNT(*)::int AS value FROM lead_base GROUP BY priority ORDER BY priority) x), '[]'::json) AS leads_by_priority
       FROM lead_base`
    );

    const rfqsPromise = queryOne(
      `WITH rfq_base AS (
         SELECT r.*
         FROM rfqs r
         JOIN leads l ON l.id = r.lead_id
         LEFT JOIN companies c ON c.id = l.company_id
         ${rfqFilter}
       )
       SELECT
         COUNT(*)::int AS total_rfqs,
         COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost', 'cancelled'))::int AS open_rfqs,
         COUNT(*) FILTER (WHERE status = 'won')::int AS won_rfqs,
         COUNT(*) FILTER (WHERE status = 'lost')::int AS lost_rfqs,
         COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost', 'cancelled') AND submission_deadline IS NOT NULL AND submission_deadline <= CURRENT_DATE + INTERVAL '3 days' AND submission_deadline >= CURRENT_DATE)::int AS urgent_rfqs,
         COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost', 'cancelled') AND submission_deadline IS NOT NULL AND submission_deadline < CURRENT_DATE)::int AS overdue_rfqs,
         COALESCE((SELECT json_agg(x) FROM (SELECT status AS key, COUNT(*)::int AS value FROM rfq_base GROUP BY status ORDER BY status) x), '[]'::json) AS rfqs_by_status
       FROM rfq_base`
    );

    const quotationsPromise = queryOne(
      `WITH quote_base AS (
         SELECT q.*, CASE WHEN q.status IN ('sent', 'under_negotiation') AND q.valid_until < CURRENT_DATE THEN 'expired' ELSE q.status END AS effective_status
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         LEFT JOIN companies c ON c.id = l.company_id
         ${quoteFilter}
       )
       SELECT
         COUNT(*)::int AS total_quotations,
         COUNT(*) FILTER (WHERE status = 'draft')::int AS draft_quotations,
         COUNT(*) FILTER (WHERE status = 'sent')::int AS sent_quotations,
         COUNT(*) FILTER (WHERE status = 'accepted')::int AS accepted_quotations,
         COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_quotations,
         COUNT(*) FILTER (WHERE status IN ('sent', 'under_negotiation') AND valid_until BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days')::int AS expiring_soon_quotations,
         COUNT(*) FILTER (WHERE effective_status = 'expired')::int AS expired_quotations,
         COALESCE(AVG(NULLIF(total_amount, 0)), 0) AS average_quotation_value,
         COALESCE((SELECT json_agg(x) FROM (SELECT effective_status AS key, COUNT(*)::int AS value FROM quote_base GROUP BY effective_status ORDER BY effective_status) x), '[]'::json) AS quotations_by_status
       FROM quote_base`
    );

    const activityPromise = queryOne(
      `SELECT
         (
           SELECT COUNT(*)::int
           FROM notes n
           JOIN leads l ON l.id = n.lead_id
           LEFT JOIN companies c ON c.id = l.company_id
           WHERE l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("n", "created_at", rangeSql)}
         ) AS notes_count,
         (
           SELECT COUNT(*)::int
           FROM followups f
           JOIN leads l ON l.id = f.lead_id
           LEFT JOIN companies c ON c.id = l.company_id
           WHERE l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("f", "created_at", rangeSql)}
         ) AS followups_total,
         (
           SELECT COUNT(*)::int
           FROM followups f
           JOIN leads l ON l.id = f.lead_id
           LEFT JOIN companies c ON c.id = l.company_id
           WHERE f.status = 'completed' AND l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("f", "created_at", rangeSql)}
         ) AS followups_completed,
         (
           SELECT COUNT(*)::int
           FROM followups f
           JOIN leads l ON l.id = f.lead_id
           LEFT JOIN companies c ON c.id = l.company_id
           WHERE f.status = 'pending' AND f.due_date < CURRENT_DATE AND l.is_archived = FALSE AND COALESCE(c.is_archived, FALSE) = FALSE${rangeFilter("f", "created_at", rangeSql)}
         ) AS followups_overdue,
         (
           SELECT COUNT(*)::int
           FROM documents d
           LEFT JOIN leads l ON d.entity_type = 'lead' AND d.entity_id = l.id
           LEFT JOIN rfqs r ON d.entity_type = 'rfq' AND d.entity_id = r.id
           LEFT JOIN quotations q ON d.entity_type = 'quotation' AND d.entity_id = q.id
           LEFT JOIN rfqs rq ON q.rfq_id = rq.id
           LEFT JOIN leads lr ON r.lead_id = lr.id
           LEFT JOIN leads lq ON rq.lead_id = lq.id
           LEFT JOIN companies cl ON cl.id = l.company_id
           LEFT JOIN companies clr ON clr.id = lr.company_id
           LEFT JOIN companies clq ON clq.id = lq.company_id
           WHERE COALESCE(l.is_archived, FALSE) = FALSE AND COALESCE(lr.is_archived, FALSE) = FALSE AND COALESCE(lq.is_archived, FALSE) = FALSE
             AND COALESCE(r.is_archived, FALSE) = FALSE AND COALESCE(rq.is_archived, FALSE) = FALSE AND COALESCE(q.is_archived, FALSE) = FALSE
             AND COALESCE(cl.is_archived, FALSE) = FALSE AND COALESCE(clr.is_archived, FALSE) = FALSE AND COALESCE(clq.is_archived, FALSE) = FALSE
             ${rangeFilter("d", "created_at", rangeSql)}
         ) AS documents_count`
    );

    const healthPromise = queryOne(
      `SELECT
         COALESCE(AVG(COALESCE(l.health_score, 0)), 0) AS average_health_score,
         COUNT(*) FILTER (WHERE COALESCE(l.health_score, 0) >= 70)::int AS healthy_deals,
         COUNT(*) FILTER (WHERE COALESCE(l.health_score, 0) >= 40 AND COALESCE(l.health_score, 0) < 70)::int AS at_risk_deals,
         COUNT(*) FILTER (WHERE COALESCE(l.health_score, 0) < 40)::int AS critical_deals
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       ${leadFilter}`
    );

    const paymentsSummaryPromise = queryOne(
      `WITH payment_base AS (
         SELECT pr.*, c.company_name
         FROM payments_received pr
         LEFT JOIN companies c ON c.id = pr.company_id
         WHERE pr.is_archived = FALSE${rangeFilter("pr", "payment_date", rangeSql)}
       ),
       invoice_base AS (
         SELECT q.id,
                q.quote_number,
                q.total_amount,
                q.amount_received,
                q.due_date,
                q.payment_status,
                l.title AS lead_title,
                c.id AS company_id,
                c.company_name
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         LEFT JOIN companies c ON c.id = l.company_id
         ${quoteFilter} AND q.document_type = 'invoice'
       )
       SELECT
         (SELECT COUNT(*)::int FROM payment_base) AS total_receipts,
         (SELECT COALESCE(SUM(amount), 0) FROM payment_base) AS collected_value,
         (SELECT COALESCE(SUM(unapplied_amount), 0) FROM payment_base) AS unapplied_value,
         (SELECT COUNT(*)::int FROM invoice_base WHERE GREATEST(COALESCE(total_amount, 0) - COALESCE(amount_received, 0), 0) > 0.009) AS outstanding_invoices_count,
         (SELECT COALESCE(SUM(GREATEST(COALESCE(total_amount, 0) - COALESCE(amount_received, 0), 0)), 0) FROM invoice_base) AS outstanding_receivables_value,
         (SELECT COUNT(*)::int FROM invoice_base WHERE payment_status = 'overdue' AND GREATEST(COALESCE(total_amount, 0) - COALESCE(amount_received, 0), 0) > 0.009) AS overdue_invoices_count,
         (SELECT COALESCE(SUM(GREATEST(COALESCE(total_amount, 0) - COALESCE(amount_received, 0), 0)), 0) FROM invoice_base WHERE payment_status = 'overdue') AS overdue_receivables_value`
    );

    const paymentModesPromise = pool.query(
      `SELECT
          COALESCE(NULLIF(pr.payment_mode, ''), 'unclassified') AS key,
          COUNT(*)::int AS value,
          COALESCE(SUM(pr.amount), 0) AS amount
       FROM payments_received pr
       WHERE pr.is_archived = FALSE${rangeFilter("pr", "payment_date", rangeSql)}
       GROUP BY 1
       ORDER BY amount DESC, key ASC`
    );

    const paymentMonthsPromise = pool.query(
      `SELECT
          to_char(date_trunc('month', pr.payment_date), 'Mon YYYY') AS key,
          COUNT(*)::int AS value,
          COALESCE(SUM(pr.amount), 0) AS amount,
          date_trunc('month', pr.payment_date) AS month_sort
       FROM payments_received pr
       WHERE pr.is_archived = FALSE${rangeFilter("pr", "payment_date", rangeSql)}
       GROUP BY 1, 4
       ORDER BY month_sort ASC
       LIMIT 6`
    );

    const recentReceiptsPromise = pool.query(
      `SELECT
          pr.id,
          pr.payment_number,
          pr.customer_display_name,
          c.company_name,
          pr.payment_date,
          pr.amount,
          pr.unapplied_amount,
          pr.payment_mode,
          pr.reference_number
       FROM payments_received pr
       LEFT JOIN companies c ON c.id = pr.company_id
       WHERE pr.is_archived = FALSE${rangeFilter("pr", "payment_date", rangeSql)}
       ORDER BY pr.payment_date DESC, pr.created_at DESC
       LIMIT 5`
    );

    const overdueInvoicesPromise = pool.query(
      `SELECT
          q.id,
          q.quote_number,
          l.title AS lead_title,
          c.id AS company_id,
          c.company_name,
          q.due_date,
          q.total_amount,
          q.amount_received,
          GREATEST(COALESCE(q.total_amount, 0) - COALESCE(q.amount_received, 0), 0) AS outstanding_amount
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       ${quoteFilter} AND q.document_type = 'invoice'
         AND q.due_date IS NOT NULL
         AND q.due_date < CURRENT_DATE
         AND GREATEST(COALESCE(q.total_amount, 0) - COALESCE(q.amount_received, 0), 0) > 0.009
       ORDER BY q.due_date ASC, outstanding_amount DESC
       LIMIT 5`
    );

    const topCompaniesPromise = pool.query(
      `SELECT c.id, c.company_name, COALESCE(SUM(COALESCE(l.estimated_value, 0)), 0) AS pipeline_value, COUNT(l.id)::int AS lead_count
       FROM companies c
       JOIN leads l ON l.company_id = c.id
       WHERE c.is_archived = FALSE AND l.is_archived = FALSE${rangeFilter("l", "created_at", rangeSql)}
       GROUP BY c.id, c.company_name
       ORDER BY pipeline_value DESC, c.company_name ASC
       LIMIT 5`
    );

    const topOpenLeadsPromise = pool.query(
      `SELECT l.id, l.title, l.status, l.priority, l.estimated_value, l.expected_close_date, l.health_score, c.id AS company_id, c.company_name
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       ${leadFilter} AND l.status NOT IN ('won', 'lost')
       ORDER BY COALESCE(l.estimated_value, 0) DESC, l.created_at DESC
       LIMIT 5`
    );

    const topUrgentRfqsPromise = pool.query(
      `SELECT r.id, r.rfq_number, r.title, r.status, r.submission_deadline, r.total_estimated_value, l.id AS lead_id, l.title AS lead_title, c.id AS company_id, c.company_name
       FROM rfqs r
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       ${rfqFilter} AND r.status NOT IN ('won', 'lost', 'cancelled')
       ORDER BY CASE WHEN r.submission_deadline < CURRENT_DATE THEN 0 ELSE 1 END,
                r.submission_deadline ASC NULLS LAST,
                r.created_at DESC
       LIMIT 5`
    );

    const topExpiringQuotesPromise = pool.query(
      `SELECT q.id, q.quote_number, q.status, q.valid_until, q.total_amount, r.id AS rfq_id, l.id AS lead_id, l.title AS lead_title, c.id AS company_id, c.company_name
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       ${quoteFilter} AND q.status IN ('sent', 'under_negotiation')
       ORDER BY q.valid_until ASC NULLS LAST, q.created_at DESC
       LIMIT 5`
    );

    const topRiskyLeadsPromise = pool.query(
      `SELECT l.id, l.title, l.status, l.priority, l.health_score, l.last_activity_at, l.estimated_value, c.id AS company_id, c.company_name
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       ${leadFilter} AND l.status NOT IN ('won', 'lost')
         AND COALESCE(l.health_score, 0) < 70
       ORDER BY COALESCE(l.health_score, 0) ASC, COALESCE(l.estimated_value, 0) DESC, l.created_at DESC
       LIMIT 5`
    );

    const forecastLeadsPromise = pool.query(
      `WITH latest_quotes AS (
         SELECT DISTINCT ON (r.lead_id)
                r.lead_id,
                q.id AS quotation_id,
                q.quote_number,
                q.status AS latest_quote_status,
                q.total_amount AS latest_quote_amount,
                q.valid_until
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         WHERE q.is_archived = FALSE AND r.is_archived = FALSE
         ORDER BY r.lead_id, q.created_at DESC
       ),
       followup_stats AS (
         SELECT f.lead_id,
                COUNT(*)::int AS total_followups,
                COUNT(*) FILTER (WHERE f.status = 'completed')::int AS completed_followups,
                COUNT(*) FILTER (WHERE f.status = 'pending' AND f.due_date < CURRENT_DATE)::int AS overdue_followups
         FROM followups f
         GROUP BY f.lead_id
       )
       SELECT l.id,
              l.title,
              l.status,
              l.priority,
              COALESCE(l.estimated_value, 0) AS estimated_value,
              l.expected_close_date,
              l.health_score,
              l.last_activity_at,
              c.id AS company_id,
              c.company_name,
              u.id AS owner_id,
              u.full_name AS owner_name,
              q.quotation_id,
              q.quote_number,
              q.latest_quote_status,
              COALESCE(q.latest_quote_amount, 0) AS latest_quote_amount,
              q.valid_until AS quote_valid_until,
              COALESCE(f.total_followups, 0) AS total_followups,
              COALESCE(f.completed_followups, 0) AS completed_followups,
              COALESCE(f.overdue_followups, 0) AS overdue_followups
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = l.owner_id
       LEFT JOIN latest_quotes q ON q.lead_id = l.id
       LEFT JOIN followup_stats f ON f.lead_id = l.id
       ${leadFilter} AND l.status NOT IN ('won', 'lost')
       ORDER BY COALESCE(l.estimated_value, 0) DESC, l.created_at DESC`
    );

    const [
      revenueRow,
      leadsRow,
      rfqsRow,
      quotesRow,
      activityRow,
      healthRow,
      topCompanies,
      topOpenLeads,
      topUrgentRfqs,
      topExpiringQuotes,
      topRiskyLeads,
      forecastLeadRows,
      paymentsSummaryRow,
      paymentModesRows,
      paymentMonthsRows,
      recentReceiptsRows,
      overdueInvoicesRows
    ] = await Promise.all([
      revenuePromise,
      leadsPromise,
      rfqsPromise,
      quotationsPromise,
      activityPromise,
      healthPromise,
      topCompaniesPromise,
      topOpenLeadsPromise,
      topUrgentRfqsPromise,
      topExpiringQuotesPromise,
      topRiskyLeadsPromise,
      forecastLeadsPromise,
      paymentsSummaryPromise,
      paymentModesPromise,
      paymentMonthsPromise,
      recentReceiptsPromise,
      overdueInvoicesPromise
    ]);

    const totalLeads = int(leadsRow.total_leads);
    const totalRfqs = int(rfqsRow.total_rfqs);
    const decisionQuotes = int(quotesRow.accepted_quotations) + int(quotesRow.rejected_quotations);
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();
    const forecastRows = forecastLeadRows.rows.map((row) => {
      const expectedCloseInDays = diffDays(row.expected_close_date);
      const quoteExpiresInDays = diffDays(row.quote_valid_until);
      const daysSinceLastActivity = row.last_activity_at ? Math.max(0, -diffDays(row.last_activity_at)) : null;
      const forecastContext = {
        ...row,
        expected_close_in_days: expectedCloseInDays,
        quote_expires_in_days: quoteExpiresInDays,
        days_since_last_activity: daysSinceLastActivity
      };
      const confidenceScore = scoreForecastLead(forecastContext);
      const closeDate = toDateOnly(row.expected_close_date);
      const likelyThisMonth =
        Boolean(closeDate) &&
        closeDate >= monthStart &&
        closeDate <= monthEnd &&
        confidenceScore >= 60;
      const atRisk =
        Number(row.estimated_value ?? 0) > 0 &&
        (confidenceScore < 45 ||
          row.overdue_followups > 0 ||
          (expectedCloseInDays !== null && expectedCloseInDays < 0) ||
          (daysSinceLastActivity !== null && daysSinceLastActivity >= 14));

      return {
        ...forecastContext,
        forecast_value: Number(row.estimated_value ?? 0) > 0 ? Number(row.estimated_value ?? 0) : Number(row.latest_quote_amount ?? 0),
        confidence_score: confidenceScore,
        confidence_label: confidenceScore >= 75 ? "high" : confidenceScore >= 55 ? "medium" : "low",
        confidence_reason: buildForecastReason(forecastContext),
        weighted_value: num((Number(row.estimated_value ?? 0) > 0 ? Number(row.estimated_value ?? 0) : Number(row.latest_quote_amount ?? 0)) * (confidenceScore / 100)),
        likely_this_month: likelyThisMonth,
        at_risk: atRisk
      };
    });

    const forecastByRep = Object.values(
      forecastRows.reduce((acc, row) => {
        const key = row.owner_id ?? `unassigned:${row.owner_name ?? "Unassigned"}`;
        if (!acc[key]) {
          acc[key] = { key: row.owner_name ?? "Unassigned", value: 0, weighted_value: 0, lead_count: 0 };
        }
        acc[key].value += Number(row.forecast_value ?? 0);
        acc[key].weighted_value += Number(row.weighted_value ?? 0);
        acc[key].lead_count += 1;
        return acc;
      }, {})
    )
      .map((item) => ({ ...item, value: num(item.value), weighted_value: num(item.weighted_value) }))
      .sort((a, b) => b.weighted_value - a.weighted_value)
      .slice(0, 6);

    const forecastByCompany = Object.values(
      forecastRows.reduce((acc, row) => {
        const key = row.company_id ?? `company:${row.company_name ?? "Unknown"}`;
        if (!acc[key]) {
          acc[key] = { id: row.company_id, key: row.company_name ?? "Unknown", value: 0, weighted_value: 0, lead_count: 0 };
        }
        acc[key].value += Number(row.forecast_value ?? 0);
        acc[key].weighted_value += Number(row.weighted_value ?? 0);
        acc[key].lead_count += 1;
        return acc;
      }, {})
    )
      .map((item) => ({ ...item, value: num(item.value), weighted_value: num(item.weighted_value) }))
      .sort((a, b) => b.weighted_value - a.weighted_value)
      .slice(0, 6);

    const forecastByStage = Object.values(
      forecastRows.reduce((acc, row) => {
        if (!acc[row.status]) {
          acc[row.status] = { key: row.status, value: 0, weighted_value: 0, lead_count: 0, average_confidence: 0 };
        }
        acc[row.status].value += Number(row.forecast_value ?? 0);
        acc[row.status].weighted_value += Number(row.weighted_value ?? 0);
        acc[row.status].lead_count += 1;
        acc[row.status].average_confidence += Number(row.confidence_score ?? 0);
        return acc;
      }, {})
    )
      .map((item) => ({
        ...item,
        value: num(item.value),
        weighted_value: num(item.weighted_value),
        average_confidence: item.lead_count ? num(item.average_confidence / item.lead_count) : 0
      }))
      .sort((a, b) => b.weighted_value - a.weighted_value);

    const likelyCloseRows = forecastRows
      .filter((row) => row.likely_this_month)
      .sort((a, b) => b.confidence_score - a.confidence_score || b.forecast_value - a.forecast_value);

    const atRiskRows = forecastRows
      .filter((row) => row.at_risk)
      .sort((a, b) => a.confidence_score - b.confidence_score || b.forecast_value - a.forecast_value);

    const weightedForecastValue = forecastRows.reduce((sum, row) => sum + Number(row.weighted_value ?? 0), 0);
    const likelyCloseValue = likelyCloseRows.reduce((sum, row) => sum + Number(row.forecast_value ?? 0), 0);
    const atRiskValue = atRiskRows.reduce((sum, row) => sum + Number(row.forecast_value ?? 0), 0);
    const averageConfidenceScore = forecastRows.length
      ? num(forecastRows.reduce((sum, row) => sum + Number(row.confidence_score ?? 0), 0) / forecastRows.length)
      : 0;

    sendSuccess(res, {
      range,
      revenue: {
        total_pipeline_value: num(revenueRow.total_pipeline_value),
        open_pipeline_value: num(revenueRow.open_pipeline_value),
        won_value: num(revenueRow.won_value),
        accepted_quotation_value: num(revenueRow.accepted_quotation_value),
        average_deal_value: num(revenueRow.average_deal_value)
      },
      leads: {
        total_leads: totalLeads,
        open_leads: int(leadsRow.open_leads),
        won_leads: int(leadsRow.won_leads),
        lost_leads: int(leadsRow.lost_leads),
        stale_leads: int(leadsRow.stale_leads),
        leads_by_stage: leadsRow.leads_by_stage ?? [],
        leads_by_priority: leadsRow.leads_by_priority ?? [],
        conversion_rate: pct(leadsRow.won_leads, totalLeads)
      },
      rfqs: {
        total_rfqs: totalRfqs,
        open_rfqs: int(rfqsRow.open_rfqs),
        won_rfqs: int(rfqsRow.won_rfqs),
        lost_rfqs: int(rfqsRow.lost_rfqs),
        urgent_rfqs: int(rfqsRow.urgent_rfqs),
        overdue_rfqs: int(rfqsRow.overdue_rfqs),
        rfq_win_rate: pct(rfqsRow.won_rfqs, totalRfqs),
        rfqs_by_status: rfqsRow.rfqs_by_status ?? []
      },
      quotations: {
        total_quotations: int(quotesRow.total_quotations),
        draft_quotations: int(quotesRow.draft_quotations),
        sent_quotations: int(quotesRow.sent_quotations),
        accepted_quotations: int(quotesRow.accepted_quotations),
        rejected_quotations: int(quotesRow.rejected_quotations),
        expiring_soon_quotations: int(quotesRow.expiring_soon_quotations),
        expired_quotations: int(quotesRow.expired_quotations),
        average_quotation_value: num(quotesRow.average_quotation_value),
        quote_acceptance_rate: pct(quotesRow.accepted_quotations, decisionQuotes),
        quotations_by_status: quotesRow.quotations_by_status ?? []
      },
      activity: {
        notes_count: int(activityRow.notes_count),
        followups_total: int(activityRow.followups_total),
        followups_completed: int(activityRow.followups_completed),
        followups_overdue: int(activityRow.followups_overdue),
        documents_count: int(activityRow.documents_count)
      },
      payments: {
        total_receipts: int(paymentsSummaryRow.total_receipts),
        collected_value: num(paymentsSummaryRow.collected_value),
        unapplied_value: num(paymentsSummaryRow.unapplied_value),
        outstanding_invoices_count: int(paymentsSummaryRow.outstanding_invoices_count),
        outstanding_receivables_value: num(paymentsSummaryRow.outstanding_receivables_value),
        overdue_invoices_count: int(paymentsSummaryRow.overdue_invoices_count),
        overdue_receivables_value: num(paymentsSummaryRow.overdue_receivables_value),
        receipts_by_mode: paymentModesRows.rows.map((row) => ({ key: row.key, value: int(row.value), amount: num(row.amount) })),
        receipts_by_month: paymentMonthsRows.rows.map((row) => ({ key: row.key, value: int(row.value), amount: num(row.amount) })),
        recent_receipts: recentReceiptsRows.rows,
        overdue_invoices: overdueInvoicesRows.rows
      },
      ai_health: {
        average_health_score: num(healthRow.average_health_score),
        healthy_deals: int(healthRow.healthy_deals),
        at_risk_deals: int(healthRow.at_risk_deals),
        critical_deals: int(healthRow.critical_deals)
      },
      forecast: {
        weighted_forecast_value: num(weightedForecastValue),
        likely_close_this_month_value: num(likelyCloseValue),
        likely_close_this_month_count: likelyCloseRows.length,
        at_risk_revenue_value: num(atRiskValue),
        at_risk_deals_count: atRiskRows.length,
        average_confidence_score: averageConfidenceScore,
        forecast_by_rep: forecastByRep,
        forecast_by_company: forecastByCompany,
        forecast_by_stage: forecastByStage,
        top_likely_deals: likelyCloseRows.slice(0, 5),
        top_at_risk_deals: atRiskRows.slice(0, 5),
        top_confidence_deals: [...forecastRows]
          .sort((a, b) => b.confidence_score - a.confidence_score || b.forecast_value - a.forecast_value)
          .slice(0, 5)
      },
      top_lists: {
        top_companies_by_value: topCompanies.rows,
        top_open_leads: topOpenLeads.rows,
        top_urgent_rfqs: topUrgentRfqs.rows,
        top_expiring_quotations: topExpiringQuotes.rows,
        top_risky_leads: topRiskyLeads.rows
      }
    });
  })().catch(next);
}
