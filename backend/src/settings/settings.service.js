import { pool } from "../config/database.js";
import { updateUserRole } from "../services/user.service.js";
import { getWorkflowAutomationSettings, updateWorkflowAutomationSettings as updateWorkflowSettingsService } from "../services/workflow-automation.service.js";

function mapProfile(row) {
  return row
    ? {
        company_name: row.company_name ?? "",
        company_email: row.company_email ?? "",
        company_phone: row.company_phone ?? "",
        accounts_email: row.accounts_email ?? "",
        updated_at: row.updated_at?.toISOString?.() ?? null
      }
    : {
        company_name: "",
        company_email: "",
        company_phone: "",
        accounts_email: "",
        updated_at: null
      };
}

function mapDocumentPreferences(row) {
  return row
    ? {
        quotation_validity_days: Number(row.quotation_validity_days ?? 30),
        default_gst_treatment: row.default_gst_treatment ?? "Registered Business - Regular",
        default_payment_terms: row.default_payment_terms ?? "",
        default_delivery_terms: row.default_delivery_terms ?? "",
        default_delivery_weeks: row.default_delivery_weeks ?? 4,
        default_subject_prefix: row.default_subject_prefix ?? "Quotation for",
        default_customer_note: row.default_customer_note ?? "",
        default_commercial_notes: row.default_commercial_notes ?? "",
        default_terms_and_conditions: row.default_terms_and_conditions ?? "",
        updated_at: row.updated_at?.toISOString?.() ?? null
      }
    : {
        quotation_validity_days: 30,
        default_gst_treatment: "Registered Business - Regular",
        default_payment_terms: "As mutually agreed in the purchase order.",
        default_delivery_terms: "Ex-works / freight extra as applicable",
        default_delivery_weeks: 4,
        default_subject_prefix: "Quotation for",
        default_customer_note: "",
        default_commercial_notes: "",
        default_terms_and_conditions: "",
        updated_at: null
      };
}

function mapTemplateRow(row) {
  return {
    id: row.id,
    name: row.name,
    document_type: row.document_type,
    is_active: Boolean(row.is_active),
    subject: row.subject ?? "",
    customer_note: row.customer_note ?? "",
    commercial_notes: row.commercial_notes ?? "",
    terms_and_conditions: row.terms_and_conditions ?? "",
    payment_terms: row.payment_terms ?? "",
    delivery_terms: row.delivery_terms ?? "",
    delivery_weeks: row.delivery_weeks ?? null,
    shipping_charges: Number(row.shipping_charges ?? 0),
    adjustment_amount: Number(row.adjustment_amount ?? 0),
    tds_amount: Number(row.tds_amount ?? 0),
    tcs_amount: Number(row.tcs_amount ?? 0),
    created_at: row.created_at?.toISOString?.() ?? null,
    updated_at: row.updated_at?.toISOString?.() ?? null
  };
}

function mapAccessRow(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    designation: row.designation ?? "",
    phone: row.phone ?? "",
    can_login: Boolean(row.can_login),
    is_active: Boolean(row.is_active),
    registered_user_id: row.registered_user_id ?? null,
    registered: Boolean(row.registered_user_id),
    created_at: row.created_at?.toISOString?.() ?? null,
    updated_at: row.updated_at?.toISOString?.() ?? null
  };
}

