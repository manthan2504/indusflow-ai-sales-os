import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { generateRfqVendorRecommendations, getRfqVendorRecommendations, updateRfqVendorRecommendationStatus } from "./rfq-recommendations.service.js";
import { parseCreatePayload, parseGlobalListQuery, parseRecommendationStatusPayload, parseStatusPayload, parseUpdatePayload } from "./rfqs.validation.js";

function computeDeadlineUrgency(row) {
  if (!row.submission_deadline) return null;
  if (["won", "lost", "cancelled"].includes(row.status)) return null;
  const today = new Date();
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const deadline = new Date(row.submission_deadline);
  if (deadline < t) return "overdue";
  const diff = Math.ceil((deadline.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
  if (diff <= 3) return "urgent";
  return null;
}

async function getRfqById(id) {
  const result = await pool.query(
    `SELECT r.*, l.title AS lead_title, l.status AS lead_status, l.owner_id, l.contact_name, l.company_id, c.company_name, c.billing_address, c.delivery_address,
      cc.name AS company_contact_name, cc.email AS company_contact_email, cc.phone AS company_contact_phone,
      u.full_name AS created_by_name,
      COUNT(q.id)::int AS quotation_count
     FROM rfqs r
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN company_contacts cc ON cc.id = r.contact_id
     LEFT JOIN users u ON u.id = r.created_by
     LEFT JOIN quotations q ON q.rfq_id = r.id
     WHERE r.id = $1
     GROUP BY r.id, l.title, l.status, l.owner_id, l.contact_name, l.company_id, c.company_name, c.billing_address, c.delivery_address, cc.name, cc.email, cc.phone, u.full_name`,
    [id]
  );
  return result.rows[0] ?? null;
}

async function validateRfqContact(leadId, contactId) {
  if (!contactId) return;
  const lead = await pool.query("SELECT company_id FROM leads WHERE id = $1", [leadId]);
  const companyId = lead.rows[0]?.company_id;
  if (!companyId) throw new HttpError(400, "Lead company is required for selecting contact");
  const contact = await pool.query(
    "SELECT id FROM company_contacts WHERE id = $1 AND company_id = $2 AND is_active = TRUE",
    [contactId, companyId]
  );
  if (!contact.rows[0]) throw new HttpError(400, "Selected contact does not belong to lead company");
}

async function touchLead(leadId) {
  await pool.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [leadId]);
}

function emptyRecommendationResult(rfqId) {
  return {
    rfq_id: rfqId,
    rfq_summary: null,
    requirements_detected: null,
    last_generated_at: null,
    fallback_used: true,
    recommendations: []
  };
}

export function create(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = parseCreatePayload(req.body);
    await validateRfqContact(req.params.id, payload.contact_id);
    const leadRes = await pool.query("SELECT id, status FROM leads WHERE id = $1", [req.params.id]);
    const lead = leadRes.rows[0];
    if (!lead) throw new HttpError(404, "Lead not found");

    const result = await pool.query(
      `INSERT INTO rfqs (
        lead_id, created_by, rfq_number, title, received_date, submission_deadline, delivery_required_by,
        delivery_location, scope_description, total_estimated_value, currency, rfq_document_ref
        , contact_id
      ) VALUES ($1,$2,$3,$4,COALESCE($5, CURRENT_DATE),$6,$7,$8,$9,$10,COALESCE($11,'INR'),$12,$13)
      RETURNING id`,
      [
        req.params.id,
        req.auth.userId,
        payload.rfq_number ?? null,
        payload.title,
        payload.received_date ?? null,
        payload.submission_deadline ?? null,
        payload.delivery_required_by ?? null,
        payload.delivery_location ?? null,
        payload.scope_description ?? null,
        payload.total_estimated_value ?? null,
        payload.currency ?? "INR",
        payload.rfq_document_ref ?? null,
        payload.contact_id ?? null
      ]
    );

    if (lead.status === "new") {
      await pool.query("UPDATE leads SET status = 'qualified', last_activity_at = NOW() WHERE id = $1", [req.params.id]);
      await pool.query(
        `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage) VALUES ($1, $2, 'new', 'qualified')`,
        [req.params.id, req.auth.userId]
      );
    } else {
      await touchLead(req.params.id);
    }

    const saved = await getRfqById(result.rows[0].id);
    sendSuccess(res, saved, 201);
  })().catch(next);
}

