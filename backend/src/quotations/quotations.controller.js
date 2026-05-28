import puppeteer from "puppeteer";
import { pool } from "../config/database.js";
import { generateQuotationEmailDraft, generateQuotationNextBestAction } from "../services/ai.service.js";
import { sendNewMessage, sendReplyMessage } from "../rfq-inbox/zoho-mail.service.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import {
  parseApprovalPayload,
  parseEmailDraftPayload,
  parseEmailSendPayload,
  parseCreatePayload,
  parseDuplicatePayload,
  parseDeleteQuery,
  parseGlobalListQuery,
  parseInvoiceFinancePayload,
  parseLineItemPayload,
  parseNegotiationPayload,
  parseRevisionPayload,
  parseSendPayload,
  parseStatusPayload,
  parseUpdatePayload
} from "./quotations.validation.js";
import { buildQuotationApprovalState, ensureQuoteFollowup, getWorkflowAutomationSettings } from "../services/workflow-automation.service.js";

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value ?? 0));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function htmlLines(value) {
  return escapeHtml(value || "-").replace(/\n/g, "<br/>");
}

function shouldShowAmount(value) {
  return Math.abs(Number(value ?? 0)) > 0.0001;
}

function toDisplayDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function computeEffectiveStatus(row) {
  if (["sent", "under_negotiation"].includes(row.status) && row.valid_until && new Date(row.valid_until) < new Date(new Date().toDateString())) return "expired";
  return row.status;
}

function withContactPerson(row) {
  return {
    ...row,
    display_quote_number: formatQuoteDisplayNumber(row.quote_number, row.document_type),
    contact_person: row.company_contact_name
      ? { name: row.company_contact_name, title: row.company_contact_title ?? null, phone: row.company_contact_phone ?? null }
      : null
  };
}

async function withWorkflowAutomation(row) {
  const settings = await getWorkflowAutomationSettings();
  return {
    ...row,
    workflow_automation: buildQuotationApprovalState(row, settings)
  };
}

function formatQuoteDisplayNumber(raw, documentType = "quotation") {
  const value = String(raw ?? "").trim();
  if (!value) return "-";
  if (documentType === "invoice") {
    const invMatch = value.match(/^INV(\d+)$/i);
    if (invMatch) return `#INV${String(Number(invMatch[1] || 0)).padStart(4, "0")}`;
  }
  const qtMatch = value.match(/^QT(\d+)$/i);
  if (qtMatch) return `#QT${String(Number(qtMatch[1] || 0)).padStart(4, "0")}`;
  const legacyMatch = value.match(/(?:ENCON|INDUSFLOW)-\d{4}-(\d{1,})/i);
  if (legacyMatch) return `#QT${String(Number(legacyMatch[1] || 0)).padStart(4, "0")}`;
  const trailingDigits = value.match(/(\d+)$/);
  if (trailingDigits) return `#QT${String(Number(trailingDigits[1] || 0)).padStart(4, "0")}`;
  return `#${value}`;
}

function normalizeQuoteNumberInput(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return value;
  const cleaned = value.startsWith("#") ? value.slice(1) : value;
  const qtMatch = cleaned.match(/^QT(\d+)$/i);
  if (qtMatch) return `QT${String(Number(qtMatch[1] || 0)).padStart(4, "0")}`;
  return cleaned.toUpperCase();
}

function taxPctFromCode(code) {
  switch (String(code ?? "").toLowerCase()) {
    case "non_taxable":
    case "non_gst_supply":
    case "gst_0":
      return 0;
    case "gst_5":
      return 5;
    case "gst_12":
      return 12;
    case "gst_18":
      return 18;
    case "gst_28":
      return 28;
    default:
      return 18;
  }
}

function resolveLineTax(row, fallbackPct = 18) {
  const directPct = Number(row?.tax_pct);
  if (Number.isFinite(directPct)) return directPct;
  if (row?.tax_code) return taxPctFromCode(row.tax_code);
  return Number(fallbackPct ?? 18) || 18;
}

function buildDefaultTermsAndConditions() {
  return [
    "1. Validity - 30 days from date of quotation.",
    "2. Delivery - To be confirmed at order stage based on final scope.",
    "3. Payment - As mutually agreed in the purchase order.",
    "4. Freight - Extra as applicable."
  ].join("\n");
}

function getSellerState() {
  return String(process.env.QUOTE_COMPANY_STATE ?? "Maharashtra").trim().toLowerCase();
}

function getSellerGstin() {
  return String(process.env.QUOTE_COMPANY_GSTIN ?? "").trim();
}

function normalizeStateName(value) {
  return String(value ?? "").trim().toLowerCase();
}

function computeSupplyTaxMode(placeOfSupply) {
  return normalizeStateName(placeOfSupply) && normalizeStateName(placeOfSupply) === getSellerState()
    ? "intra_state"
    : "inter_state";
}

function resolvePaymentStatus(documentType, dueDate, amountReceived, totalAmount, explicitStatus) {
  if (documentType !== "invoice") return "not_applicable";
  const total = Number(totalAmount ?? 0);
  const received = Number(amountReceived ?? 0);
  if (received >= total && total > 0) return "paid";
  if (received > 0) return "partially_paid";
  if (dueDate && new Date(dueDate) < new Date(new Date().toDateString()) && explicitStatus !== "paid") return "overdue";
  return explicitStatus || "unpaid";
}

function normalizeCommercialPayload(payload, defaults = {}) {
  return {
    reference_number: payload.reference_number ?? defaults.reference_number ?? null,
    subject: payload.subject ?? defaults.subject ?? null,
    project_name: payload.project_name ?? defaults.project_name ?? null,
    salesperson_name: payload.salesperson_name ?? defaults.salesperson_name ?? null,
    place_of_supply: payload.place_of_supply ?? defaults.place_of_supply ?? null,
    gst_treatment: payload.gst_treatment ?? defaults.gst_treatment ?? "Registered Business - Regular",
    gstin_snapshot: payload.gstin_snapshot ?? defaults.gstin_snapshot ?? null,
    shipping_charges: Number(payload.shipping_charges ?? defaults.shipping_charges ?? 0),
    adjustment_amount: Number(payload.adjustment_amount ?? defaults.adjustment_amount ?? 0),
    tds_amount: Number(payload.tds_amount ?? defaults.tds_amount ?? 0),
    tcs_amount: Number(payload.tcs_amount ?? defaults.tcs_amount ?? 0),
    terms_and_conditions: payload.terms_and_conditions ?? defaults.terms_and_conditions ?? buildDefaultTermsAndConditions()
  };
}

async function getCommercialDefaultsForRfq(rfqId, userId, client = pool) {
  const result = await client.query(
    `SELECT c.state, c.gst_number, owner_user.full_name AS owner_name, creator_user.full_name AS creator_name
     FROM rfqs r
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN users owner_user ON owner_user.id = l.owner_id
     LEFT JOIN users creator_user ON creator_user.id = $2
     WHERE r.id = $1`,
    [rfqId, userId]
  );
  const row = result.rows[0] ?? {};
  return {
    place_of_supply: row.state ?? null,
    gstin_snapshot: row.gst_number ?? null,
    salesperson_name: row.owner_name ?? row.creator_name ?? null,
    gst_treatment: "Registered Business - Regular",
    terms_and_conditions: buildDefaultTermsAndConditions(),
    shipping_charges: 0,
    adjustment_amount: 0,
    tds_amount: 0,
    tcs_amount: 0
  };
}