export async function getWorkspaceSettings() {
  const [profileResult, documentPreferencesResult, documentTemplatesResult, accessUsersResult] = await Promise.all([
    pool.query(
      `SELECT company_name, company_email, company_phone, accounts_email, updated_at
       FROM workspace_profile
       WHERE id = TRUE`
    ),
    pool.query(
      `SELECT quotation_validity_days, default_gst_treatment, default_payment_terms, default_delivery_terms,
              default_delivery_weeks, default_subject_prefix, default_customer_note, default_commercial_notes,
              default_terms_and_conditions, updated_at
       FROM workspace_document_preferences
       WHERE id = TRUE`
    ),
    pool.query(
      `SELECT id, name, document_type, is_active, subject, customer_note, commercial_notes, terms_and_conditions,
              payment_terms, delivery_terms, delivery_weeks, shipping_charges, adjustment_amount, tds_amount, tcs_amount,
              created_at, updated_at
       FROM workspace_document_templates
       WHERE is_active = TRUE
       ORDER BY LOWER(name) ASC, created_at ASC`
    ),
    pool.query(
      `SELECT id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at
       FROM workspace_access_users
       ORDER BY LOWER(full_name) ASC, created_at ASC`
    )
  ]);

  return {
    profile: mapProfile(profileResult.rows[0]),
    documentPreferences: mapDocumentPreferences(documentPreferencesResult.rows[0]),
    documentTemplates: documentTemplatesResult.rows.map(mapTemplateRow),
    accessUsers: accessUsersResult.rows.map(mapAccessRow),
    workflowAutomation: await getWorkflowAutomationSettings()
  };
}

export async function updateDocumentPreferences(payload, userId) {
  const fields = [];
  const values = [userId];
  const push = (column, value) => {
    values.push(value);
    fields.push(`${column} = $${values.length}`);
  };

  if ("quotation_validity_days" in payload) push("quotation_validity_days", payload.quotation_validity_days);
  if ("default_gst_treatment" in payload) push("default_gst_treatment", payload.default_gst_treatment);
  if ("default_payment_terms" in payload) push("default_payment_terms", payload.default_payment_terms || null);
  if ("default_delivery_terms" in payload) push("default_delivery_terms", payload.default_delivery_terms || null);
  if ("default_delivery_weeks" in payload) push("default_delivery_weeks", payload.default_delivery_weeks ?? null);
  if ("default_subject_prefix" in payload) push("default_subject_prefix", payload.default_subject_prefix || null);
  if ("default_customer_note" in payload) push("default_customer_note", payload.default_customer_note || null);
  if ("default_commercial_notes" in payload) push("default_commercial_notes", payload.default_commercial_notes || null);
  if ("default_terms_and_conditions" in payload) push("default_terms_and_conditions", payload.default_terms_and_conditions || null);
  fields.push("updated_by = $1");
  fields.push("updated_at = NOW()");

  const result = await pool.query(
    `UPDATE workspace_document_preferences
     SET ${fields.join(", ")}
     WHERE id = TRUE
     RETURNING quotation_validity_days, default_gst_treatment, default_payment_terms, default_delivery_terms,
               default_delivery_weeks, default_subject_prefix, default_customer_note, default_commercial_notes,
               default_terms_and_conditions, updated_at`,
    values
  );
  return mapDocumentPreferences(result.rows[0]);
}

export async function createDocumentTemplate(payload, userId) {
  const result = await pool.query(
    `INSERT INTO workspace_document_templates (
      name, document_type, is_active, subject, customer_note, commercial_notes, terms_and_conditions,
      payment_terms, delivery_terms, delivery_weeks, shipping_charges, adjustment_amount, tds_amount, tcs_amount,
      created_by, updated_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15)
    RETURNING id, name, document_type, is_active, subject, customer_note, commercial_notes, terms_and_conditions,
              payment_terms, delivery_terms, delivery_weeks, shipping_charges, adjustment_amount, tds_amount, tcs_amount,
              created_at, updated_at`,
    [
      payload.name.trim(),
      payload.document_type ?? "quotation",
      payload.is_active ?? true,
      payload.subject ?? null,
      payload.customer_note ?? null,
      payload.commercial_notes ?? null,
      payload.terms_and_conditions ?? null,
      payload.payment_terms ?? null,
      payload.delivery_terms ?? null,
      payload.delivery_weeks ?? null,
      payload.shipping_charges ?? 0,
      payload.adjustment_amount ?? 0,
      payload.tds_amount ?? 0,
      payload.tcs_amount ?? 0,
      userId
    ]
  );
  return mapTemplateRow(result.rows[0]);
}