export function listByLead(req, res, next) {
  void (async () => {
    const lead = await pool.query("SELECT id FROM leads WHERE id = $1", [req.params.id]);
    if (!lead.rows[0]) throw new HttpError(404, "Lead not found");
    const rows = await pool.query(
      `SELECT r.*, COUNT(q.id)::int AS quotation_count
       FROM rfqs r
       LEFT JOIN quotations q ON q.rfq_id = r.id
       WHERE r.lead_id = $1 AND r.is_archived = FALSE
       GROUP BY r.id
       ORDER BY r.submission_deadline ASC NULLS LAST, r.created_at DESC`,
      [req.params.id]
    );
    sendSuccess(res, rows.rows.map((row) => ({ ...row, deadline_urgency: computeDeadlineUrgency(row) })));
  })().catch(next);
}

export function listGlobal(req, res, next) {
  void (async () => {
    const query = parseGlobalListQuery(req.query);
    const filters = [];
    const params = [];
    filters.push("r.is_archived = FALSE");
    if (query.status) {
      if (query.status === "pending") {
        filters.push("r.status IN ('received', 'under_review')");
      } else {
        params.push(query.status);
        filters.push(`r.status = $${params.length}`);
      }
    }
    if (query.lead_id) {
      params.push(query.lead_id);
      filters.push(`r.lead_id = $${params.length}`);
    }
    if (query.assigned_rep) {
      params.push(query.assigned_rep);
      filters.push(`l.owner_id = $${params.length}`);
    }
    if (query.deadline_from) {
      params.push(query.deadline_from);
      filters.push(`r.submission_deadline >= $${params.length}`);
    }
    if (query.deadline_to) {
      params.push(query.deadline_to);
      filters.push(`r.submission_deadline <= $${params.length}`);
    }
    if (query.search) {
      params.push(`%${query.search}%`);
      filters.push(`(l.title ILIKE $${params.length} OR c.company_name ILIKE $${params.length} OR COALESCE(r.rfq_number,'') ILIKE $${params.length})`);
    }
    const where = `WHERE ${filters.join(" AND ")}`;
    const rows = await pool.query(
      `SELECT r.*, l.title AS lead_title, c.company_name, u.full_name AS owner_name, COUNT(q.id)::int AS quotation_count
       FROM rfqs r
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = l.owner_id
       LEFT JOIN quotations q ON q.rfq_id = r.id
       ${where}
       GROUP BY r.id, l.title, c.company_name, u.full_name
       ORDER BY CASE WHEN r.submission_deadline < CURRENT_DATE AND r.status NOT IN ('won', 'lost', 'cancelled') THEN 0 ELSE 1 END,
                r.submission_deadline ASC NULLS LAST, r.created_at DESC`,
      params
    );
    sendSuccess(res, rows.rows.map((row) => ({ ...row, deadline_urgency: computeDeadlineUrgency(row) })));
  })().catch(next);
}

export function getById(req, res, next) {
  void (async () => {
    const rfq = await getRfqById(req.params.id);
    if (!rfq) throw new HttpError(404, "RFQ not found");
    sendSuccess(res, rfq);
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    const existing = await getRfqById(req.params.id);
    if (!existing) throw new HttpError(404, "RFQ not found");
    const payload = parseUpdatePayload(req.body);
    await validateRfqContact(existing.lead_id, payload.contact_id);
    const keys = Object.keys(payload).filter((k) => payload[k] !== undefined);
    if (!keys.length) throw new HttpError(400, "No fields to update");
    const params = [req.params.id];
    const setSql = keys.map((k) => {
      params.push(payload[k]);
      return `${k} = $${params.length}`;
    });
    await pool.query(`UPDATE rfqs SET ${setSql.join(", ")} WHERE id = $1`, params);
    const updated = await getRfqById(req.params.id);
    sendSuccess(res, updated);
  })().catch(next);
}