async function getQuotationById(id) {
  const result = await pool.query(
    `SELECT q.*, r.rfq_number, r.title AS rfq_title, r.received_date, r.lead_id,
      l.title AS lead_title, l.contact_name, l.contact_email, l.company_id, l.owner_id,
      c.company_name, c.billing_address, c.delivery_address, c.state AS company_state, c.gst_number AS company_gst_number, u.full_name AS created_by_name,
      owner_user.full_name AS lead_owner_name,
      COALESCE(q.contact_id, r.contact_id, pc.id) AS effective_contact_id,
      COALESCE(qc.name, cc.name, pc.name) AS company_contact_name,
      COALESCE(qc.designation, cc.designation, pc.designation) AS company_contact_title,
      COALESCE(qc.email, cc.email, pc.email) AS company_contact_email,
      COALESCE(qc.phone, cc.phone, pc.phone) AS company_contact_phone,
      au.full_name AS approved_by_name,
      sq.quote_number AS source_quote_number,
      rd.id AS source_detection_id,
      rd.provider_message_id AS source_provider_message_id,
      rd.sender_email AS source_sender_email,
      rd.cc_recipients AS source_cc_recipients,
      rd.bcc_recipients AS source_bcc_recipients
     FROM quotations q
     JOIN rfqs r ON r.id = q.rfq_id
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN company_contacts qc ON qc.id = q.contact_id
     LEFT JOIN company_contacts cc ON cc.id = r.contact_id
     LEFT JOIN quotations sq ON sq.id = q.source_quotation_id
     LEFT JOIN LATERAL (
       SELECT id, provider_message_id, sender_email, cc_recipients, bcc_recipients
       FROM rfq_email_detections
       WHERE created_rfq_id = r.id
       ORDER BY received_at DESC NULLS LAST, created_at DESC
       LIMIT 1
     ) rd ON TRUE
     LEFT JOIN LATERAL (
       SELECT id, name, designation, email, phone
       FROM company_contacts
       WHERE company_id = l.company_id AND is_primary = TRUE AND is_active = TRUE
       ORDER BY created_at ASC
       LIMIT 1
     ) pc ON TRUE
     LEFT JOIN users u ON u.id = q.created_by
     LEFT JOIN users owner_user ON owner_user.id = l.owner_id
     LEFT JOIN users au ON au.id = q.approved_by
     WHERE q.id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

function parseEmailList(value) {
  return String(value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .join(",");
}

async function getDefaultContactForRfq(rfqId, client = pool) {
  const result = await client.query(
    `SELECT COALESCE(rc.id, pc.id) AS contact_id
     FROM rfqs r
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN company_contacts rc ON rc.id = r.contact_id AND rc.company_id = l.company_id AND rc.is_active = TRUE
     LEFT JOIN LATERAL (
       SELECT id
       FROM company_contacts
       WHERE company_id = l.company_id AND is_primary = TRUE AND is_active = TRUE
       ORDER BY created_at ASC
       LIMIT 1
     ) pc ON TRUE
     WHERE r.id = $1`,
    [rfqId]
  );
  return result.rows[0]?.contact_id ?? null;
}

async function validateQuotationContact(rfqId, contactId, client = pool) {
  if (!contactId) return;
  const result = await client.query(
    `SELECT cc.id
     FROM rfqs r
     JOIN leads l ON l.id = r.lead_id
     JOIN company_contacts cc ON cc.company_id = l.company_id
     WHERE r.id = $1 AND cc.id = $2 AND cc.is_active = TRUE`,
    [rfqId, contactId]
  );
  if (!result.rows[0]) {
    throw new HttpError(400, "Selected contact does not belong to quotation company", "CONTACT_COMPANY_MISMATCH");
  }
}

async function getLineItems(quotationId, client = pool) {
  const result = await client.query("SELECT * FROM quotation_line_items WHERE quotation_id = $1 ORDER BY line_number ASC", [quotationId]);
  return result.rows;
}

async function getQuotationComparison(baseQuotationId, compareQuotationId) {
  const [baseQuote, compareQuote, baseItems, compareItems] = await Promise.all([
    getQuotationById(baseQuotationId),
    getQuotationById(compareQuotationId),
    getLineItems(baseQuotationId),
    getLineItems(compareQuotationId)
  ]);
  if (!baseQuote || !compareQuote) return null;

  const summaryDiff = {
    total_amount: Number(baseQuote.total_amount ?? 0) - Number(compareQuote.total_amount ?? 0),
    subtotal: Number(baseQuote.subtotal ?? 0) - Number(compareQuote.subtotal ?? 0),
    tax_amount: Number(baseQuote.tax_amount ?? 0) - Number(compareQuote.tax_amount ?? 0),
    valid_until_changed: String(baseQuote.valid_until ?? "") !== String(compareQuote.valid_until ?? ""),
    delivery_weeks_changed: Number(baseQuote.delivery_weeks ?? 0) !== Number(compareQuote.delivery_weeks ?? 0),
    payment_terms_changed: String(baseQuote.payment_terms ?? "") !== String(compareQuote.payment_terms ?? ""),
    notes_changed: String(baseQuote.notes ?? "") !== String(compareQuote.notes ?? "")
  };

  const compareMap = new Map(compareItems.map((item) => [`${String(item.description ?? "").trim().toLowerCase()}::${String(item.part_number ?? "").trim().toLowerCase()}`, item]));
  const baseMap = new Map(baseItems.map((item) => [`${String(item.description ?? "").trim().toLowerCase()}::${String(item.part_number ?? "").trim().toLowerCase()}`, item]));

  const changed = [];
  const added = [];
  const removed = [];

  for (const item of baseItems) {
    const key = `${String(item.description ?? "").trim().toLowerCase()}::${String(item.part_number ?? "").trim().toLowerCase()}`;
    const previous = compareMap.get(key);
    if (!previous) {
      added.push(item);
      continue;
    }
    if (
      Number(item.quantity ?? 0) !== Number(previous.quantity ?? 0) ||
      Number(item.unit_price ?? 0) !== Number(previous.unit_price ?? 0) ||
      Number(item.line_total ?? 0) !== Number(previous.line_total ?? 0) ||
      String(item.tax_code ?? "") !== String(previous.tax_code ?? "")
    ) {
      changed.push({ current: item, previous });
    }
  }

  for (const item of compareItems) {
    const key = `${String(item.description ?? "").trim().toLowerCase()}::${String(item.part_number ?? "").trim().toLowerCase()}`;
    if (!baseMap.has(key)) removed.push(item);
  }

  return {
    current: withContactPerson({ ...baseQuote, effective_status: computeEffectiveStatus(baseQuote), line_items: baseItems }),
    previous: withContactPerson({ ...compareQuote, effective_status: computeEffectiveStatus(compareQuote), line_items: compareItems }),
    diff: {
      summary: summaryDiff,
      line_items: { added, removed, changed }
    }
  };
}

async function recalcTotals(client, quotationId) {
  const items = await getLineItems(quotationId, client);
  const subtotal = items.reduce((sum, it) => sum + Number(it.line_total ?? 0), 0);
  const hdr = await client.query("SELECT document_type, discount_pct, tax_pct, shipping_charges, adjustment_amount, tds_amount, tcs_amount, place_of_supply, due_date, amount_received, payment_status FROM quotations WHERE id = $1", [quotationId]);
  const discountPct = Number(hdr.rows[0]?.discount_pct ?? 0);
  const shippingCharges = Number(hdr.rows[0]?.shipping_charges ?? 0);
  const adjustmentAmount = Number(hdr.rows[0]?.adjustment_amount ?? 0);
  const tdsAmount = Number(hdr.rows[0]?.tds_amount ?? 0);
  const tcsAmount = Number(hdr.rows[0]?.tcs_amount ?? 0);
  const discountAmount = subtotal * (discountPct / 100);
  const taxable = subtotal - discountAmount;
  const taxAmount = items.reduce((sum, it) => {
    const rowTaxPct = Number(it.tax_pct ?? hdr.rows[0]?.tax_pct ?? 18);
    return sum + (Number(it.line_total ?? 0) * (rowTaxPct / 100));
  }, 0);
  const supplyTaxMode = computeSupplyTaxMode(hdr.rows[0]?.place_of_supply);
  const cgstAmount = supplyTaxMode === "intra_state" ? taxAmount / 2 : 0;
  const sgstAmount = supplyTaxMode === "intra_state" ? taxAmount / 2 : 0;
  const igstAmount = supplyTaxMode === "inter_state" ? taxAmount : 0;
  const total = taxable + taxAmount + shippingCharges + adjustmentAmount + tcsAmount - tdsAmount;
  const paymentStatus = resolvePaymentStatus(hdr.rows[0]?.document_type, hdr.rows[0]?.due_date, hdr.rows[0]?.amount_received, total, hdr.rows[0]?.payment_status === "overdue" ? null : hdr.rows[0]?.payment_status);
  await client.query(
    `UPDATE quotations
     SET subtotal=$2, discount_amount=$3, tax_amount=$4, total_amount=$5, cgst_amount=$6, sgst_amount=$7, igst_amount=$8, supply_tax_mode=$9, payment_status=$10
     WHERE id=$1`,
    [quotationId, subtotal.toFixed(2), discountAmount.toFixed(2), taxAmount.toFixed(2), total.toFixed(2), cgstAmount.toFixed(2), sgstAmount.toFixed(2), igstAmount.toFixed(2), supplyTaxMode, paymentStatus]
  );
}

async function assertDraft(id, client = pool) {
  const row = await client.query("SELECT status FROM quotations WHERE id = $1", [id]);
  const status = row.rows[0]?.status;
  if (!status) throw new HttpError(404, "Quotation not found");
  if (status !== "draft") throw new HttpError(409, "Quotation already sent", "QUOTATION_ALREADY_SENT");
}

function ensureInvoiceReaderAccess(req, quotation) {
  if (req.auth?.role !== "accountant") return;
  if (!quotation || quotation.document_type !== "invoice") {
    throw new HttpError(403, "Accountants can only read invoices", "FORBIDDEN");
  }
}

export function getNextQuoteNumber(req, res, next) { void (async () => {
  try {
    const seq = await pool.query("SELECT last_number + 1 AS next_number FROM quote_number_global_sequence WHERE id = 1");
    const nextNumber = Number(seq.rows[0]?.next_number ?? 1);
    sendSuccess(res, { quote_number: `QT${String(nextNumber).padStart(4, "0")}` });
    return;
  } catch (error) {
    // Fallback when migration table is not present yet.
    if (error?.code !== "42P01") throw error;
  }
  const result = await pool.query(
    `SELECT COALESCE(MAX((regexp_match(quote_number, '^QT([0-9]+)$'))[1]::INTEGER), 0) + 1 AS next_number
     FROM quotations`
  );
  const nextNumber = Number(result.rows[0]?.next_number ?? 1);
  sendSuccess(res, { quote_number: `QT${String(nextNumber).padStart(4, "0")}` });
})().catch(next); }

export function getNextInvoiceNumber(req, res, next) { void (async () => {
  try {
    const seq = await pool.query("SELECT last_number + 1 AS next_number FROM invoice_number_global_sequence WHERE id = 1");
    const nextNumber = Number(seq.rows[0]?.next_number ?? 1);
    sendSuccess(res, { invoice_number: `INV${String(nextNumber).padStart(4, "0")}` });
    return;
  } catch (error) {
    if (error?.code !== "42P01") throw error;
  }
  const result = await pool.query(
    `SELECT COALESCE(MAX((regexp_match(quote_number, '^INV([0-9]+)$'))[1]::INTEGER), 0) + 1 AS next_number
     FROM quotations
     WHERE document_type = 'invoice'`
  );
  const nextNumber = Number(result.rows[0]?.next_number ?? 1);
  sendSuccess(res, { invoice_number: `INV${String(nextNumber).padStart(4, "0")}` });
})().catch(next); }

export function create(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = parseCreatePayload(req.body);
    const rfq = await pool.query("SELECT id, status FROM rfqs WHERE id = $1 AND is_archived = FALSE", [req.params.id]);
    if (!rfq.rows[0]) throw new HttpError(404, "RFQ not found");
    if (["won", "lost", "cancelled"].includes(rfq.rows[0].status)) {
      throw new HttpError(409, "Cannot create quotation for a closed RFQ", "RFQ_CLOSED");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const contactId = payload.contact_id ?? await getDefaultContactForRfq(req.params.id, client);
      await validateQuotationContact(req.params.id, contactId, client);
      const commercialDefaults = await getCommercialDefaultsForRfq(req.params.id, req.auth.userId, client);
      const commercial = normalizeCommercialPayload(payload, commercialDefaults);
      const quoteRes = await client.query("SELECT get_next_quote_number() AS quote_number");
      const quoteNumber = quoteRes.rows[0].quote_number;
      const inserted = await client.query(
        `INSERT INTO quotations (
          rfq_id, created_by, quote_number, valid_until, reference_number, subject, project_name, salesperson_name,
          place_of_supply, gst_treatment, gstin_snapshot, payment_terms, delivery_terms, delivery_weeks,
          shipping_charges, adjustment_amount, tds_amount, tcs_amount, notes, customer_note, terms_and_conditions, discount_pct, tax_pct, contact_id
        )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,COALESCE($22,18),$23)
         RETURNING id`,
        [
          req.params.id,
          req.auth.userId,
          quoteNumber,
          payload.valid_until,
          commercial.reference_number,
          commercial.subject,
          commercial.project_name,
          commercial.salesperson_name,
          commercial.place_of_supply,
          commercial.gst_treatment,
          commercial.gstin_snapshot,
          payload.payment_terms ?? null,
          payload.delivery_terms ?? null,
          payload.delivery_weeks ?? null,
          commercial.shipping_charges,
          commercial.adjustment_amount,
          commercial.tds_amount,
          commercial.tcs_amount,
          payload.notes ?? null,
          payload.customer_note ?? null,
          commercial.terms_and_conditions,
          payload.discount_pct ?? 0,
          payload.tax_pct ?? 18,
          contactId
        ]
      );
      const quotationId = inserted.rows[0].id;

      if (payload.source_quotation_id) {
        await client.query(
          `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
           SELECT $1, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes
           FROM quotation_line_items WHERE quotation_id = $2`,
          [quotationId, payload.source_quotation_id]
        );
      }
      if (payload.line_items?.length) {
        for (let i = 0; i < payload.line_items.length; i += 1) {
          const row = payload.line_items[i];
          const discountPct = Number(row.discount_pct ?? 0);
          const lineTotal = Number(row.quantity) * Number(row.unit_price) * (1 - discountPct / 100);
          const lineTaxPct = resolveLineTax(row, payload.tax_pct ?? 18);
          await client.query(
            `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [quotationId, i + 1, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.discount_pct ?? null, row.tax_code ?? null, lineTaxPct, lineTotal.toFixed(2), row.hsn_code ?? null, row.notes ?? null]
          );
        }
      }

      await recalcTotals(client, quotationId);
      await client.query("COMMIT");
      const saved = await withWorkflowAutomation(await getQuotationById(quotationId));
      sendSuccess(res, withContactPerson({ ...saved, effective_status: computeEffectiveStatus(saved) }), 201);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function listByRfq(req, res, next) { void (async () => {
  const rows = await pool.query(
    `SELECT q.*, COALESCE(qc.name, cc.name) AS company_contact_name,
            COALESCE(qc.designation, cc.designation) AS company_contact_title,
            COALESCE(qc.phone, cc.phone) AS company_contact_phone
     FROM quotations q
     JOIN rfqs r ON r.id = q.rfq_id
     LEFT JOIN company_contacts qc ON qc.id = q.contact_id
     LEFT JOIN company_contacts cc ON cc.id = r.contact_id
     WHERE q.rfq_id = $1 AND q.is_archived = FALSE AND q.document_type = 'quotation'
     ORDER BY q.version DESC, q.created_at DESC`,
    [req.params.id]
  );
  const workflow = await getWorkflowAutomationSettings();
  sendSuccess(res, rows.rows.map((row) => withContactPerson({
    ...row,
    effective_status: computeEffectiveStatus(row),
    workflow_automation: buildQuotationApprovalState(row, workflow)
  })));
})().catch(next); }

