import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendList, sendSuccess } from "../utils/api-response.js";
import { exchangeCode, getZohoConnectUrl } from "../rfq-inbox/zoho-mail.service.js";
import { contactCreateSchema, contactUpdateSchema, createSchema, updateSchema } from "./vendors.validation.js";
import { getZohoVendorSheetStatus, syncVendorsFromZohoSheet } from "./zoho-vendor-sheet.service.js";

function pickPagination(query) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

export function listVendors(req, res, next) { void (async () => {
  const search = String(req.query.search ?? "").trim();
  const { page, limit, offset } = pickPagination(req.query);
  const where = ["v.is_archived = FALSE"];
  const params = [];
  if (search) {
    params.push(`%${search}%`);
    where.push(`(v.vendor_name ILIKE $${params.length} OR v.display_name ILIKE $${params.length} OR v.email ILIKE $${params.length})`);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const totalRes = await pool.query(`SELECT COUNT(*)::int AS total FROM vendors v ${whereSql}`, params);
  params.push(limit, offset);
  const rows = await pool.query(
    `SELECT v.*,
            (SELECT COUNT(*)::int FROM purchase_orders po WHERE po.vendor_id = v.id AND po.is_archived = FALSE) AS purchase_orders_count,
            (SELECT COUNT(*)::int FROM vendor_contacts vc WHERE vc.vendor_id = v.id AND vc.is_active = TRUE) AS contacts_count
     FROM vendors v ${whereSql}
     ORDER BY v.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  sendList(res, rows.rows, totalRes.rows[0]?.total ?? 0, page, limit);
})().catch(next); }

export function createVendor(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = createSchema.parse(req.body ?? {});
  const keys = Object.keys(payload);
  const values = Object.values(payload);
  const cols = ["created_by", ...keys];
  const params = [req.auth.userId, ...values];
  const placeholders = params.map((_, i) => `$${i + 1}`);
  const result = await pool.query(`INSERT INTO vendors (${cols.join(",")}) VALUES (${placeholders.join(",")}) RETURNING *`, params);
  sendSuccess(res, result.rows[0], 201);
})().catch(next); }

export function getVendor(req, res, next) { void (async () => {
  const result = await pool.query("SELECT * FROM vendors WHERE id = $1", [req.params.id]);
  if (!result.rows[0]) throw new HttpError(404, "Vendor not found");
  sendSuccess(res, result.rows[0]);
})().catch(next); }

export function updateVendor(req, res, next) { void (async () => {
  const payload = updateSchema.parse(req.body ?? {});
  const keys = Object.keys(payload);
  if (!keys.length) throw new HttpError(400, "No fields to update");
  const setSql = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const params = [req.params.id, ...keys.map((k) => payload[k])];
  const result = await pool.query(`UPDATE vendors SET ${setSql}, updated_at = NOW() WHERE id = $1 RETURNING *`, params);
  if (!result.rows[0]) throw new HttpError(404, "Vendor not found");
  sendSuccess(res, result.rows[0]);
})().catch(next); }

export function removeVendor(req, res, next) { void (async () => {
  const mode = String(req.query.mode ?? "").toLowerCase();
  if (mode === "delete") {
    const result = await pool.query("DELETE FROM vendors WHERE id = $1 RETURNING id", [req.params.id]);
    if (!result.rows[0]) throw new HttpError(404, "Vendor not found");
    sendSuccess(res, { id: result.rows[0].id, deleted: true });
    return;
  }
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const result = await pool.query("UPDATE vendors SET is_archived = TRUE, archived_at = NOW(), archived_by = $2 WHERE id = $1 RETURNING id", [req.params.id, req.auth.userId]);
  if (!result.rows[0]) throw new HttpError(404, "Vendor not found");
  sendSuccess(res, { id: result.rows[0].id, is_archived: true });
})().catch(next); }

export function listVendorContacts(req, res, next) { void (async () => {
  const rows = await pool.query("SELECT * FROM vendor_contacts WHERE vendor_id = $1 ORDER BY is_primary DESC, created_at ASC", [req.params.vendorId]);
  sendSuccess(res, rows.rows);
})().catch(next); }

export function createVendorContact(req, res, next) { void (async () => {
  const payload = contactCreateSchema.parse(req.body ?? {});
  const result = await pool.query(
    `INSERT INTO vendor_contacts (vendor_id, salutation, first_name, last_name, display_name, email, work_phone, mobile, is_primary)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.params.vendorId, payload.salutation ?? null, payload.first_name ?? null, payload.last_name ?? null, payload.display_name ?? null, payload.email ?? null, payload.work_phone ?? null, payload.mobile ?? null, payload.is_primary ?? false]
  );
  if (result.rows[0].is_primary) {
    await pool.query("UPDATE vendor_contacts SET is_primary = FALSE WHERE vendor_id = $1 AND id <> $2", [req.params.vendorId, result.rows[0].id]);
  }
  sendSuccess(res, result.rows[0], 201);
})().catch(next); }

