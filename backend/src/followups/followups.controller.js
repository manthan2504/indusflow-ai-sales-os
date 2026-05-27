import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import {
  parseCompletePayload,
  parseCreatePayload,
  parseGlobalListQuery,
  parseUpdatePayload
} from "./followups.validation.js";

function computeEffectiveStatus(row) {
  const dueDate = new Date(row.due_date);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (row.status === "pending" && dueDate < today) {
    return "overdue";
  }
  return row.status;
}

function withEffectiveStatus(rows) {
  return rows.map((row) => ({ ...row, effective_status: computeEffectiveStatus(row) }));
}

async function getFollowupById(id) {
  const result = await pool.query(
    `SELECT f.*, l.title AS lead_title, l.owner_id, co.company_name, u.full_name AS assigned_to_name, c.full_name AS created_by_name,
            CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
     FROM followups f
     JOIN leads l ON l.id = f.lead_id
     LEFT JOIN companies co ON co.id = l.company_id
     LEFT JOIN users u ON u.id = f.assigned_to
     LEFT JOIN users c ON c.id = f.created_by
     LEFT JOIN company_contacts cc ON cc.id = f.contact_id
     WHERE f.id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

async function ensureLeadContact(leadId, contactId) {
  if (!contactId) return;
  const result = await pool.query(
    `SELECT cc.id
     FROM leads l
     JOIN company_contacts cc ON cc.company_id = l.company_id
     WHERE l.id = $1 AND cc.id = $2 AND cc.is_active = TRUE`,
    [leadId, contactId]
  );
  if (!result.rows[0]) {
    throw new HttpError(400, "Selected contact does not belong to lead company", "CONTACT_COMPANY_MISMATCH");
  }
}

async function getLeadById(leadId) {
  const result = await pool.query("SELECT id, owner_id, title FROM leads WHERE id = $1", [leadId]);
  return result.rows[0] ?? null;
}

function ensureAuth(req) {
  if (!req.auth) {
    throw new HttpError(401, "Unauthorized");
  }
  return req.auth;
}

export function create(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const payload = parseCreatePayload(req.body);
    const lead = await getLeadById(req.params.id);
    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }
    await ensureLeadContact(req.params.id, payload.contact_id);
    const assignedTo = payload.assigned_to ?? lead.owner_id;
    const result = await pool.query(
      `INSERT INTO followups (
        lead_id, created_by, assigned_to, type, title, description, status, priority, due_date, outcome, note_id, contact_id
      ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8, $9, $10, $11)
      RETURNING id`,
      [
        req.params.id,
        auth.userId,
        assignedTo,
        payload.type ?? "call",
        payload.title,
        payload.description ?? null,
        payload.priority ?? "medium",
        payload.due_date,
        payload.outcome ?? null,
        payload.note_id ?? null,
        payload.contact_id ?? null
      ]
    );
    await pool.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [req.params.id]);
    const saved = await getFollowupById(result.rows[0].id);
    sendSuccess(res, { ...saved, effective_status: computeEffectiveStatus(saved) }, 201);
  })().catch(next);
}

export function listByLead(req, res, next) {
  void (async () => {
    const lead = await getLeadById(req.params.id);
    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }
    const rows = await pool.query(
      `SELECT f.*, l.title AS lead_title, u.full_name AS assigned_to_name, c.full_name AS created_by_name,
              CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
       FROM followups f
       JOIN leads l ON l.id = f.lead_id
       LEFT JOIN users u ON u.id = f.assigned_to
       LEFT JOIN users c ON c.id = f.created_by
       LEFT JOIN company_contacts cc ON cc.id = f.contact_id
       WHERE f.lead_id = $1
       ORDER BY f.due_date ASC, f.created_at DESC`,
      [req.params.id]
    );
    sendSuccess(res, withEffectiveStatus(rows.rows));
  })().catch(next);
}

export function listGlobal(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const query = parseGlobalListQuery(req.query);
    const filters = [];
    const params = [];

    if (query.assigned_to) {
      const assigned = query.assigned_to === "me" ? auth.userId : query.assigned_to;
      params.push(assigned);
      filters.push(`f.assigned_to = $${params.length}`);
    }

    if (query.status) {
      if (query.status === "overdue") {
        filters.push("f.status = 'pending' AND f.due_date < CURRENT_DATE");
      } else {
        params.push(query.status);
        filters.push(`f.status = $${params.length}`);
      }
    }

    if (query.priority) {
      params.push(query.priority);
      filters.push(`f.priority = $${params.length}`);
    }

    if (query.due_date_from) {
      params.push(query.due_date_from);
      filters.push(`f.due_date >= $${params.length}`);
    }

    if (query.due_date_to) {
      params.push(query.due_date_to);
      filters.push(`f.due_date <= $${params.length}`);
    }

    if (query.lead_id) {
      params.push(query.lead_id);
      filters.push(`f.lead_id = $${params.length}`);
    }

    const whereSql = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const rows = await pool.query(
      `SELECT f.*, l.title AS lead_title, c.company_name, u.full_name AS assigned_to_name, cu.full_name AS created_by_name,
              CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
       FROM followups f
       JOIN leads l ON l.id = f.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = f.assigned_to
       LEFT JOIN users cu ON cu.id = f.created_by
       LEFT JOIN company_contacts cc ON cc.id = f.contact_id
       ${whereSql}
       ORDER BY f.due_date ASC, f.created_at DESC`,
      params
    );
    sendSuccess(res, withEffectiveStatus(rows.rows));
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    const existing = await getFollowupById(req.params.id);
    if (!existing) {
      throw new HttpError(404, "Follow-up not found");
    }
    const payload = parseUpdatePayload(req.body);
    await ensureLeadContact(existing.lead_id, payload.contact_id);
    const keys = Object.keys(payload).filter((key) => payload[key] !== undefined);
    if (!keys.length) {
      throw new HttpError(400, "No fields to update");
    }

    const params = [req.params.id];
    const setSql = keys.map((key) => {
      params.push(payload[key]);
      return `${key} = $${params.length}`;
    });

    if (
      payload.due_date &&
      payload.due_date !== existing.due_date &&
      existing.status === "pending"
    ) {
      params.push(existing.due_date);
      setSql.push(`rescheduled_from = $${params.length}`);
      setSql.push("reschedule_count = reschedule_count + 1");
    }

    const result = await pool.query(
      `UPDATE followups
       SET ${setSql.join(", ")}
       WHERE id = $1
       RETURNING id`,
      params
    );

    const updated = await getFollowupById(result.rows[0].id);
    sendSuccess(res, { ...updated, effective_status: computeEffectiveStatus(updated) });
  })().catch(next);
}

export function complete(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const existing = await getFollowupById(req.params.id);
    if (!existing) {
      throw new HttpError(404, "Follow-up not found");
    }
    if (existing.assigned_to !== auth.userId && auth.role !== "admin") {
      throw new HttpError(403, "Not allowed", "NOT_FOLLOWUP_ASSIGNEE");
    }
    const payload = parseCompletePayload(req.body);

    const result = await pool.query(
      `UPDATE followups
       SET status = 'completed', completed_at = NOW(), outcome = COALESCE($2, outcome)
       WHERE id = $1
       RETURNING id`,
      [req.params.id, payload.outcome ?? null]
    );

    await pool.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [existing.lead_id]);
    await pool.query(
      `DELETE FROM dismissed_notifications
       WHERE user_id = $1
         AND (notification_key = $2 OR notification_key LIKE $3 OR notification_key LIKE $4)`,
      [
        auth.userId,
        `followup_overdue:${existing.id}`,
        `followup_today:${existing.id}:%`,
        `followup_tomorrow:${existing.id}:%`
      ]
    );
    const updated = await getFollowupById(result.rows[0].id);
    sendSuccess(res, { ...updated, effective_status: computeEffectiveStatus(updated) });
  })().catch(next);
}

export function cancel(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const existing = await getFollowupById(req.params.id);
    if (!existing) {
      throw new HttpError(404, "Follow-up not found");
    }
    if (existing.assigned_to !== auth.userId && auth.role !== "admin") {
      throw new HttpError(403, "Not allowed", "NOT_FOLLOWUP_ASSIGNEE");
    }

    const result = await pool.query(
      `UPDATE followups
       SET status = 'cancelled'
       WHERE id = $1
       RETURNING id`,
      [req.params.id]
    );
    await pool.query(
      `DELETE FROM dismissed_notifications
       WHERE user_id = $1
         AND (notification_key = $2 OR notification_key LIKE $3 OR notification_key LIKE $4)`,
      [
        auth.userId,
        `followup_overdue:${existing.id}`,
        `followup_today:${existing.id}:%`,
        `followup_tomorrow:${existing.id}:%`
      ]
    );
    const updated = await getFollowupById(result.rows[0].id);
    sendSuccess(res, { ...updated, effective_status: computeEffectiveStatus(updated) });
  })().catch(next);
}

export function remove(req, res, next) {
  void (async () => {
    const auth = ensureAuth(req);
    const existing = await getFollowupById(req.params.id);
    if (!existing) {
      throw new HttpError(404, "Follow-up not found");
    }
    if (existing.created_by !== auth.userId && auth.role !== "admin") {
      throw new HttpError(403, "Not allowed", "NOT_FOLLOWUP_CREATOR");
    }

    const result = await pool.query("DELETE FROM followups WHERE id = $1 RETURNING id", [req.params.id]);
    sendSuccess(res, { id: result.rows[0].id });
  })().catch(next);
}
