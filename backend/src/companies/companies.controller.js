import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendList, sendSuccess } from "../utils/api-response.js";
import { createSchema, updateSchema } from "./companies.validation.js";

function pickPagination(query) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function sanitizeCompanyPayload(payload) {
  const body = { ...payload };
  Object.keys(body).forEach((key) => {
    if (body[key] === undefined) {
      delete body[key];
    }
  });
  return body;
}

export function getAll(req, res, next) {
  void (async () => {
    const search = (req.query.search ?? "").toString().trim();
    const { page, limit, offset } = pickPagination(req.query);
    const where = [];
    const params = [];
    where.push("c.is_archived = FALSE");
    if (search) {
      params.push(`%${search}%`);
      where.push(`(company_name ILIKE $${params.length} OR industry ILIKE $${params.length} OR city ILIKE $${params.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM companies c ${whereSql}`,
      params
    );
    params.push(limit, offset);
    const rows = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM leads l WHERE l.company_id = c.id) AS open_leads_count,
              (SELECT MAX(l.last_activity_at) FROM leads l WHERE l.company_id = c.id) AS last_activity_at
       FROM companies c
       ${whereSql}
       ORDER BY c.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    sendList(res, rows.rows, totalRes.rows[0]?.total ?? 0, page, limit);
  })().catch(next);
}

export function create(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      throw new HttpError(401, "Unauthorized");
    }
    const body = createSchema.parse(req.body);
    const clean = sanitizeCompanyPayload(body);
    const fields = Object.keys(clean);
    const values = Object.values(clean);
    const columns = ["created_by", ...fields];
    const params = [auth.userId, ...values];
    const placeholders = params.map((_, idx) => `$${idx + 1}`);
    const result = await pool.query(
      `INSERT INTO companies (${columns.join(", ")})
       VALUES (${placeholders.join(", ")})
       RETURNING *`,
      params
    );
    sendSuccess(res, result.rows[0], 201);
  })().catch(next);
}

export function getById(req, res, next) {
  void (async () => {
    const result = await pool.query("SELECT * FROM companies WHERE id = $1", [req.params.id]);
    const row = result.rows[0];
    if (!row) {
      throw new HttpError(404, "Company not found");
    }
    sendSuccess(res, row);
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    const body = updateSchema.parse(req.body);
    const clean = sanitizeCompanyPayload(body);
    const keys = Object.keys(clean);
    if (!keys.length) {
      throw new HttpError(400, "No fields to update");
    }
    const setSql = keys.map((key, idx) => `${key} = $${idx + 2}`).join(", ");
    const params = [req.params.id, ...keys.map((k) => clean[k])];
    const result = await pool.query(
      `UPDATE companies
       SET ${setSql}
       WHERE id = $1
       RETURNING *`,
      params
    );
    const row = result.rows[0];
    if (!row) {
      throw new HttpError(404, "Company not found");
    }
    sendSuccess(res, row);
  })().catch(next);
}

export function remove(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) throw new HttpError(401, "Unauthorized");
    const mode = String(req.query.mode ?? "").toLowerCase();
    if (mode === "delete") {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const companyCheck = await client.query(
          "SELECT id FROM companies WHERE id = $1",
          [req.params.id]
        );
        if (!companyCheck.rows[0]) {
          throw new HttpError(404, "Company not found");
        }

        const leadIdsRes = await client.query(
          "SELECT id FROM leads WHERE company_id = $1",
          [req.params.id]
        );
        const leadIds = leadIdsRes.rows.map((row) => row.id);

        const rfqIdsRes = leadIds.length
          ? await client.query(
              "SELECT id FROM rfqs WHERE lead_id = ANY($1::uuid[])",
              [leadIds]
            )
          : { rows: [] };
        const rfqIds = rfqIdsRes.rows.map((row) => row.id);

        const quotationIdsRes = rfqIds.length
          ? await client.query(
              "SELECT id FROM quotations WHERE rfq_id = ANY($1::uuid[])",
              [rfqIds]
            )
          : { rows: [] };
        const quotationIds = quotationIdsRes.rows.map((row) => row.id);

        await client.query(
          `DELETE FROM documents
           WHERE (entity_type = 'company' AND entity_id = $1)
              OR (entity_type = 'lead' AND entity_id = ANY($2::uuid[]))
              OR (entity_type = 'rfq' AND entity_id = ANY($3::uuid[]))
              OR (entity_type = 'quotation' AND entity_id = ANY($4::uuid[]))`,
          [req.params.id, leadIds, rfqIds, quotationIds]
        );

        if (rfqIds.length) {
          await client.query("DELETE FROM quotations WHERE rfq_id = ANY($1::uuid[])", [rfqIds]);
          await client.query("DELETE FROM rfqs WHERE id = ANY($1::uuid[])", [rfqIds]);
        }

        if (leadIds.length) {
          await client.query("DELETE FROM leads WHERE id = ANY($1::uuid[])", [leadIds]);
        }

        const deleted = await client.query(
          `DELETE FROM companies
           WHERE id = $1
           RETURNING id`,
          [req.params.id]
        );

        await client.query("COMMIT");
        sendSuccess(res, { id: deleted.rows[0].id, deleted: true });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      return;
    }
    const result = await pool.query(
      `UPDATE companies
       SET is_archived = TRUE, archived_at = NOW(), archived_by = $2
       WHERE id = $1
       RETURNING id`,
      [req.params.id, auth.userId]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, "Company not found");
    }
    sendSuccess(res, { id: result.rows[0].id, is_archived: true });
  })().catch(next);
}

