import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { parseCreatePayload, parseUpdatePayload } from "./notes.validation.js";

function sanitize(payload) {
  const body = { ...payload };
  Object.keys(body).forEach((key) => {
    if (body[key] === undefined) {
      delete body[key];
    }
  });
  return body;
}

async function getNoteById(noteId) {
  const result = await pool.query(
    `SELECT n.*, l.company_id, u.full_name AS created_by_name,
            CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
     FROM notes n
     JOIN leads l ON l.id = n.lead_id
     LEFT JOIN users u ON u.id = n.created_by
     LEFT JOIN company_contacts cc ON cc.id = n.contact_id
     WHERE n.id = $1`,
    [noteId]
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

function ensureAuthorOrAdmin(auth, note) {
  if (!auth) {
    throw new HttpError(401, "Unauthorized");
  }
  if (note.created_by !== auth.userId && auth.role !== "admin") {
    throw new HttpError(403, "Not allowed", "NOT_NOTE_AUTHOR");
  }
}

export function create(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      throw new HttpError(401, "Unauthorized");
    }
    const payload = sanitize(parseCreatePayload(req.body));
    await ensureLeadContact(req.params.id, payload.contact_id);
    const result = await pool.query(
      `INSERT INTO notes (lead_id, created_by, note_type, body, contact_id, contact_name, interaction_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        req.params.id,
        auth.userId,
        payload.note_type ?? "general",
        payload.body,
        payload.contact_id ?? null,
        payload.contact_name ?? null,
        payload.interaction_date ?? null
      ]
    );
    await pool.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [req.params.id]);
    const note = await getNoteById(result.rows[0].id);
    sendSuccess(res, note, 201);
  })().catch(next);
}

export function list(req, res, next) {
  void (async () => {
    const rows = await pool.query(
      `SELECT n.*, u.full_name AS created_by_name,
              CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
       FROM notes n
       LEFT JOIN users u ON u.id = n.created_by
       LEFT JOIN company_contacts cc ON cc.id = n.contact_id
       WHERE n.lead_id = $1
       ORDER BY n.created_at DESC`,
      [req.params.id]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    const note = await getNoteById(req.params.id);
    if (!note) {
      throw new HttpError(404, "Note not found");
    }
    ensureAuthorOrAdmin(req.auth, note);
    const payload = sanitize(parseUpdatePayload(req.body));
    await ensureLeadContact(note.lead_id, payload.contact_id);
    const keys = Object.keys(payload);
    if (!keys.length) {
      throw new HttpError(400, "No fields to update");
    }
    const params = [req.params.id];
    const setSql = keys.map((key) => {
      params.push(payload[key] ?? null);
      return `${key} = $${params.length}`;
    });
    const result = await pool.query(
      `UPDATE notes
       SET ${setSql.join(", ")}
       WHERE id = $1
       RETURNING *`,
      params
    );
    const updated = await getNoteById(result.rows[0].id);
    sendSuccess(res, updated);
  })().catch(next);
}

export function remove(req, res, next) {
  void (async () => {
    const note = await getNoteById(req.params.id);
    if (!note) {
      throw new HttpError(404, "Note not found");
    }
    ensureAuthorOrAdmin(req.auth, note);
    const result = await pool.query("DELETE FROM notes WHERE id = $1 RETURNING id", [req.params.id]);
    sendSuccess(res, { id: result.rows[0].id });
  })().catch(next);
}

export function pin(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      throw new HttpError(401, "Unauthorized");
    }
    const note = await getNoteById(req.params.id);
    if (!note) {
      throw new HttpError(404, "Note not found");
    }

    const shouldPin = req.body?.is_pinned !== false;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (!shouldPin) {
        await client.query("UPDATE notes SET is_pinned = FALSE WHERE id = $1", [req.params.id]);
      } else {
        await client.query("UPDATE notes SET is_pinned = FALSE WHERE lead_id = $1", [note.lead_id]);
        await client.query("UPDATE notes SET is_pinned = TRUE WHERE id = $1", [req.params.id]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const updated = await getNoteById(req.params.id);
    sendSuccess(res, updated);
  })().catch(next);
}

export function listByCompany(req, res, next) {
  void (async () => {
    const rows = await pool.query(
      `SELECT n.*, u.full_name AS created_by_name, l.title AS lead_title, l.id AS lead_id,
              CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
       FROM notes n
       JOIN leads l ON l.id = n.lead_id
       LEFT JOIN users u ON u.id = n.created_by
       LEFT JOIN company_contacts cc ON cc.id = n.contact_id
       WHERE l.company_id = $1
       ORDER BY n.created_at DESC
       LIMIT 20`,
      [req.params.id]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function listGlobal(req, res, next) {
  void (async () => {
    const rows = await pool.query(
      `SELECT n.*, u.full_name AS created_by_name, l.title AS lead_title, l.id AS lead_id, c.company_name,
              CASE WHEN cc.id IS NULL THEN NULL ELSE json_build_object('name', cc.name, 'title', cc.designation, 'phone', cc.phone) END AS contact_person
       FROM notes n
       JOIN leads l ON l.id = n.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = n.created_by
       LEFT JOIN company_contacts cc ON cc.id = n.contact_id
       ORDER BY n.created_at DESC
       LIMIT 300`
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}