export function updateVendorContact(req, res, next) { void (async () => {
  const payload = contactUpdateSchema.parse(req.body ?? {});
  const keys = Object.keys(payload);
  if (!keys.length) throw new HttpError(400, "No fields to update");
  const setSql = keys.map((k, i) => `${k} = $${i + 3}`).join(", ");
  const params = [req.params.vendorId, req.params.contactId, ...keys.map((k) => payload[k])];
  const result = await pool.query(`UPDATE vendor_contacts SET ${setSql}, updated_at = NOW() WHERE vendor_id = $1 AND id = $2 RETURNING *`, params);
  if (!result.rows[0]) throw new HttpError(404, "Vendor contact not found");
  if (result.rows[0].is_primary) {
    await pool.query("UPDATE vendor_contacts SET is_primary = FALSE WHERE vendor_id = $1 AND id <> $2", [req.params.vendorId, result.rows[0].id]);
  }
  sendSuccess(res, result.rows[0]);
})().catch(next); }

export function deactivateVendorContact(req, res, next) { void (async () => {
  const result = await pool.query("UPDATE vendor_contacts SET is_active = FALSE, updated_at = NOW() WHERE vendor_id = $1 AND id = $2 RETURNING id", [req.params.vendorId, req.params.contactId]);
  if (!result.rows[0]) throw new HttpError(404, "Vendor contact not found");
  sendSuccess(res, { id: result.rows[0].id, is_active: false });
})().catch(next); }

export function setPrimaryVendorContact(req, res, next) { void (async () => {
  const check = await pool.query("SELECT id FROM vendor_contacts WHERE vendor_id = $1 AND id = $2", [req.params.vendorId, req.params.contactId]);
  if (!check.rows[0]) throw new HttpError(404, "Vendor contact not found");
  await pool.query("UPDATE vendor_contacts SET is_primary = FALSE WHERE vendor_id = $1", [req.params.vendorId]);
  await pool.query("UPDATE vendor_contacts SET is_primary = TRUE WHERE vendor_id = $1 AND id = $2", [req.params.vendorId, req.params.contactId]);
  sendSuccess(res, { id: req.params.contactId, is_primary: true });
})().catch(next); }

export function zohoVendorSheetStatus(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const status = await getZohoVendorSheetStatus(req.auth.userId);
  sendSuccess(res, status);
})().catch(next); }

export function zohoVendorSheetConnectUrl(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const url = getZohoConnectUrl({ state: "vendor_sheet_sync" });
  sendSuccess(res, { url });
})().catch(next); }

export function zohoVendorSheetCallback(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const code = String(req.body?.code ?? "").trim();
  if (!code) throw new HttpError(400, "Code is required");
  await exchangeCode(req.auth.userId, code);
  const status = await getZohoVendorSheetStatus(req.auth.userId);
  sendSuccess(res, status);
})().catch(next); }

export function zohoVendorSheetSync(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const workbookName = String(req.body?.workbook_name ?? "").trim() || undefined;
  const worksheetName = String(req.body?.worksheet_name ?? "").trim() || undefined;
  const result = await syncVendorsFromZohoSheet({
    userId: req.auth.userId,
    workbookName,
    worksheetName
  });
  sendSuccess(res, result);
})().catch(next); }