export function getLeads(req, res, next) {
  void (async () => {
    const companyId = req.params.id;
    const company = await pool.query("SELECT id FROM companies WHERE id = $1", [companyId]);
    if (!company.rows[0]) {
      throw new HttpError(404, "Company not found");
    }
    const rows = await pool.query(
      `SELECT l.*,
              u.full_name AS owner_name
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       WHERE l.company_id = $1 AND l.is_archived = FALSE
       ORDER BY l.created_at DESC`,
      [companyId]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function getTimeline(req, res, next) {
  void (async () => {
    const companyId = req.params.id;
    const company = await pool.query("SELECT id FROM companies WHERE id = $1", [companyId]);
    if (!company.rows[0]) {
      throw new HttpError(404, "Company not found");
    }

    const rows = await pool.query(
      `WITH company_leads AS (
         SELECT id FROM leads WHERE company_id = $1 AND is_archived = FALSE
       ),
       company_rfqs AS (
         SELECT r.id
         FROM rfqs r
         JOIN company_leads l ON l.id = r.lead_id
         WHERE r.is_archived = FALSE
       ),
       company_quotes AS (
         SELECT q.id
         FROM quotations q
         JOIN company_rfqs r ON r.id = q.rfq_id
         WHERE q.is_archived = FALSE
       ),
       company_detections AS (
         SELECT d.*
         FROM rfq_email_detections d
         WHERE d.matched_company_id = $1
            OR d.created_rfq_id IN (SELECT id FROM company_rfqs)
            OR d.created_lead_id IN (SELECT id FROM company_leads)
       )
       SELECT *
       FROM (
         SELECT c.created_at AS event_at, 'company_created' AS event_type, c.id AS entity_id,
                c.company_name AS title, 'Company created' AS subtitle, json_build_object('city', c.city, 'industry', c.industry) AS meta
         FROM companies c
         WHERE c.id = $1
         UNION ALL
         SELECT cc.created_at, 'contact', cc.id,
                cc.name, CONCAT(COALESCE(cc.designation, 'Contact person'), CASE WHEN cc.is_primary THEN ' - Primary' ELSE '' END),
                json_build_object('email', cc.email, 'is_active', cc.is_active)
         FROM company_contacts cc
         WHERE cc.company_id = $1
         UNION ALL
         SELECT l.created_at, 'lead', l.id,
                l.title, CONCAT('Status ', l.status), json_build_object('priority', l.priority)
         FROM leads l
         WHERE l.company_id = $1 AND l.is_archived = FALSE
         UNION ALL
         SELECT n.created_at, 'note', n.id,
                COALESCE(NULLIF(n.contact_name, ''), 'Note added'), LEFT(n.body, 140), json_build_object('lead_id', l.id, 'lead_title', l.title)
         FROM notes n
         JOIN leads l ON l.id = n.lead_id
         WHERE l.company_id = $1
         UNION ALL
         SELECT COALESCE(n.interaction_date::timestamp, n.created_at), 'note_logged', n.id,
                COALESCE(NULLIF(n.contact_name, ''), 'Interaction logged'),
                CONCAT('Note logged on ', l.title),
                json_build_object('lead_id', l.id, 'lead_title', l.title, 'note_type', n.note_type)
         FROM notes n
         JOIN leads l ON l.id = n.lead_id
         WHERE l.company_id = $1
         UNION ALL
         SELECT f.created_at, 'followup', f.id,
                f.title, CONCAT('Due ', f.due_date, ' - ', f.status), json_build_object('lead_id', f.lead_id, 'lead_title', l.title, 'priority', f.priority)
         FROM followups f
         JOIN leads l ON l.id = f.lead_id
         WHERE l.company_id = $1
         UNION ALL
         SELECT COALESCE(f.completed_at, f.created_at), 'followup_outcome', f.id,
                f.title,
                CASE
                  WHEN f.status = 'completed' THEN CONCAT('Completed for ', l.title)
                  WHEN f.status = 'cancelled' THEN CONCAT('Cancelled for ', l.title)
                  WHEN f.status = 'pending' AND f.due_date < CURRENT_DATE THEN CONCAT('Missed for ', l.title, ' on ', f.due_date)
                  ELSE CONCAT('Due ', f.due_date, ' - ', f.status)
                END,
                json_build_object('lead_id', f.lead_id, 'lead_title', l.title, 'priority', f.priority)
         FROM followups f
         JOIN leads l ON l.id = f.lead_id
         WHERE l.company_id = $1
         UNION ALL
         SELECT r.created_at, 'rfq', r.id,
                r.title, CONCAT('Status ', r.status), json_build_object('rfq_number', r.rfq_number, 'submission_deadline', r.submission_deadline)
         FROM rfqs r
         JOIN leads l ON l.id = r.lead_id
         WHERE l.company_id = $1 AND r.is_archived = FALSE
         UNION ALL
         SELECT d.received_at, 'email_received', d.id,
                COALESCE(NULLIF(d.subject, ''), 'Inbound RFQ email'),
                CONCAT('From ', COALESCE(NULLIF(d.sender_name, ''), d.sender_email, 'customer')),
                json_build_object('sender_email', d.sender_email, 'rfq_id', d.created_rfq_id, 'lead_id', d.created_lead_id)
         FROM company_detections d
         WHERE d.received_at IS NOT NULL
         UNION ALL
         SELECT COALESCE(d.updated_at, d.created_at), 'rfq_converted', d.id,
                COALESCE(NULLIF(d.subject, ''), 'RFQ converted from inbox'),
                CASE
                  WHEN d.status = 'converted' THEN 'Inbox detection converted to RFQ'
                  WHEN d.status = 'linked' THEN 'Inbox detection linked to existing lead'
                  ELSE CONCAT('Inbox detection status ', d.status)
                END,
                json_build_object('rfq_id', d.created_rfq_id, 'lead_id', d.created_lead_id, 'sender_email', d.sender_email)
         FROM company_detections d
         WHERE d.status IN ('converted', 'linked')
         UNION ALL
         SELECT COALESCE(q.outcome_recorded_at, q.created_at), 'quotation', q.id,
                q.quote_number,
                CONCAT('Rev ', q.version, ' - ', q.status,
                  CASE
                    WHEN q.status = 'accepted' AND COALESCE(q.po_reference, q.acceptance_note) IS NOT NULL THEN CONCAT(' - ', COALESCE(q.po_reference, q.acceptance_note))
                    WHEN q.status = 'rejected' AND q.rejection_reason IS NOT NULL THEN CONCAT(' - ', q.rejection_reason)
                    ELSE ''
                  END),
                json_build_object('total_amount', q.total_amount, 'valid_until', q.valid_until, 'rfq_id', r.id, 'lead_id', l.id, 'lead_title', l.title)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         WHERE l.company_id = $1 AND q.is_archived = FALSE
         UNION ALL
         SELECT q.sent_at, 'quotation_sent', q.id,
                q.quote_number,
                CONCAT('Sent to ', COALESCE(q.sent_to_email, qc.email, l.contact_email, 'customer')),
                json_build_object('total_amount', q.total_amount, 'valid_until', q.valid_until, 'rfq_id', q.rfq_id, 'lead_id', l.id, 'lead_title', l.title)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         LEFT JOIN company_contacts qc ON qc.id = q.contact_id
         WHERE l.company_id = $1 AND q.is_archived = FALSE AND q.sent_at IS NOT NULL
         UNION ALL
         SELECT qes.sent_at, 'email_sent', qes.id,
                COALESCE(NULLIF(qes.subject, ''), 'Quotation email sent'),
                CONCAT('To ', qes.to_email),
                json_build_object('quotation_id', qes.quotation_id, 'lead_id', l.id, 'lead_title', l.title, 'rfq_id', r.id)
         FROM quotation_email_sends qes
         JOIN quotations q ON q.id = qes.quotation_id
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         WHERE l.company_id = $1
         UNION ALL
         SELECT rep.sent_at, 'email_sent', rep.id,
                COALESCE(NULLIF(rep.subject, ''), 'Reply sent'),
                CONCAT('To ', rep.recipient_email),
                json_build_object('rfq_id', d.created_rfq_id, 'lead_id', d.created_lead_id)
         FROM rfq_email_replies rep
         JOIN company_detections d ON d.id = rep.detection_id
         UNION ALL
         SELECT q.valid_until::timestamp, 'quotation_expired', q.id,
                q.quote_number,
                CONCAT('Validity ended on ', q.valid_until),
                json_build_object('rfq_id', r.id, 'lead_id', l.id, 'lead_title', l.title, 'total_amount', q.total_amount)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         WHERE l.company_id = $1
           AND q.is_archived = FALSE
           AND q.valid_until < CURRENT_DATE
           AND q.status IN ('sent', 'under_negotiation')
         UNION ALL
         SELECT d.created_at, 'document', d.id,
                d.file_name, CONCAT('Attached to ', d.entity_type), json_build_object('category', d.category)
         FROM documents d
         WHERE (d.entity_type = 'company' AND d.entity_id = $1)
            OR (d.entity_type = 'lead' AND d.entity_id IN (SELECT id FROM company_leads))
            OR (d.entity_type = 'rfq' AND d.entity_id IN (SELECT id FROM company_rfqs))
            OR (d.entity_type = 'quotation' AND d.entity_id IN (SELECT id FROM company_quotes))
       ) timeline
       ORDER BY event_at DESC
       LIMIT 150`,
      [companyId]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}