export function listGlobal(req, res, next) { void (async () => {
  const query = parseGlobalListQuery(req.query);
  if (req.auth?.role === "accountant" && query.document_type !== "invoice") {
    throw new HttpError(403, "Accountants can only access invoices", "FORBIDDEN");
  }
  const filters = []; const params = [];
  if (query.status) { params.push(query.status); filters.push(`q.status = $${params.length}`); }
  if (query.document_type) { params.push(query.document_type); filters.push(`q.document_type = $${params.length}`); }
  if (query.rfq_id) { params.push(query.rfq_id); filters.push(`q.rfq_id = $${params.length}`); }
  if (query.created_by) { params.push(query.created_by); filters.push(`q.created_by = $${params.length}`); }
  if (query.valid_until_from) { params.push(query.valid_until_from); filters.push(`q.valid_until >= $${params.length}`); }
  if (query.valid_until_to) { params.push(query.valid_until_to); filters.push(`q.valid_until <= $${params.length}`); }
  filters.push("q.is_archived = FALSE");
  const where = `WHERE ${filters.join(" AND ")}`;
  const rows = await pool.query(
    `SELECT q.*, r.rfq_number, r.lead_id, l.title AS lead_title, c.company_name,
            COALESCE(qc.name, cc.name) AS company_contact_name,
            COALESCE(qc.designation, cc.designation) AS company_contact_title,
            COALESCE(qc.phone, cc.phone) AS company_contact_phone
     FROM quotations q
     JOIN rfqs r ON r.id = q.rfq_id
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN company_contacts qc ON qc.id = q.contact_id
     LEFT JOIN company_contacts cc ON cc.id = r.contact_id
     ${where}
     ORDER BY q.created_at DESC`, params
  );
  const workflow = await getWorkflowAutomationSettings();
  sendSuccess(res, rows.rows.map((row) => withContactPerson({
    ...row,
    effective_status: computeEffectiveStatus(row),
    workflow_automation: buildQuotationApprovalState(row, workflow)
  })));
})().catch(next); }

