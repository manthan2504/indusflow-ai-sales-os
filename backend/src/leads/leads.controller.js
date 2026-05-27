import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendList, sendSuccess } from "../utils/api-response.js";
import { createSchema, statusSchema, updateSchema } from "./leads.validation.js";
import { validateTransition } from "./stageTransitions.js";

function pickPagination(query) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function stripHealthScore(body) {
  const clean = { ...body };
  delete clean.health_score;
  return clean;
}

function sanitize(payload) {
  const clean = { ...payload };
  Object.keys(clean).forEach((key) => {
    if (clean[key] === undefined) {
      delete clean[key];
    }
  });
  return clean;
}

async function validateLeadContactLink(companyId, contactId) {
  if (!contactId) return;
  if (!companyId) {
    throw new HttpError(400, "Company is required when selecting a contact");
  }
  const result = await pool.query(
    `SELECT id
     FROM company_contacts
     WHERE id = $1 AND company_id = $2 AND is_active = TRUE`,
    [contactId, companyId]
  );
  if (!result.rows[0]) {
    throw new HttpError(400, "Selected contact does not belong to the company");
  }
}

export function getAll(req, res, next) {
  void (async () => {
    const { page, limit, offset } = pickPagination(req.query);
    const filters = [];
    const params = [];
    filters.push("l.is_archived = FALSE");

    if (req.query.status) {
      params.push(req.query.status);
      filters.push(`l.status = $${params.length}`);
    }
    if (req.query.priority) {
      params.push(req.query.priority);
      filters.push(`l.priority = $${params.length}`);
    }
    if (req.query.owner_id) {
      params.push(req.query.owner_id);
      filters.push(`l.owner_id = $${params.length}`);
    }
    if (req.query.product_category) {
      params.push(req.query.product_category);
      filters.push(`l.product_category = $${params.length}`);
    }
    if (req.query.closing_in) {
      params.push(Number(req.query.closing_in));
      filters.push(`l.expected_close_date <= CURRENT_DATE + ($${params.length} || ' days')::interval`);
    }

    const whereSql = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const totalRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM leads l ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const rows = await pool.query(
      `SELECT l.*, c.company_name, u.full_name AS owner_name, cc.name AS company_contact_name, cc.email AS company_contact_email, cc.phone AS company_contact_phone
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = l.owner_id
       LEFT JOIN company_contacts cc ON cc.id = l.contact_id
       ${whereSql}
       ORDER BY COALESCE(l.last_activity_at, l.created_at) DESC, l.created_at DESC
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
    const body = createSchema.parse(stripHealthScore(req.body));
    const clean = sanitize(body);
    await validateLeadContactLink(clean.company_id, clean.contact_id);
    const ownerId = clean.owner_id ?? auth.userId;
    delete clean.owner_id;
    delete clean.created_by;
    const fields = Object.keys(clean);
    const values = Object.values(clean);
    const columns = ["owner_id", "created_by", ...fields];
    const params = [ownerId, auth.userId, ...values];
    const placeholders = params.map((_, idx) => `$${idx + 1}`);
    const result = await pool.query(
      `INSERT INTO leads (${columns.join(", ")})
       VALUES (${placeholders.join(", ")})
       RETURNING *`,
      params
    );
    sendSuccess(res, result.rows[0], 201);
  })().catch(next);
}

export function getById(req, res, next) {
  void (async () => {
    const lead = await pool.query(
      `SELECT l.*, c.company_name, u.full_name AS owner_name, cc.name AS company_contact_name, cc.email AS company_contact_email, cc.phone AS company_contact_phone
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = l.owner_id
       LEFT JOIN company_contacts cc ON cc.id = l.contact_id
       WHERE l.id = $1`,
      [req.params.id]
    );
    if (!lead.rows[0]) {
      throw new HttpError(404, "Lead not found");
    }
    sendSuccess(res, lead.rows[0]);
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    const body = updateSchema.parse(stripHealthScore(req.body));
    const clean = sanitize(body);
    const existing = await pool.query("SELECT company_id FROM leads WHERE id = $1", [req.params.id]);
    if (!existing.rows[0]) {
      throw new HttpError(404, "Lead not found");
    }
    const effectiveCompanyId = Object.prototype.hasOwnProperty.call(clean, "company_id")
      ? clean.company_id
      : existing.rows[0].company_id;
    await validateLeadContactLink(effectiveCompanyId, clean.contact_id);
    delete clean.status;
    delete clean.created_by;
    const keys = Object.keys(clean);
    if (!keys.length) {
      throw new HttpError(400, "No fields to update");
    }
    const setExpressions = [];
    const params = [req.params.id];
    keys.forEach((key) => {
      params.push(clean[key]);
      setExpressions.push(`${key} = $${params.length}`);
    });
    if (Object.prototype.hasOwnProperty.call(clean, "lost_reason")) {
      setExpressions.push("last_activity_at = NOW()");
    }

    const result = await pool.query(
      `UPDATE leads
       SET ${setExpressions.join(", ")}
       WHERE id = $1
       RETURNING *`,
      params
    );
    if (!result.rows[0]) throw new HttpError(404, "Lead not found");
    sendSuccess(res, result.rows[0]);
  })().catch(next);
}

export function updateStatus(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      throw new HttpError(401, "Unauthorized");
    }
    const body = statusSchema.parse(req.body);
    const existing = await pool.query("SELECT id, status FROM leads WHERE id = $1", [req.params.id]);
    const lead = existing.rows[0];
    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }
    validateTransition(lead.status, body.status);
    const updated = await pool.query(
      `UPDATE leads
       SET status = $2, last_activity_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [req.params.id, body.status]
    );
    await pool.query(
      `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage)
       VALUES ($1, $2, $3, $4)`,
      [req.params.id, auth.userId, lead.status, body.status]
    );
    sendSuccess(res, updated.rows[0]);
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
        const leadRes = await client.query("SELECT id FROM leads WHERE id = $1", [req.params.id]);
        if (!leadRes.rows[0]) {
          throw new HttpError(404, "Lead not found");
        }

        const rfqIdsRes = await client.query("SELECT id FROM rfqs WHERE lead_id = $1", [req.params.id]);
        const rfqIds = rfqIdsRes.rows.map((row) => row.id);

        const quotationIdsRes = rfqIds.length
          ? await client.query("SELECT id FROM quotations WHERE rfq_id = ANY($1::uuid[])", [rfqIds])
          : { rows: [] };
        const quotationIds = quotationIdsRes.rows.map((row) => row.id);

        await client.query(
          `DELETE FROM documents
           WHERE (entity_type = 'lead' AND entity_id = $1)
              OR (entity_type = 'rfq' AND entity_id = ANY($2::uuid[]))
              OR (entity_type = 'quotation' AND entity_id = ANY($3::uuid[]))`,
          [req.params.id, rfqIds, quotationIds]
        );

        await client.query(
          `UPDATE rfq_email_detections
           SET status = 'detected',
               created_lead_id = NULL,
               created_rfq_id = NULL,
               updated_at = NOW()
           WHERE created_lead_id = $1
              OR created_rfq_id = ANY($2::uuid[])`,
          [req.params.id, rfqIds]
        );

        if (rfqIds.length) {
          await client.query("DELETE FROM quotations WHERE rfq_id = ANY($1::uuid[])", [rfqIds]);
          await client.query("DELETE FROM rfqs WHERE id = ANY($1::uuid[])", [rfqIds]);
        }

        const deleted = await client.query(
          `DELETE FROM leads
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
      `UPDATE leads
       SET is_archived = TRUE, archived_at = NOW(), archived_by = $2
       WHERE id = $1
       RETURNING id`,
      [req.params.id, auth.userId]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, "Lead not found");
    }
    sendSuccess(res, { id: result.rows[0].id, is_archived: true });
  })().catch(next);
}

export function getHistory(req, res, next) {
  void (async () => {
    const history = await pool.query(
      `SELECT h.*, u.full_name AS changed_by_name
       FROM lead_stage_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.lead_id = $1
       ORDER BY h.changed_at DESC`,
      [req.params.id]
    );
    sendSuccess(res, history.rows);
  })().catch(next);
}

export function getTimeline(req, res, next) {
  void (async () => {
    const lead = await pool.query("SELECT id FROM leads WHERE id = $1", [req.params.id]);
    if (!lead.rows[0]) {
      throw new HttpError(404, "Lead not found");
    }

    const rows = await pool.query(
      `WITH lead_rfqs AS (
         SELECT id FROM rfqs WHERE lead_id = $1 AND is_archived = FALSE
       ),
       lead_quotes AS (
         SELECT q.id
         FROM quotations q
         JOIN lead_rfqs r ON r.id = q.rfq_id
         WHERE q.is_archived = FALSE
       ),
       lead_detections AS (
         SELECT d.*
         FROM rfq_email_detections d
         WHERE d.created_lead_id = $1
            OR d.created_rfq_id IN (SELECT id FROM lead_rfqs)
       )
       SELECT *
       FROM (
         SELECT l.created_at AS event_at, 'lead_created' AS event_type, l.id AS entity_id,
                l.title AS title, 'Lead created' AS subtitle, json_build_object('status', l.status) AS meta
         FROM leads l
         WHERE l.id = $1
         UNION ALL
         SELECT h.changed_at, 'stage_changed', h.id,
                CONCAT('Stage changed to ', h.to_stage), CONCAT('From ', h.from_stage), json_build_object('changed_by_name', u.full_name)
         FROM lead_stage_history h
         LEFT JOIN users u ON u.id = h.changed_by
         WHERE h.lead_id = $1
         UNION ALL
         SELECT n.created_at, 'note', n.id,
                COALESCE(NULLIF(n.contact_name, ''), 'Note added'), LEFT(n.body, 140), json_build_object('note_type', n.note_type, 'created_by_name', u.full_name, 'lead_id', n.lead_id)
         FROM notes n
         LEFT JOIN users u ON u.id = n.created_by
         WHERE n.lead_id = $1
         UNION ALL
         SELECT COALESCE(n.interaction_date::timestamp, n.created_at), 'note_logged', n.id,
                COALESCE(NULLIF(n.contact_name, ''), 'Interaction logged'),
                CONCAT('Note logged as ', COALESCE(n.note_type, 'general')),
                json_build_object('note_type', n.note_type, 'created_by_name', u.full_name, 'lead_id', n.lead_id)
         FROM notes n
         LEFT JOIN users u ON u.id = n.created_by
         WHERE n.lead_id = $1
         UNION ALL
         SELECT f.created_at, 'followup', f.id,
                f.title, CONCAT('Due ', f.due_date, ' - ', f.status), json_build_object('priority', f.priority, 'type', f.type, 'lead_id', f.lead_id)
         FROM followups f
         WHERE f.lead_id = $1
         UNION ALL
         SELECT COALESCE(f.completed_at, f.created_at), 'followup_outcome', f.id,
                f.title,
                CASE
                  WHEN f.status = 'completed' THEN CONCAT('Completed', CASE WHEN COALESCE(f.outcome, '') <> '' THEN CONCAT(' - ', LEFT(f.outcome, 120)) ELSE '' END)
                  WHEN f.status = 'cancelled' THEN 'Cancelled'
                  WHEN f.status = 'pending' AND f.due_date < CURRENT_DATE THEN CONCAT('Missed on ', f.due_date)
                  ELSE CONCAT('Due ', f.due_date, ' - ', f.status)
                END,
                json_build_object('priority', f.priority, 'type', f.type, 'lead_id', f.lead_id)
         FROM followups f
         WHERE f.lead_id = $1
         UNION ALL
         SELECT r.created_at, 'rfq', r.id,
                r.title, CONCAT('Status ', r.status), json_build_object('rfq_number', r.rfq_number, 'submission_deadline', r.submission_deadline)
         FROM rfqs r
         WHERE r.lead_id = $1 AND r.is_archived = FALSE
         UNION ALL
         SELECT d.received_at, 'email_received', d.id,
                COALESCE(NULLIF(d.subject, ''), 'Inbound RFQ email'),
                CONCAT('From ', COALESCE(NULLIF(d.sender_name, ''), d.sender_email, 'customer')),
                json_build_object('sender_email', d.sender_email, 'status', d.status, 'rfq_id', d.created_rfq_id, 'lead_id', COALESCE(d.created_lead_id, $1))
         FROM lead_detections d
         WHERE d.received_at IS NOT NULL
         UNION ALL
         SELECT COALESCE(d.updated_at, d.created_at), 'rfq_converted', d.id,
                COALESCE(NULLIF(d.subject, ''), 'RFQ converted from inbox'),
                CASE
                  WHEN d.status = 'converted' THEN 'Inbox detection converted to lead and RFQ'
                  WHEN d.status = 'linked' THEN 'Inbox detection linked to existing lead'
                  ELSE CONCAT('Inbox detection status ', d.status)
                END,
                json_build_object('rfq_id', d.created_rfq_id, 'lead_id', COALESCE(d.created_lead_id, $1), 'sender_email', d.sender_email)
         FROM lead_detections d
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
                json_build_object('total_amount', q.total_amount, 'valid_until', q.valid_until, 'rfq_id', r.id)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         WHERE r.lead_id = $1 AND q.is_archived = FALSE
         UNION ALL
         SELECT q.sent_at, 'quotation_sent', q.id,
                q.quote_number,
                CONCAT('Sent to ', COALESCE(q.sent_to_email, qc.email, l.contact_email, 'customer')),
                json_build_object('total_amount', q.total_amount, 'valid_until', q.valid_until, 'rfq_id', q.rfq_id)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         JOIN leads l ON l.id = r.lead_id
         LEFT JOIN company_contacts qc ON qc.id = q.contact_id
         WHERE r.lead_id = $1 AND q.is_archived = FALSE AND q.sent_at IS NOT NULL
         UNION ALL
         SELECT qes.sent_at, 'email_sent', qes.id,
                COALESCE(NULLIF(qes.subject, ''), 'Quotation email sent'),
                CONCAT('To ', qes.to_email),
                json_build_object('quotation_id', qes.quotation_id, 'rfq_id', r.id, 'lead_id', r.lead_id)
         FROM quotation_email_sends qes
         JOIN quotations q ON q.id = qes.quotation_id
         JOIN rfqs r ON r.id = q.rfq_id
         WHERE r.lead_id = $1
         UNION ALL
         SELECT rep.sent_at, 'email_sent', rep.id,
                COALESCE(NULLIF(rep.subject, ''), 'Reply sent'),
                CONCAT('To ', rep.recipient_email),
                json_build_object('rfq_id', d.created_rfq_id, 'lead_id', COALESCE(d.created_lead_id, $1))
         FROM rfq_email_replies rep
         JOIN lead_detections d ON d.id = rep.detection_id
         UNION ALL
         SELECT q.valid_until::timestamp, 'quotation_expired', q.id,
                q.quote_number,
                CONCAT('Validity ended on ', q.valid_until),
                json_build_object('total_amount', q.total_amount, 'rfq_id', r.id)
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         WHERE r.lead_id = $1
           AND q.is_archived = FALSE
           AND q.valid_until < CURRENT_DATE
           AND q.status IN ('sent', 'under_negotiation')
         UNION ALL
         SELECT d.created_at, 'document', d.id,
                d.file_name, CONCAT('Attached to ', d.entity_type), json_build_object('category', d.category)
         FROM documents d
         WHERE (d.entity_type = 'lead' AND d.entity_id = $1)
            OR (d.entity_type = 'rfq' AND d.entity_id IN (SELECT id FROM lead_rfqs))
            OR (d.entity_type = 'quotation' AND d.entity_id IN (SELECT id FROM lead_quotes))
       ) timeline
       ORDER BY event_at DESC
       LIMIT 120`,
      [req.params.id]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}