export function updateStatus(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const existing = await getRfqById(req.params.id);
    if (!existing) throw new HttpError(404, "RFQ not found");
    const payload = parseStatusPayload(req.body);
    if (payload.status === "won" && !payload.po_number) throw new HttpError(400, "PO number is required for won status");
    if (payload.status === "lost" && !payload.lost_reason) throw new HttpError(400, "Lost reason is required for lost status");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE rfqs SET status = $2, po_number = COALESCE($3, po_number), po_date = COALESCE($4, po_date), po_value = COALESCE($5, po_value), lost_reason = COALESCE($6, lost_reason) WHERE id = $1`,
        [req.params.id, payload.status, payload.po_number ?? null, payload.po_date ?? null, payload.po_value ?? null, payload.lost_reason ?? null]
      );
      const lead = await client.query("SELECT id, status FROM leads WHERE id = $1", [existing.lead_id]);
      if (payload.status === "won" && payload.po_value) {
        const note = `Deal value confirmed at INR ${Number(payload.po_value).toLocaleString("en-IN")} - PO received: ${payload.po_number}`;
        await client.query(
          `UPDATE leads
           SET estimated_value = $2, estimated_value_source = 'purchase_order', estimated_value_source_ref = $3, status = 'won', last_activity_at = NOW()
           WHERE id = $1`,
          [existing.lead_id, payload.po_value, payload.po_number ?? null]
        );
        if (lead.rows[0]) {
          await client.query(
            `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage, note)
             VALUES ($1, $2, $3, 'won', $4)`,
            [existing.lead_id, req.auth.userId, lead.rows[0].status, note]
          );
        }
      } else if (payload.status === "lost") {
        await client.query("UPDATE leads SET status = 'lost', last_activity_at = NOW() WHERE id = $1", [existing.lead_id]);
        if (lead.rows[0] && lead.rows[0].status !== "lost") {
          await client.query(
            `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage, note)
             VALUES ($1, $2, $3, 'lost', $4)`,
            [existing.lead_id, req.auth.userId, lead.rows[0].status, payload.lost_reason ?? "RFQ marked lost"]
          );
        }
      } else {
        await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [existing.lead_id]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const updated = await getRfqById(req.params.id);
    sendSuccess(res, updated);
  })().catch(next);
}

export function remove(req, res, next) {
  void (async () => {
    const existing = await getRfqById(req.params.id);
    if (!existing) throw new HttpError(404, "RFQ not found");
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    await pool.query(
      `UPDATE rfqs
       SET is_archived = TRUE, archived_at = NOW(), archived_by = $2
       WHERE id = $1`,
      [req.params.id, req.auth.userId]
    );
    sendSuccess(res, { id: req.params.id, is_archived: true });
  })().catch(next);
}

export function recommendVendors(req, res, next) {
  void (async () => {
    try {
      const output = await generateRfqVendorRecommendations(req.params.rfqId);
      if (output.error?.code === "RFQ_NOT_FOUND") throw new HttpError(404, "RFQ not found");
      if (output.result) {
        sendSuccess(res, output.result);
        return;
      }
      sendSuccess(res, emptyRecommendationResult(req.params.rfqId));
    } catch (error) {
      if (error instanceof HttpError) throw error;
      console.error("Vendor recommendation generation failed", error);
      sendSuccess(res, emptyRecommendationResult(req.params.rfqId));
    }
  })().catch(next);
}

export function listVendorRecommendations(req, res, next) {
  void (async () => {
    try {
      const output = await getRfqVendorRecommendations(req.params.rfqId);
      if (output.error?.code === "RFQ_NOT_FOUND") throw new HttpError(404, "RFQ not found");
      sendSuccess(res, output.result);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      console.error("Vendor recommendation list failed", error);
      sendSuccess(res, emptyRecommendationResult(req.params.rfqId));
    }
  })().catch(next);
}

export function updateVendorRecommendationStatus(req, res, next) {
  void (async () => {
    const payload = parseRecommendationStatusPayload(req.body);
    const output = await updateRfqVendorRecommendationStatus({
      rfqId: req.params.rfqId,
      recommendationId: req.params.recommendationId,
      status: payload.status,
      userNote: payload.user_note ?? null
    });
    if (output.error?.code === "RECOMMENDATION_NOT_FOUND") throw new HttpError(404, "Vendor recommendation not found");
    sendSuccess(res, output.result);
  })().catch(next);
}