export function getById(req, res, next) { void (async () => {
  const quotation = await withWorkflowAutomation(await getQuotationById(req.params.id));
  if (!quotation) throw new HttpError(404, "Quotation not found");
  ensureInvoiceReaderAccess(req, quotation);
  const lineItems = await getLineItems(req.params.id);
  sendSuccess(res, withContactPerson({ ...quotation, effective_status: computeEffectiveStatus(quotation), line_items: lineItems }));
})().catch(next); }

export function remove(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const query = parseDeleteQuery(req.query);
  const confirmCascade = query.confirm_cascade === "true";
  const quotation = await getQuotationById(req.params.id);
  if (!quotation || quotation.is_archived) throw new HttpError(404, "Quotation not found");
  const linkedInvoices = await pool.query(
    `SELECT id, quote_number
     FROM quotations
     WHERE source_quotation_id = $1 AND document_type = 'invoice' AND is_archived = FALSE`,
    [quotation.id]
  );
  if (quotation.document_type !== "invoice" && linkedInvoices.rows.length > 0 && !confirmCascade) {
    throw new HttpError(
      409,
      "This quote was converted to invoice. Deleting this quote will also delete the corresponding invoice.",
      "QUOTE_HAS_LINKED_INVOICE"
    );
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (quotation.document_type === "invoice") {
      await client.query("DELETE FROM quotations WHERE id = $1", [quotation.id]);
      await client.query("DELETE FROM quotations WHERE source_quotation_id = $1 AND document_type = 'invoice'", [quotation.id]);
      await client.query("COMMIT");
      sendSuccess(res, { id: req.params.id, deleted: true, document_type: "invoice" });
      return;
    }
    if (linkedInvoices.rows.length > 0) {
      await client.query("DELETE FROM quotations WHERE source_quotation_id = $1 AND document_type = 'invoice'", [quotation.id]);
    }
    await client.query(
      `UPDATE quotations
       SET is_archived = TRUE,
           archived_at = NOW(),
           archived_by = $2
       WHERE id = $1`,
      [req.params.id, req.auth.userId]
    );
    await client.query("COMMIT");
    sendSuccess(res, { id: req.params.id, is_archived: true, deleted_linked_invoices: linkedInvoices.rows.length });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
})().catch(next); }

export function convertToInvoice(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const source = await getQuotationById(req.params.id);
  if (!source || source.is_archived) throw new HttpError(404, "Quotation not found");
  if (source.document_type === "invoice") throw new HttpError(409, "Document is already an invoice", "ALREADY_INVOICE");
  const existing = await pool.query(
    `SELECT id
     FROM quotations
     WHERE source_quotation_id = $1 AND document_type = 'invoice' AND is_archived = FALSE
     LIMIT 1`,
    [source.id]
  );
  if (existing.rows[0]) throw new HttpError(409, "Invoice already exists for this quotation", "INVOICE_ALREADY_EXISTS");
  const items = await getLineItems(source.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const numRes = await client.query("SELECT get_next_invoice_number() AS invoice_number");
    const invoiceNumber = numRes.rows[0].invoice_number;
    const created = await client.query(
      `INSERT INTO quotations (
        rfq_id, created_by, quote_number, version, revision_note, status, valid_until, payment_terms, delivery_terms,
        delivery_weeks, reference_number, subject, project_name, salesperson_name, place_of_supply, gst_treatment, gstin_snapshot,
        shipping_charges, adjustment_amount, tds_amount, tcs_amount, notes, customer_note, terms_and_conditions, subtotal, discount_pct, discount_amount,
        tax_pct, tax_amount, cgst_amount, sgst_amount, igst_amount, total_amount, attachments, sent_to_email, contact_id, due_date, payment_status, document_type, source_quotation_id
      ) VALUES ($1,$2,$3,1,$4,'sent',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,'invoice',$33)
      RETURNING id`,
      [
        source.rfq_id, req.auth.userId, invoiceNumber, `Converted from ${source.quote_number}`,
        source.valid_until, source.payment_terms, source.delivery_terms, source.delivery_weeks,
        source.reference_number, source.subject, source.project_name, source.salesperson_name, source.place_of_supply, source.gst_treatment, source.gstin_snapshot,
        source.shipping_charges ?? 0, source.adjustment_amount ?? 0, source.tds_amount ?? 0, source.tcs_amount ?? 0, source.notes, source.customer_note, source.terms_and_conditions,
        source.subtotal, source.discount_pct, source.discount_amount, source.tax_pct, source.tax_amount, source.cgst_amount ?? 0, source.sgst_amount ?? 0, source.igst_amount ?? 0, source.total_amount,
        source.attachments, source.sent_to_email ?? source.company_contact_email ?? source.contact_email ?? null, source.contact_id ?? null, source.valid_until ?? null, "unpaid", source.id
      ]
    );
    const invoiceId = created.rows[0].id;
    for (const row of items) {
      await client.query(
        `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [invoiceId, row.line_number, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.discount_pct ?? null, row.tax_code ?? null, row.tax_pct ?? source.tax_pct ?? 18, row.line_total, row.hsn_code ?? null, row.notes ?? null]
      );
    }
    await recalcTotals(client, invoiceId);
    const lead = await client.query("SELECT id, status FROM leads WHERE id = $1", [source.lead_id]);
    if (lead.rows[0] && lead.rows[0].status !== "won") {
      await client.query("UPDATE leads SET status = 'won', last_activity_at = NOW() WHERE id = $1", [source.lead_id]);
      await client.query(
        `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage, note)
         VALUES ($1, $2, $3, 'won', $4)`,
        [source.lead_id, req.auth.userId, lead.rows[0].status, `Invoice ${invoiceNumber} created from quotation ${source.quote_number}`]
      );
    } else {
      await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [source.lead_id]);
    }
    await client.query("COMMIT");
    const invoice = await getQuotationById(invoiceId);
    sendSuccess(res, withContactPerson({ ...invoice, effective_status: computeEffectiveStatus(invoice), line_items: await getLineItems(invoiceId) }), 201);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
})().catch(next); }

export function update(req, res, next) { void (async () => {
  await assertDraft(req.params.id);
  const payload = parseUpdatePayload(req.body);
  if (payload.quote_number !== undefined) {
    payload.quote_number = normalizeQuoteNumberInput(payload.quote_number);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const quote = await getQuotationById(req.params.id);
    await validateQuotationContact(quote.rfq_id, payload.contact_id, client);
    const keys = [
      "quote_number",
      "valid_until",
      "reference_number",
      "subject",
      "project_name",
      "salesperson_name",
      "place_of_supply",
      "gst_treatment",
      "gstin_snapshot",
      "payment_terms",
      "delivery_terms",
      "delivery_weeks",
      "shipping_charges",
      "adjustment_amount",
      "tds_amount",
      "tcs_amount",
      "notes",
      "customer_note",
      "terms_and_conditions",
      "discount_pct",
      "tax_pct",
      "contact_id"
    ].filter((k) => payload[k] !== undefined);
    if (keys.length) {
      const params = [req.params.id];
      const setSql = keys.map((k) => { params.push(payload[k]); return `${k} = $${params.length}`; });
      await client.query(`UPDATE quotations SET ${setSql.join(", ")} WHERE id = $1`, params);
    }
    if (payload.line_items) {
      await client.query("DELETE FROM quotation_line_items WHERE quotation_id = $1", [req.params.id]);
      for (let i = 0; i < payload.line_items.length; i += 1) {
        const row = payload.line_items[i];
        const discountPct = Number(row.discount_pct ?? 0);
        const lineTotal = Number(row.quantity) * Number(row.unit_price) * (1 - discountPct / 100);
        const lineTaxPct = resolveLineTax(row, payload.tax_pct ?? quote.tax_pct ?? 18);
        await client.query(
          `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [req.params.id, i + 1, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.discount_pct ?? null, row.tax_code ?? null, lineTaxPct, lineTotal.toFixed(2), row.hsn_code ?? null, row.notes ?? null]
        );
      }
    }
    await recalcTotals(client, req.params.id);
    await client.query("COMMIT");
    const updated = await getQuotationById(req.params.id);
    const lineItems = await getLineItems(req.params.id);
    sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated), line_items: lineItems }));
  } catch (error) {
    await client.query("ROLLBACK"); throw error;
  } finally { client.release(); }
})().catch(next); }