export async function updateWorkflowAutomationSettings(payload, userId) {
  return updateWorkflowSettingsService(payload, userId);
}

export async function updateWorkspaceProfile(payload, userId) {
  const result = await pool.query(
    `UPDATE workspace_profile
     SET company_name = $1,
         company_email = NULLIF($2, ''),
         company_phone = NULLIF($3, ''),
         accounts_email = NULLIF($4, ''),
         updated_by = $5,
         updated_at = NOW()
     WHERE id = TRUE
     RETURNING company_name, company_email, company_phone, accounts_email, updated_at`,
    [
      payload.company_name?.trim() || null,
      payload.company_email?.trim() || "",
      payload.company_phone?.trim() || "",
      payload.accounts_email?.trim() || "",
      userId
    ]
  );
  return mapProfile(result.rows[0]);
}

export async function createWorkspaceAccessUser(payload, userId) {
  const result = await pool.query(
    `INSERT INTO workspace_access_users (
      full_name, email, role, designation, phone, can_login, is_active, created_by, updated_by
    ) VALUES ($1, LOWER($2), $3, $4, $5, $6, $7, $8, $8)
    RETURNING id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at`,
    [
      payload.full_name.trim(),
      payload.email.trim(),
      payload.role,
      payload.designation?.trim() || null,
      payload.phone?.trim() || null,
      payload.can_login ?? true,
      payload.is_active ?? true,
      userId
    ]
  );
  return mapAccessRow(result.rows[0]);
}

export async function updateWorkspaceAccessUser(id, payload, userId) {
  const fields = [];
  const values = [id];

  const push = (column, value) => {
    values.push(value);
    fields.push(`${column} = $${values.length}`);
  };

  if ("full_name" in payload) push("full_name", payload.full_name?.trim() || "");
  if ("email" in payload) push("email", payload.email?.trim().toLowerCase() || "");
  if ("role" in payload) push("role", payload.role);
  if ("designation" in payload) push("designation", payload.designation?.trim() || null);
  if ("phone" in payload) push("phone", payload.phone?.trim() || null);
  if ("can_login" in payload) push("can_login", payload.can_login);
  if ("is_active" in payload) push("is_active", payload.is_active);
  push("updated_by", userId);
  fields.push("updated_at = NOW()");

  const result = await pool.query(
    `UPDATE workspace_access_users
     SET ${fields.join(", ")}
     WHERE id = $1
     RETURNING id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at`,
    values
  );
  const row = result.rows[0];
  if (!row) return null;
  if (row.registered_user_id && payload.role) {
    await updateUserRole(row.registered_user_id, payload.role);
  }
  return mapAccessRow(row);
}

export async function deactivateWorkspaceAccessUser(id, userId) {
  const result = await pool.query(
    `UPDATE workspace_access_users
     SET is_active = FALSE,
         can_login = FALSE,
         updated_by = $2,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at`,
    [id, userId]
  );
  return result.rows[0] ? mapAccessRow(result.rows[0]) : null;
}

export async function deleteWorkspaceAccessUser(id) {
  const result = await pool.query(
    `DELETE FROM workspace_access_users
     WHERE id = $1
     RETURNING id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at`,
    [id]
  );
  return result.rows[0] ? mapAccessRow(result.rows[0]) : null;
}

export async function findAccessUserByEmail(email) {
  const result = await pool.query(
    `SELECT id, full_name, email, role, designation, phone, can_login, is_active, registered_user_id, created_at, updated_at
     FROM workspace_access_users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  return result.rows[0] ? mapAccessRow(result.rows[0]) : null;
}

export async function linkAccessUserToRegisteredUser(email, userId) {
  await pool.query(
    `UPDATE workspace_access_users
     SET registered_user_id = $2,
         updated_at = NOW()
     WHERE LOWER(email) = LOWER($1)`,
    [email, userId]
  );
}

export async function countAccessUsers() {
  const result = await pool.query("SELECT COUNT(*)::int AS total FROM workspace_access_users");
  return Number(result.rows[0]?.total ?? 0);
}
