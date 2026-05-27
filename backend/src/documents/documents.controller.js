import path from "path";
import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendError, sendSuccess } from "../utils/api-response.js";
import {
  ALLOWED_CATEGORIES,
  ALLOWED_ENTITY_TYPES,
  ALLOWED_EXTENSIONS,
  MAX_FILES_PER_ENTITY
} from "./documents.constants.js";
import { deleteDocumentFile, readDocumentFile, saveDocumentFile } from "./documents.storage.js";

async function assertParentExists(entityType, entityId) {
  const tableByType = {
    company: "companies",
    lead: "leads",
    rfq: "rfqs",
    quotation: "quotations"
  };
  const table = tableByType[entityType];
  if (!table) throw new HttpError(400, "Invalid entity type", "INVALID_ENTITY_TYPE");
  const res = await pool.query(`SELECT id FROM ${table} WHERE id = $1`, [entityId]);
  if (!res.rows[0]) throw new HttpError(404, `${entityType} not found`, "PARENT_NOT_FOUND");
}

async function touchLeadActivityForEntity(entityType, entityId) {
  if (entityType === "lead") {
    await pool.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [entityId]);
    return;
  }
  if (entityType === "rfq") {
    await pool.query(
      "UPDATE leads SET last_activity_at = NOW() WHERE id = (SELECT lead_id FROM rfqs WHERE id = $1)",
      [entityId]
    );
    return;
  }
  if (entityType === "quotation") {
    await pool.query(
      `UPDATE leads
       SET last_activity_at = NOW()
       WHERE id = (
         SELECT r.lead_id
         FROM quotations q
         JOIN rfqs r ON r.id = q.rfq_id
         WHERE q.id = $1
       )`,
      [entityId]
    );
  }
}

function validateEntityInput(entityType) {
  if (!ALLOWED_ENTITY_TYPES.includes(entityType)) {
    throw new HttpError(400, "Invalid entity type", "INVALID_ENTITY_TYPE");
  }
}

function extractCategory(value) {
  const candidate = String(value ?? "other").trim() || "other";
  if (!ALLOWED_CATEGORIES.has(candidate)) {
    throw new HttpError(400, "Invalid document category", "INVALID_DOCUMENT_CATEGORY");
  }
  return candidate;
}

export function listDocuments(req, res, next) {
  void (async () => {
    const { entityType, entityId } = req.params;
    validateEntityInput(entityType);
    await assertParentExists(entityType, entityId);
    const rows = await pool.query(
      `SELECT d.id, d.entity_type, d.entity_id, d.file_name, d.mime_type, d.file_size, d.category,
              d.description, d.created_at, d.uploaded_by, u.full_name AS uploaded_by_name
       FROM public.documents d
       LEFT JOIN users u ON u.id = d.uploaded_by
       WHERE d.entity_type = $1 AND d.entity_id = $2
       ORDER BY d.created_at DESC`,
      [entityType, entityId]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function uploadDocuments(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) throw new HttpError(401, "Unauthorized", "UNAUTHORIZED");
    const { entityType, entityId } = req.params;
    validateEntityInput(entityType);
    await assertParentExists(entityType, entityId);

    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) throw new HttpError(400, "No files uploaded", "FILES_REQUIRED");

    const existingCountRes = await pool.query(
      "SELECT COUNT(*)::int AS total FROM public.documents WHERE entity_type = $1 AND entity_id = $2",
      [entityType, entityId]
    );
    const existingCount = existingCountRes.rows[0]?.total ?? 0;
    if (existingCount + files.length > MAX_FILES_PER_ENTITY) {
      throw new HttpError(400, "Maximum 20 files allowed per entity", "DOCUMENT_LIMIT_REACHED");
    }

    const category = extractCategory(req.body.category);
    const description = req.body.description ? String(req.body.description).trim() : null;
    const savedRows = [];
    for (const file of files) {
      const ext = path.extname(file.originalname || "").slice(1).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        throw new HttpError(400, `Unsupported file type: ${ext || "unknown"}`, "INVALID_FILE_TYPE");
      }
      const saved = await saveDocumentFile({
        entityType,
        entityId,
        originalName: file.originalname,
        buffer: file.buffer
      });
      const inserted = await pool.query(
        `INSERT INTO public.documents (
          entity_type, entity_id, uploaded_by, file_name, storage_key, mime_type, file_size, category, description
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING id, entity_type, entity_id, uploaded_by, file_name, mime_type, file_size, category, description, created_at`,
        [
          entityType,
          entityId,
          auth.userId,
          saved.fileName,
          saved.storageKey,
          file.mimetype || "application/octet-stream",
          file.size ?? 0,
          category,
          description
        ]
      );
      savedRows.push(inserted.rows[0]);
    }
    await touchLeadActivityForEntity(entityType, entityId);
    sendSuccess(res, savedRows, 201);
  })().catch(next);
}

export function downloadDocument(req, res, next) {
  void (async () => {
    const documentRes = await pool.query("SELECT * FROM public.documents WHERE id = $1", [req.params.id]);
    const document = documentRes.rows[0];
    if (!document) throw new HttpError(404, "Document not found", "DOCUMENT_NOT_FOUND");
    const data = await readDocumentFile(document.storage_key);
    res.setHeader("Content-Type", document.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${document.file_name}"`);
    res.end(data);
  })().catch(next);
}

export function deleteDocument(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) throw new HttpError(401, "Unauthorized", "UNAUTHORIZED");
    const documentRes = await pool.query("SELECT * FROM public.documents WHERE id = $1", [req.params.id]);
    const document = documentRes.rows[0];
    if (!document) throw new HttpError(404, "Document not found", "DOCUMENT_NOT_FOUND");
    const isOwner = document.uploaded_by === auth.userId;
    const isAdmin = auth.role === "admin";
    if (!isOwner && !isAdmin) {
      sendError(res, 403, "NOT_DOCUMENT_OWNER", "You do not have permission to delete this document");
      return;
    }
    await pool.query("DELETE FROM public.documents WHERE id = $1", [req.params.id]);
    try {
      await deleteDocumentFile(document.storage_key);
    } catch {
      // Ignore missing file on disk to keep DB source-of-truth cleanup simple.
    }
    await touchLeadActivityForEntity(document.entity_type, document.entity_id);
    sendSuccess(res, { id: req.params.id });
  })().catch(next);
}