export function sendQuotation(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseSendPayload(req.body);
  const quotation = await getQuotationById(req.params.id);
  const workflow = await getWorkflowAutomationSettings();
  if (!quotation) throw new HttpError(404, "Quotation not found");
  if (quotation.document_type === "invoice") throw new HttpError(409, "Invoices cannot be marked as quotation sent", "INVALID_DOCUMENT_TYPE");
  if (quotation.status !== "draft") throw new HttpError(409, "Quotation already sent", "QUOTATION_ALREADY_SENT");
  if (!quotation.contact_id) throw new HttpError(400, "Attention contact is required before sending quotation", "QUOTATION_MISSING_CONTACT");
  if (!buildQuotationApprovalState(quotation, workflow).can_send) {
    throw new HttpError(409, "Manager approval is required before sending this quotation", "QUOTATION_APPROVAL_REQUIRED");
  }
  const recipient = payload.sent_to_email ?? quotation.company_contact_email ?? quotation.contact_email;
  if (!recipient) throw new HttpError(400, "Recipient email is required before marking quotation sent", "RECIPIENT_EMAIL_REQUIRED");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("UPDATE quotations SET status='sent', sent_at=NOW(), sent_to_email=$2 WHERE id=$1", [req.params.id, recipient]);
    await client.query("UPDATE rfqs SET status='quoted' WHERE id=$1", [quotation.rfq_id]);
    const lead = await client.query("SELECT id, status FROM leads WHERE id = $1", [quotation.lead_id]);
    if (lead.rows[0] && lead.rows[0].status !== "proposal_sent") {
      await client.query("UPDATE leads SET status='proposal_sent' WHERE id = $1", [quotation.lead_id]);
      await client.query("INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage) VALUES ($1,$2,$3,'proposal_sent')", [quotation.lead_id, req.auth.userId, lead.rows[0].status]);
    }
    await client.query("UPDATE leads SET last_activity_at=NOW() WHERE id = $1", [quotation.lead_id]);
    await ensureQuoteFollowup(client, quotation, req.auth.userId, workflow);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  const updated = await withWorkflowAutomation(await getQuotationById(req.params.id));
  sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated) }));
})().catch(next); }

export function updateStatus(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseStatusPayload(req.body);
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  if (quotation.status === "draft" && payload.status !== "sent") {
    throw new HttpError(409, "Draft quotation must be sent before changing customer outcome", "QUOTATION_DRAFT_NOT_SENT");
  }
  if (payload.status === "sent" && !quotation.contact_id) {
    throw new HttpError(400, "Attention contact is required before sending quotation", "QUOTATION_MISSING_CONTACT");
  }
  if (["accepted", "rejected", "superseded"].includes(quotation.status)) {
    throw new HttpError(409, "Quotation is already closed", "QUOTATION_CLOSED");
  }
  if (payload.status === "rejected" && !payload.rejection_reason) {
    throw new HttpError(400, "Rejection reason is required", "REJECTION_REASON_REQUIRED");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE quotations
       SET status = $2::quotation_status,
           accepted_at = CASE WHEN $2::text = 'accepted' THEN NOW() ELSE accepted_at END,
           acceptance_note = CASE WHEN $2::text = 'accepted' THEN $3 ELSE acceptance_note END,
           po_reference = CASE WHEN $2::text = 'accepted' THEN $4 ELSE po_reference END,
           rejection_reason = CASE WHEN $2::text = 'rejected' THEN $5 ELSE rejection_reason END,
           outcome_recorded_at = CASE WHEN $2::text IN ('accepted', 'rejected') THEN NOW() ELSE outcome_recorded_at END,
           outcome_recorded_by = CASE WHEN $2::text IN ('accepted', 'rejected') THEN $6 ELSE outcome_recorded_by END
       WHERE id = $1`,
      [
        req.params.id,
        payload.status,
        payload.acceptance_note ?? null,
        payload.po_reference ?? null,
        payload.rejection_reason ?? null,
        req.auth.userId
      ]
    );

    if (payload.status === "accepted") {
      const lead = await client.query("SELECT id, status FROM leads WHERE id = $1", [quotation.lead_id]);
      if (lead.rows[0]) {
        const note = `Deal value updated to INR ${Number(quotation.total_amount ?? 0).toLocaleString("en-IN")} from accepted quotation ${quotation.quote_number}`;
        await client.query(
          `UPDATE leads
           SET estimated_value = $2, estimated_value_source = 'accepted_quotation', estimated_value_source_ref = $3, last_activity_at = NOW()
           WHERE id = $1`,
          [quotation.lead_id, quotation.total_amount ?? null, quotation.quote_number]
        );
        await client.query(
          `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage, note)
           VALUES ($1, $2, $3, $3, $4)`,
          [quotation.lead_id, req.auth.userId, lead.rows[0].status, note]
        );
      }
    }

    if (["accepted", "rejected"].includes(payload.status)) {
      await client.query(
        `DELETE FROM dismissed_notifications
         WHERE notification_key = $1 OR notification_key = $2`,
        [`quotation_expiring:${req.params.id}`, `quotation_expiring_soon:${req.params.id}`]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const updated = await withWorkflowAutomation(await getQuotationById(req.params.id));
  sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated) }));
})().catch(next); }

export function updateApproval(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const designation = String(req.auth.designation ?? "").trim().toLowerCase();
  const canApprove = ["admin", "manager"].includes(req.auth.role) || ["md", "managing director"].includes(designation);
  if (!canApprove) {
    throw new HttpError(403, "Manager access is required", "FORBIDDEN");
  }
  const payload = parseApprovalPayload(req.body);
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  const workflow = await getWorkflowAutomationSettings();
  if (!buildQuotationApprovalState(quotation, workflow).approval_required) {
    throw new HttpError(409, "This quotation does not require manager approval", "QUOTATION_APPROVAL_NOT_REQUIRED");
  }

  await pool.query(
    `UPDATE quotations
     SET approved_by = CASE WHEN $2 THEN $3 ELSE NULL END,
         approved_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
         approval_comment = CASE WHEN $2 THEN $4 ELSE NULL END
     WHERE id = $1`,
    [req.params.id, payload.approved, req.auth.userId, payload.approval_comment ?? null]
  );

  const updated = await withWorkflowAutomation(await getQuotationById(req.params.id));
  sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated) }));
})().catch(next); }

export function updateNegotiation(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseNegotiationPayload(req.body);
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE quotations
       SET customer_objections = COALESCE($2, customer_objections),
           internal_negotiation_note = COALESCE($3, internal_negotiation_note),
           customer_objection_recorded_at = CASE WHEN $2 IS NOT NULL THEN NOW() ELSE customer_objection_recorded_at END,
           customer_objection_recorded_by = CASE WHEN $2 IS NOT NULL THEN $4 ELSE customer_objection_recorded_by END,
           internal_negotiation_noted_at = CASE WHEN $3 IS NOT NULL THEN NOW() ELSE internal_negotiation_noted_at END,
           internal_negotiation_noted_by = CASE WHEN $3 IS NOT NULL THEN $4 ELSE internal_negotiation_noted_by END,
           status = CASE WHEN status = 'sent' AND ($2 IS NOT NULL OR $3 IS NOT NULL) THEN 'under_negotiation' ELSE status END
       WHERE id = $1`,
      [req.params.id, payload.customer_objections ?? null, payload.internal_negotiation_note ?? null, req.auth.userId]
    );
    const lead = await client.query("SELECT id, status FROM leads WHERE id = $1", [quotation.lead_id]);
    if (lead.rows[0] && ["qualified", "proposal_sent"].includes(String(lead.rows[0].status))) {
      await client.query("UPDATE leads SET status = 'negotiation', last_activity_at = NOW() WHERE id = $1", [quotation.lead_id]);
      await client.query(
        `INSERT INTO lead_stage_history (lead_id, changed_by, from_stage, to_stage, note)
         VALUES ($1, $2, $3, 'negotiation', $4)`,
        [quotation.lead_id, req.auth.userId, lead.rows[0].status, "Negotiation activity started from quotation discussion"]
      );
    } else {
      await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [quotation.lead_id]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const updated = await withWorkflowAutomation(await getQuotationById(req.params.id));
  sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated) }));
})().catch(next); }

