import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { createContactSchema, updateContactSchema } from "./company-contacts.validation.js";

async function ensureCompany(companyId) {
  const company = await pool.query("SELECT id FROM companies WHERE id = $1", [companyId]);
  if (!company.rows[0]) {
    throw new HttpError(404, "Company not found");
  }
}

async function ensureContact(companyId, contactId) {
  const result = await pool.query(
    "SELECT * FROM company_contacts WHERE id = $1 AND company_id = $2",
    [contactId, companyId]
  );
  if (!result.rows[0]) {
    throw new HttpError(404, "Contact not found");
  }
  return result.rows[0];
}

function normalize(payload) {
  const body = { ...payload };
  Object.keys(body).forEach((key) => {
    if (body[key] === undefined) {
      delete body[key];
    }
  });
  return body;
}

function isUniqueViolation(err) {
  return err && typeof err === "object" && "code" in err && err.code === "23505";
}

export function listByCompany(req, res, next) {
  void (async () => {
    await ensureCompany(req.params.companyId);
    const rows = await pool.query(
      `SELECT *
       FROM company_contacts
       WHERE company_id = $1
       ORDER BY is_active DESC, is_primary DESC, created_at ASC`,
      [req.params.companyId]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function create(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    await ensureCompany(req.params.companyId);
    const payload = normalize(createContactSchema.parse(req.body));
    const existingCount = await pool.query(
      "SELECT COUNT(*)::int AS count FROM company_contacts WHERE company_id = $1 AND is_active = TRUE",
      [req.params.companyId]
    );
    const shouldBePrimary = Number(existingCount.rows[0]?.count ?? 0) === 0;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const insert = await client.query(
        `INSERT INTO company_contacts (
          company_id, name, designation, department, email, phone, alternate_phone, is_primary, is_active, notes, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9, TRUE),$10,$11)
        RETURNING *`,
        [
          req.params.companyId,
          payload.name,
          payload.designation ?? null,
          payload.department ?? null,
          payload.email,
          payload.phone ?? null,
          payload.alternate_phone ?? null,
          shouldBePrimary ? true : Boolean(payload.is_primary),
          payload.is_active,
          payload.notes ?? null,
          req.auth.userId
        ]
      );
      const row = insert.rows[0];
      if (row.is_primary) {
        await client.query(
          `UPDATE company_contacts
           SET is_primary = FALSE
           WHERE company_id = $1 AND id <> $2 AND is_primary = TRUE`,
          [req.params.companyId, row.id]
        );
      }
      await client.query("COMMIT");
      sendSuccess(res, row, 201);
    } catch (err) {
      await client.query("ROLLBACK");
      if (isUniqueViolation(err)) {
        throw new HttpError(409, "Contact email already exists for this company", "CONTACT_EMAIL_DUPLICATE");
      }
      throw err;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function update(req, res, next) {
  void (async () => {
    await ensureCompany(req.params.companyId);
    await ensureContact(req.params.companyId, req.params.contactId);
    const payload = normalize(updateContactSchema.parse(req.body));
    const keys = Object.keys(payload);
    if (!keys.length) {
      throw new HttpError(400, "No fields to update");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const params = [req.params.contactId, req.params.companyId];
      const setSql = keys.map((key) => {
        params.push(payload[key] ?? null);
        return `${key} = $${params.length}`;
      });
      const result = await client.query(
        `UPDATE company_contacts
         SET ${setSql.join(", ")}
         WHERE id = $1 AND company_id = $2
         RETURNING *`,
        params
      );
      const row = result.rows[0];
      if (!row) throw new HttpError(404, "Contact not found");
      if (row.is_primary) {
        await client.query(
          `UPDATE company_contacts
           SET is_primary = FALSE
           WHERE company_id = $1 AND id <> $2 AND is_primary = TRUE`,
          [req.params.companyId, row.id]
        );
      }
      await client.query("COMMIT");
      sendSuccess(res, row);
    } catch (err) {
      await client.query("ROLLBACK");
      if (isUniqueViolation(err)) {
        throw new HttpError(409, "Contact email already exists for this company", "CONTACT_EMAIL_DUPLICATE");
      }
      throw err;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function setPrimary(req, res, next) {
  void (async () => {
    await ensureCompany(req.params.companyId);
    await ensureContact(req.params.companyId, req.params.contactId);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE company_contacts SET is_primary = FALSE WHERE company_id = $1", [req.params.companyId]);
      const updated = await client.query(
        `UPDATE company_contacts
         SET is_primary = TRUE, is_active = TRUE
         WHERE id = $1 AND company_id = $2
         RETURNING *`,
        [req.params.contactId, req.params.companyId]
      );
      await client.query("COMMIT");
      sendSuccess(res, updated.rows[0]);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function remove(req, res, next) {
  void (async () => {
    await ensureCompany(req.params.companyId);
    const existing = await ensureContact(req.params.companyId, req.params.contactId);
    const result = await pool.query(
      `UPDATE company_contacts
       SET is_active = FALSE, is_primary = FALSE
       WHERE id = $1 AND company_id = $2
       RETURNING *`,
      [req.params.contactId, req.params.companyId]
    );
    const contact = result.rows[0];

    if (existing.is_primary) {
      const nextPrimary = await pool.query(
        `SELECT id
         FROM company_contacts
         WHERE company_id = $1 AND is_active = TRUE AND id <> $2
         ORDER BY created_at ASC
         LIMIT 1`,
        [req.params.companyId, req.params.contactId]
      );
      if (nextPrimary.rows[0]?.id) {
        await pool.query(
          "UPDATE company_contacts SET is_primary = TRUE WHERE id = $1",
          [nextPrimary.rows[0].id]
        );
      }
    }

    sendSuccess(res, contact);
  })().catch(next);
}