export function updateInvoiceFinance(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseInvoiceFinancePayload(req.body);
  const invoice = await getQuotationById(req.params.id);
  if (!invoice) throw new HttpError(404, "Invoice not found");
  if (invoice.document_type !== "invoice") throw new HttpError(409, "Only invoices support finance updates", "INVALID_DOCUMENT_TYPE");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const keys = ["due_date", "payment_status", "amount_received", "payment_reference", "payment_received_at"].filter((key) => payload[key] !== undefined);
    if (payload.amount_received !== undefined && payload.payment_received_at === undefined) {
      payload.payment_received_at = Number(payload.amount_received) > 0 ? new Date().toISOString() : null;
      keys.push("payment_received_at");
    }
    if (keys.length) {
      const params = [req.params.id];
      const uniqueKeys = [...new Set(keys)];
      const setSql = uniqueKeys.map((key) => {
        params.push(payload[key]);
        return `${key} = $${params.length}`;
      });
      await client.query(`UPDATE quotations SET ${setSql.join(", ")} WHERE id = $1`, params);
    }
    await recalcTotals(client, req.params.id);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const updated = await withWorkflowAutomation(await getQuotationById(req.params.id));
  sendSuccess(res, withContactPerson({ ...updated, effective_status: computeEffectiveStatus(updated), line_items: await getLineItems(req.params.id) }));
})().catch(next); }

export function getRevisionComparison(req, res, next) { void (async () => {
  const current = await getQuotationById(req.params.id);
  if (!current) throw new HttpError(404, "Quotation not found");
  const compareToId = req.query?.compare_to ? String(req.query.compare_to) : null;
  let previousId = compareToId;
  if (!previousId) {
    const previous = await pool.query(
      `SELECT id
       FROM quotations
       WHERE rfq_id = $1
         AND quote_number = $2
         AND version < $3
         AND is_archived = FALSE
       ORDER BY version DESC
       LIMIT 1`,
      [current.rfq_id, current.quote_number, current.version]
    );
    previousId = previous.rows[0]?.id ?? null;
  }
  if (!previousId) throw new HttpError(404, "No previous revision available for comparison", "NO_PREVIOUS_REVISION");
  const comparison = await getQuotationComparison(req.params.id, previousId);
  if (!comparison) throw new HttpError(404, "Comparison quotation not found");
  sendSuccess(res, comparison);
})().catch(next); }

export function getNextBestAction(req, res, next) { void (async () => {
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  const [outgoing, incoming] = await Promise.all([
    pool.query(
      `SELECT to_email, subject, sent_at
       FROM quotation_email_sends
       WHERE quotation_id = $1
       ORDER BY sent_at DESC
       LIMIT 5`,
      [req.params.id]
    ),
    pool.query(
      `SELECT sender_email, subject, received_at, snippet
       FROM rfq_email_detections
       WHERE created_rfq_id = $1
       ORDER BY received_at DESC NULLS LAST, created_at DESC
       LIMIT 5`,
      [quotation.rfq_id]
    )
  ]);
  const output = await generateQuotationNextBestAction({
    companyName: quotation.company_name,
    quotationNumber: quotation.quote_number,
    quotationStatus: quotation.status,
    validUntil: quotation.valid_until,
    sentAt: quotation.sent_at,
    totalAmount: quotation.total_amount,
    revisionNote: quotation.revision_note,
    approvalComment: quotation.approval_comment,
    customerObjections: quotation.customer_objections,
    internalNegotiationNote: quotation.internal_negotiation_note,
    outgoingEmails: outgoing.rows,
    incomingEmails: incoming.rows
  });
  if (output.error?.code === "AI_UNAVAILABLE") {
    sendSuccess(res, { ...output.result, warning: output.error.message || "AI unavailable", used_fallback: true });
    return;
  }
  if (output.error) throw new HttpError(503, output.error.message || "AI service unavailable");
  sendSuccess(res, output.result);
})().catch(next); }

export function createRevision(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseRevisionPayload(req.body);
  const source = await getQuotationById(req.params.id);
  if (!source) throw new HttpError(404, "Quotation not found");
  if (source.document_type === "invoice") throw new HttpError(409, "Invoice cannot create quotation revision", "INVALID_DOCUMENT_TYPE");
  if (source.status === "draft") throw new HttpError(409, "Draft cannot be revised", "QUOTATION_ALREADY_SENT");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const created = await client.query(
      `INSERT INTO quotations (
        rfq_id, created_by, quote_number, version, revision_note, status, valid_until, payment_terms, delivery_terms,
        delivery_weeks, reference_number, subject, project_name, salesperson_name, place_of_supply, gst_treatment, gstin_snapshot,
        shipping_charges, adjustment_amount, tds_amount, tcs_amount, notes, customer_note, terms_and_conditions, subtotal, discount_pct, discount_amount,
        tax_pct, tax_amount, cgst_amount, sgst_amount, igst_amount, total_amount, attachments, contact_id
      ) VALUES ($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31) RETURNING id`,
      [
        source.rfq_id,
        req.auth.userId,
        source.quote_number,
        Number(source.version) + 1,
        payload.revision_note ?? null,
        source.valid_until,
        source.payment_terms,
        source.delivery_terms,
        source.delivery_weeks,
        source.reference_number,
        source.subject,
        source.project_name,
        source.salesperson_name,
        source.place_of_supply,
        source.gst_treatment,
        source.gstin_snapshot,
        source.shipping_charges ?? 0,
        source.adjustment_amount ?? 0,
        source.tds_amount ?? 0,
        source.tcs_amount ?? 0,
        source.notes,
        source.customer_note ?? null,
        source.terms_and_conditions,
        source.subtotal,
        source.discount_pct,
        source.discount_amount,
        source.tax_pct,
        source.tax_amount,
        source.cgst_amount ?? 0,
        source.sgst_amount ?? 0,
        source.igst_amount ?? 0,
        source.total_amount,
        source.attachments ?? null,
        source.contact_id ?? null
      ]
    );
    const revisionId = created.rows[0].id;
    await client.query(
      `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
       SELECT $1, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes
       FROM quotation_line_items WHERE quotation_id = $2`,
      [revisionId, req.params.id]
    );
    await client.query("UPDATE quotations SET status='superseded' WHERE id=$1", [req.params.id]);
    await client.query("COMMIT");
    const revision = await getQuotationById(revisionId);
    const lineItems = await getLineItems(revisionId);
    sendSuccess(res, withContactPerson({ ...revision, effective_status: computeEffectiveStatus(revision), line_items: lineItems }), 201);
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
})().catch(next); }

export function duplicate(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = parseDuplicatePayload(req.body);
  const source = await getQuotationById(req.params.id);
  if (!source) throw new HttpError(404, "Quotation not found");
  if (source.document_type === "invoice") throw new HttpError(409, "Invoice cannot be duplicated as quotation", "INVALID_DOCUMENT_TYPE");
  const targetRfqId = payload.target_rfq_id ?? source.rfq_id;
  const rfq = await pool.query("SELECT id, status FROM rfqs WHERE id = $1 AND is_archived = FALSE", [targetRfqId]);
  if (!rfq.rows[0]) throw new HttpError(404, "Target RFQ not found");
  if (["won", "lost", "cancelled"].includes(rfq.rows[0].status)) {
    throw new HttpError(409, "Cannot duplicate quotation to a closed RFQ", "RFQ_CLOSED");
  }
  const contactId = targetRfqId === source.rfq_id ? source.contact_id : await getDefaultContactForRfq(targetRfqId);
  await validateQuotationContact(targetRfqId, contactId);
  const sourceItems = await getLineItems(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const quoteRes = await client.query("SELECT get_next_quote_number() AS quote_number");
    const quoteNumber = quoteRes.rows[0].quote_number;
    const validUntil = source.valid_until ?? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const inserted = await client.query(
      `INSERT INTO quotations (
        rfq_id, created_by, quote_number, version, status, valid_until, payment_terms, delivery_terms,
        delivery_weeks, reference_number, subject, project_name, salesperson_name, place_of_supply, gst_treatment, gstin_snapshot,
        shipping_charges, adjustment_amount, tds_amount, tcs_amount, notes, customer_note, terms_and_conditions, discount_pct, tax_pct, contact_id
      ) VALUES ($1,$2,$3,1,'draft',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
      RETURNING id`,
      [
        targetRfqId,
        req.auth.userId,
        quoteNumber,
        validUntil,
        source.payment_terms ?? null,
        source.delivery_terms ?? null,
        source.delivery_weeks ?? null,
        source.reference_number ?? null,
        source.subject ?? null,
        source.project_name ?? null,
        source.salesperson_name ?? null,
        source.place_of_supply ?? null,
        source.gst_treatment ?? null,
        source.gstin_snapshot ?? null,
        source.shipping_charges ?? 0,
        source.adjustment_amount ?? 0,
        source.tds_amount ?? 0,
        source.tcs_amount ?? 0,
        source.notes ?? null,
        source.customer_note ?? null,
        source.terms_and_conditions ?? buildDefaultTermsAndConditions(),
        source.discount_pct ?? 0,
        source.tax_pct ?? 18,
        contactId ?? null
      ]
    );
    const quotationId = inserted.rows[0].id;
    for (let i = 0; i < sourceItems.length; i += 1) {
      const row = sourceItems[i];
      await client.query(
        `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [quotationId, i + 1, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.discount_pct ?? null, row.tax_code ?? null, resolveLineTax(row, source.tax_pct ?? 18), row.line_total, row.hsn_code ?? null, row.notes ?? null]
      );
    }
    await recalcTotals(client, quotationId);
    await client.query("COMMIT");
    const saved = await getQuotationById(quotationId);
    const lineItems = await getLineItems(quotationId);
    sendSuccess(res, withContactPerson({ ...saved, effective_status: computeEffectiveStatus(saved), line_items: lineItems }), 201);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
})().catch(next); }

export function getPdf(req, res, next) { void (async () => {
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  ensureInvoiceReaderAccess(req, quotation);
  const lineItems = await getLineItems(req.params.id);
  const pdf = await buildQuotationPdfBuffer(quotation, lineItems);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=${quotation.quote_number}-Rev${quotation.version}.pdf`);
  res.end(pdf);
})().catch(next); }

async function buildQuotationPdfBuffer(quotation, lineItems) {
  const companyName = escapeHtml(process.env.QUOTE_COMPANY_NAME ?? "IndusFlow AI Sales OS");
  const rows = lineItems.map((it) => `
    <tr>
      <td style="border:1px solid #444;padding:6px 4px;text-align:center;">${escapeHtml(it.line_number)}</td>
      <td style="border:1px solid #444;padding:6px 4px;">${escapeHtml(it.description)}</td>
      <td style="border:1px solid #444;padding:6px 4px;">${escapeHtml(it.part_number)}</td>
      <td style="border:1px solid #444;padding:6px 4px;text-align:center;">${escapeHtml(it.quantity)}</td>
      <td style="border:1px solid #444;padding:6px 4px;text-align:center;">${escapeHtml(it.unit)}</td>
      <td style="border:1px solid #444;padding:6px 4px;text-align:right;">${formatINR(it.unit_price)}</td>
      <td style="border:1px solid #444;padding:6px 4px;text-align:center;">${escapeHtml(it.hsn_code)}</td>
      <td style="border:1px solid #444;padding:6px 4px;text-align:right;">${formatINR(it.line_total)}</td>
    </tr>`).join("");
  const billTo = quotation.billing_address ?? "-";
  const shipTo = quotation.delivery_address ?? quotation.billing_address ?? "-";
  const attention = `${quotation.company_contact_name ?? quotation.contact_name ?? "-"}`;
  const subjectBlock = quotation.subject ? `<div style="margin:0 0 10px 0;padding:10px 12px;border:1px solid #ddd;background:#fafafa;"><p style="margin:0;font-size:11px;font-weight:700;">Subject</p><p style="margin:6px 0 0 0;font-size:11px;line-height:1.45;">${htmlLines(quotation.subject)}</p></div>` : "";
  const commercialNotes = quotation.notes ? `<div style="margin-top:12px;"><p style="margin:0 0 4px 0;font-size:11px;font-weight:700;">Commercial Notes</p><p style="margin:0;padding:8px 10px;background:#f7f7f7;border:1px solid #ddd;font-size:11px;line-height:1.4;">${htmlLines(quotation.notes)}</p></div>` : "";
  const termsBlock = quotation.terms_and_conditions ? `<div style="margin-top:12px;"><p style="margin:0 0 4px 0;font-size:11px;font-weight:700;">Terms &amp; Conditions</p><p style="margin:0;padding:8px 10px;background:#f7f7f7;border:1px solid #ddd;font-size:11px;line-height:1.4;">${htmlLines(quotation.terms_and_conditions)}</p></div>` : "";
  const displayQuoteId = formatQuoteDisplayNumber(quotation.quote_number, quotation.document_type);
  const headingLabel = quotation.document_type === "invoice" ? "TAX INVOICE" : "QUOTATION";
  const totalRows = [
    ["Subtotal", quotation.subtotal, true],
    ["Discount", quotation.discount_amount, shouldShowAmount(quotation.discount_amount)],
    ["Tax Amount", quotation.tax_amount, true],
    ["CGST", quotation.cgst_amount, shouldShowAmount(quotation.cgst_amount)],
    ["SGST", quotation.sgst_amount, shouldShowAmount(quotation.sgst_amount)],
    ["IGST", quotation.igst_amount, shouldShowAmount(quotation.igst_amount)],
    ["Shipping / Freight", quotation.shipping_charges, shouldShowAmount(quotation.shipping_charges)],
    ["Adjustment", quotation.adjustment_amount, shouldShowAmount(quotation.adjustment_amount)],
    ["TDS", quotation.tds_amount, shouldShowAmount(quotation.tds_amount)],
    ["TCS", quotation.tcs_amount, shouldShowAmount(quotation.tcs_amount)]
  ].filter(([, , show]) => show)
    .map(([label, value]) => `
      <tr>
        <td style="padding:7px 0;color:#5b6574;">${escapeHtml(label)}</td>
        <td style="padding:7px 0;text-align:right;font-weight:600;">${formatINR(value)}</td>
      </tr>`).join("");
  const html = `
  <html>
    <body style="font-family:Arial,sans-serif;padding:24px;color:#111;">
      <h1 style="text-align:center;font-size:34px;letter-spacing:1px;margin:0 0 18px 0;font-weight:800;">${headingLabel}</h1>
      <div style="margin-bottom:10px;">
        <p style="margin:0;font-size:12px;font-weight:700;">${companyName}</p>
      </div>

      <table style="width:100%;border-collapse:collapse;margin:10px 0 14px 0;">
        <tr>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Quote ID</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(displayQuoteId)}</td>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Created On</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(toDisplayDate(quotation.created_at))}</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Reference #</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(quotation.reference_number || "-")}</td>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Salesperson</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(quotation.salesperson_name || quotation.lead_owner_name || quotation.created_by_name || "-")}</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Valid Until</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(toDisplayDate(quotation.valid_until))}</td>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Project Name</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(quotation.project_name || "-")}</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>Kind Attention</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(attention)}</td>
          <td style="padding:6px 8px;border:1px solid #ddd;"><strong>${quotation.document_type === "invoice" ? "Due Date" : "Place of Supply"}</strong></td>
          <td style="padding:6px 8px;border:1px solid #ddd;">${escapeHtml(quotation.document_type === "invoice" ? toDisplayDate(quotation.due_date) : (quotation.place_of_supply || quotation.company_state || "-"))}</td>
        </tr>
      </table>

      ${subjectBlock}

      <div style="display:flex;gap:16px;margin:10px 0 16px 0;">
        <div style="flex:1;border:1px solid #ddd;padding:10px;">
          <strong>Billing Address</strong>
          <p style="margin:8px 0 0 0;">${escapeHtml(quotation.company_name ?? "-")}<br/>${htmlLines(billTo)}</p>
          <p style="margin:8px 0 0 0;font-size:11px;"><strong>GST Treatment:</strong> ${escapeHtml(quotation.gst_treatment || "Registered Business - Regular")}</p>
          <p style="margin:6px 0 0 0;font-size:11px;"><strong>GSTIN:</strong> ${escapeHtml(quotation.gstin_snapshot || quotation.company_gst_number || "-")}</p>
          <p style="margin:8px 0 0 0;font-size:11px;"><strong>Kind Attention:</strong> ${escapeHtml(attention)}</p>
        </div>
        <div style="flex:1;border:1px solid #ddd;padding:10px;">
          <strong>Shipping Address</strong>
          <p style="margin:8px 0 0 0;">${escapeHtml(quotation.company_name ?? "-")}<br/>${htmlLines(shipTo)}</p>
          <p style="margin:8px 0 0 0;font-size:11px;"><strong>Kind Attention:</strong> ${escapeHtml(attention)}</p>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:10px;">
        <thead>
          <tr>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">#</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Description</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Part</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Qty</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Unit</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Unit Price</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">HSN</th>
            <th style="border:1px solid #444;padding:6px 4px;text-align:center;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>

      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <div style="width:100%;max-width:330px;border:1px solid #d7dce3;border-radius:14px;padding:14px 16px;background:#fbfcfe;">
          <p style="margin:0 0 10px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#637083;">Commercial Totals</p>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <tbody>
              ${totalRows}
            </tbody>
          </table>
          <div style="margin-top:12px;padding-top:12px;border-top:1px solid #d7dce3;display:flex;justify-content:space-between;gap:12px;font-size:13px;font-weight:800;">
            <span>Grand Total</span>
            <span>${formatINR(quotation.total_amount)}</span>
          </div>
        </div>
      </div>

      ${commercialNotes}
      ${termsBlock}

      <div style="margin-top:10px;font-size:10px;color:#555;">
        <p style="margin:0;">Generated quotation for ${escapeHtml(quotation.company_name ?? "-")}.</p>
      </div>
    </body>
  </html>`;
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "20mm", right: "12mm", bottom: "20mm", left: "12mm" },
      displayHeaderFooter: true,
      footerTemplate: '<div style="font-size:9px;width:100%;text-align:center;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      headerTemplate: '<div></div>'
    });
    return pdf;
  } finally { await browser.close(); }
}

export function generateEmailDraft(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  const payload = parseEmailDraftPayload(req.body);
  const result = await generateQuotationEmailDraft({
    companyName: quotation.company_name,
    quotationNumber: quotation.quote_number,
    subject: quotation.rfq_title || quotation.lead_title || quotation.quote_number,
    userInstruction: payload.instruction
  });
  if (result.error) throw new HttpError(503, result.error.message || "AI service unavailable");
  const toEmail = quotation.source_sender_email || quotation.company_contact_email || quotation.contact_email || "";
  sendSuccess(res, {
    mode: quotation.source_provider_message_id ? "reply_thread" : "new_email",
    to_email: toEmail,
    subject: `Re: ${quotation.rfq_title || quotation.lead_title || quotation.quote_number}`,
    body: result.result.body || "We are sharing our quotation for your mentioned requirement. Please find the details attached and let us know if any clarification is needed."
  });
})().catch(next); }

export function sendQuotationEmail(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const quotation = await getQuotationById(req.params.id);
  if (!quotation) throw new HttpError(404, "Quotation not found");
  const payload = parseEmailSendPayload(req.body);
  const lineItems = await getLineItems(req.params.id);
  const pdf = await buildQuotationPdfBuffer(quotation, lineItems);
  const attachmentName = `${quotation.quote_number || "document"}-Rev${quotation.version || 1}.pdf`;
  const attachments = [{ filename: attachmentName, mimeType: "application/pdf", bytes: pdf }];
  let sent = null;
  const ccEmail = parseEmailList(payload.cc_email);
  const bccEmail = parseEmailList(payload.bcc_email);
  if (payload.mode === "reply_thread" && quotation.source_provider_message_id && quotation.source_detection_id) {
    sent = await sendReplyMessage(req.auth.userId, {
      detection: { sender_email: quotation.source_sender_email },
      replyToMessageId: quotation.source_provider_message_id,
      toEmail: payload.to_email,
      ccEmail,
      bccEmail,
      subject: payload.subject,
      body: payload.body,
      attachments
    });
  } else {
    sent = await sendNewMessage(req.auth.userId, {
      toEmail: payload.to_email,
      ccEmail,
      bccEmail,
      subject: payload.subject,
      body: payload.body,
      attachments
    });
  }
  const saved = await pool.query(
    `INSERT INTO quotation_email_sends (
      quotation_id, user_id, detection_id, mode, to_email, cc_email, bcc_email, subject, body, sent_provider_message_id
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    RETURNING *`,
    [
      quotation.id, req.auth.userId, quotation.source_detection_id ?? null, payload.mode,
      payload.to_email, ccEmail || null, bccEmail || null, payload.subject, payload.body, sent?.sent_provider_message_id ?? null
    ]
  );
  sendSuccess(res, saved.rows[0], 201);
})().catch(next); }

export function addLineItem(req, res, next) { void (async () => {
  await assertDraft(req.params.id);
  const payload = parseLineItemPayload(req.body);
  const lineRes = await pool.query("SELECT COALESCE(MAX(line_number),0)+1 AS next_line FROM quotation_line_items WHERE quotation_id = $1", [req.params.id]);
  const lineNumber = Number(lineRes.rows[0].next_line);
  const discountPct = Number(payload.discount_pct ?? 0);
  const lineTotal = Number(payload.quantity) * Number(payload.unit_price) * (1 - discountPct / 100);
  await pool.query(
    `INSERT INTO quotation_line_items (quotation_id, line_number, description, part_number, quantity, unit, unit_price, discount_pct, tax_code, tax_pct, line_total, hsn_code, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [req.params.id, lineNumber, payload.description, payload.part_number ?? null, payload.quantity, payload.unit ?? null, payload.unit_price, payload.discount_pct ?? null, payload.tax_code ?? null, resolveLineTax(payload), lineTotal.toFixed(2), payload.hsn_code ?? null, payload.notes ?? null]
  );
  await recalcTotals(pool, req.params.id);
  const quotation = await getQuotationById(req.params.id);
  sendSuccess(res, { ...quotation, line_items: await getLineItems(req.params.id), effective_status: computeEffectiveStatus(quotation) });
})().catch(next); }

export function updateLineItem(req, res, next) { void (async () => {
  await assertDraft(req.params.id);
  const payload = parseLineItemPayload(req.body);
  const discountPct = Number(payload.discount_pct ?? 0);
  const lineTotal = Number(payload.quantity) * Number(payload.unit_price) * (1 - discountPct / 100);
  await pool.query(
    `UPDATE quotation_line_items SET description=$3, part_number=$4, quantity=$5, unit=$6, unit_price=$7, discount_pct=$8, tax_code=$9, tax_pct=$10, line_total=$11, hsn_code=$12, notes=$13
     WHERE quotation_id=$1 AND id=$2`,
    [req.params.id, req.params.lineId, payload.description, payload.part_number ?? null, payload.quantity, payload.unit ?? null, payload.unit_price, payload.discount_pct ?? null, payload.tax_code ?? null, resolveLineTax(payload), lineTotal.toFixed(2), payload.hsn_code ?? null, payload.notes ?? null]
  );
  await recalcTotals(pool, req.params.id);
  const quotation = await getQuotationById(req.params.id);
  sendSuccess(res, { ...quotation, line_items: await getLineItems(req.params.id), effective_status: computeEffectiveStatus(quotation) });
})().catch(next); }

export function removeLineItem(req, res, next) { void (async () => {
  await assertDraft(req.params.id);
  await pool.query("DELETE FROM quotation_line_items WHERE quotation_id=$1 AND id=$2", [req.params.id, req.params.lineId]);
  await recalcTotals(pool, req.params.id);
  const quotation = await getQuotationById(req.params.id);
  sendSuccess(res, { ...quotation, line_items: await getLineItems(req.params.id), effective_status: computeEffectiveStatus(quotation) });
})().catch(next); }
