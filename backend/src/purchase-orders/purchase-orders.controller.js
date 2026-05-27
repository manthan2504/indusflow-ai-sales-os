import puppeteer from "puppeteer";
import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { createSchema, listQuerySchema, statusSchema, updateSchema } from "./purchase-orders.validation.js";

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value ?? 0));
}

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#039;");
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

async function getByIdRaw(id, client = pool) {
  const po = await client.query(
    `SELECT po.*, v.vendor_name, v.display_name AS vendor_display_name,
            vc.display_name AS contact_display_name, vc.first_name, vc.last_name, vc.email AS contact_email, vc.mobile AS contact_mobile
     FROM purchase_orders po
     JOIN vendors v ON v.id = po.vendor_id
     LEFT JOIN vendor_contacts vc ON vc.id = po.contact_id
     WHERE po.id = $1`,
    [id]
  );
  if (!po.rows[0]) return null;
  const items = await client.query("SELECT * FROM purchase_order_line_items WHERE purchase_order_id = $1 ORDER BY line_number ASC", [id]);
  return { ...po.rows[0], line_items: items.rows };
}

async function recalcTotals(client, id) {
  const itemsRes = await client.query("SELECT quantity, unit_price, tax_pct, line_total FROM purchase_order_line_items WHERE purchase_order_id = $1", [id]);
  const items = itemsRes.rows;
  const subtotal = items.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const header = await client.query("SELECT discount_pct FROM purchase_orders WHERE id = $1", [id]);
  const discountPct = Number(header.rows[0]?.discount_pct ?? 0);
  const discountAmount = subtotal * (discountPct / 100);
  const taxAmount = items.reduce((s, i) => s + Number(i.line_total ?? 0) * (Number(i.tax_pct ?? 18) / 100), 0);
  const total = subtotal - discountAmount + taxAmount;
  await client.query(
    "UPDATE purchase_orders SET subtotal = $2, discount_amount = $3, tax_amount = $4, total_amount = $5, updated_at = NOW() WHERE id = $1",
    [id, subtotal.toFixed(2), discountAmount.toFixed(2), taxAmount.toFixed(2), total.toFixed(2)]
  );
}

export function getNextPONumber(req, res, next) { void (async () => {
  try {
    const seq = await pool.query("SELECT last_number + 1 AS next_number FROM po_number_global_sequence WHERE id = 1");
    const nextNumber = Number(seq.rows[0]?.next_number ?? 1);
    sendSuccess(res, { po_number: `PO${String(nextNumber).padStart(4, "0")}` });
  } catch {
    sendSuccess(res, { po_number: "PO0001" });
  }
})().catch(next); }

export function listPurchaseOrders(req, res, next) { void (async () => {
  const query = listQuerySchema.parse(req.query ?? {});
  const filters = ["po.is_archived = FALSE"]; const params = [];
  if (query.status) { params.push(query.status); filters.push(`po.status = $${params.length}`); }
  if (query.vendor_id) { params.push(query.vendor_id); filters.push(`po.vendor_id = $${params.length}`); }
  if (query.created_by) { params.push(query.created_by); filters.push(`po.created_by = $${params.length}`); }
  if (query.expected_delivery_from) { params.push(query.expected_delivery_from); filters.push(`po.expected_delivery_date >= $${params.length}`); }
  if (query.expected_delivery_to) { params.push(query.expected_delivery_to); filters.push(`po.expected_delivery_date <= $${params.length}`); }
  const rows = await pool.query(
    `SELECT po.*, v.vendor_name, v.display_name AS vendor_display_name,
            vc.display_name AS contact_display_name
     FROM purchase_orders po
     JOIN vendors v ON v.id = po.vendor_id
     LEFT JOIN vendor_contacts vc ON vc.id = po.contact_id
     WHERE ${filters.join(" AND ")}
     ORDER BY po.created_at DESC`,
    params
  );
  sendSuccess(res, rows.rows);
})().catch(next); }

export function createPurchaseOrder(req, res, next) { void (async () => {
  if (!req.auth) throw new HttpError(401, "Unauthorized");
  const payload = createSchema.parse(req.body ?? {});
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const poNoRes = await client.query("SELECT get_next_po_number() AS po_number");
    const poNumber = poNoRes.rows[0]?.po_number;
    const vendorRes = await client.query("SELECT billing_address, shipping_address FROM vendors WHERE id = $1 AND is_archived = FALSE", [payload.vendor_id]);
    if (!vendorRes.rows[0]) throw new HttpError(404, "Vendor not found");
    const inserted = await client.query(
      `INSERT INTO purchase_orders (vendor_id, contact_id, created_by, po_number, order_date, expected_delivery_date, payment_terms, notes, billing_address, shipping_address, discount_pct)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [
        payload.vendor_id,
        payload.contact_id ?? null,
        req.auth.userId,
        poNumber,
        payload.order_date ?? new Date().toISOString().slice(0, 10),
        payload.expected_delivery_date ?? null,
        payload.payment_terms ?? null,
        payload.notes ?? null,
        payload.billing_address ?? vendorRes.rows[0].billing_address ?? null,
        payload.shipping_address ?? vendorRes.rows[0].shipping_address ?? null,
        payload.discount_pct ?? 0
      ]
    );
    const poId = inserted.rows[0].id;
    for (let i = 0; i < payload.line_items.length; i += 1) {
      const row = payload.line_items[i];
      const lineTotal = Number(row.quantity) * Number(row.unit_price);
      const lineTaxPct = Number.isFinite(Number(row.tax_pct)) ? Number(row.tax_pct) : taxPctFromCode(row.tax_code);
      await client.query(
        `INSERT INTO purchase_order_line_items (purchase_order_id, line_number, description, part_number, quantity, unit, unit_price, tax_code, tax_pct, hsn_code, notes, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [poId, i + 1, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.tax_code ?? null, lineTaxPct, row.hsn_code ?? null, row.notes ?? null, lineTotal.toFixed(2)]
      );
    }
    await recalcTotals(client, poId);
    await client.query("COMMIT");
    sendSuccess(res, await getByIdRaw(poId), 201);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
})().catch(next); }

export function getPurchaseOrder(req, res, next) { void (async () => {
  const po = await getByIdRaw(req.params.id);
  if (!po) throw new HttpError(404, "Purchase order not found");
  sendSuccess(res, po);
})().catch(next); }

export function updatePurchaseOrder(req, res, next) { void (async () => {
  const payload = updateSchema.parse(req.body ?? {});
  const current = await getByIdRaw(req.params.id);
  if (!current) throw new HttpError(404, "Purchase order not found");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const keys = Object.keys(payload).filter((k) => k !== "line_items");
    if (keys.length) {
      const setSql = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
      const params = [req.params.id, ...keys.map((k) => payload[k])];
      await client.query(`UPDATE purchase_orders SET ${setSql}, updated_at = NOW() WHERE id = $1`, params);
    }
    if (payload.line_items?.length) {
      await client.query("DELETE FROM purchase_order_line_items WHERE purchase_order_id = $1", [req.params.id]);
      for (let i = 0; i < payload.line_items.length; i += 1) {
        const row = payload.line_items[i];
        const lineTotal = Number(row.quantity) * Number(row.unit_price);
        const lineTaxPct = Number.isFinite(Number(row.tax_pct)) ? Number(row.tax_pct) : taxPctFromCode(row.tax_code);
        await client.query(
          `INSERT INTO purchase_order_line_items (purchase_order_id, line_number, description, part_number, quantity, unit, unit_price, tax_code, tax_pct, hsn_code, notes, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [req.params.id, i + 1, row.description, row.part_number ?? null, row.quantity, row.unit ?? null, row.unit_price, row.tax_code ?? null, lineTaxPct, row.hsn_code ?? null, row.notes ?? null, lineTotal.toFixed(2)]
        );
      }
    }
    await recalcTotals(client, req.params.id);
    await client.query("COMMIT");
    sendSuccess(res, await getByIdRaw(req.params.id));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
})().catch(next); }

export function updatePurchaseOrderStatus(req, res, next) { void (async () => {
  const payload = statusSchema.parse(req.body ?? {});
  const result = await pool.query("UPDATE purchase_orders SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING id", [req.params.id, payload.status]);
  if (!result.rows[0]) throw new HttpError(404, "Purchase order not found");
  sendSuccess(res, { id: req.params.id, status: payload.status });
})().catch(next); }

export function removePurchaseOrder(req, res, next) { void (async () => {
  const result = await pool.query("DELETE FROM purchase_orders WHERE id = $1 RETURNING id", [req.params.id]);
  if (!result.rows[0]) throw new HttpError(404, "Purchase order not found");
  sendSuccess(res, { id: result.rows[0].id, deleted: true });
})().catch(next); }

export function getPurchaseOrderPdf(req, res, next) { void (async () => {
  const po = await getByIdRaw(req.params.id);
  if (!po) throw new HttpError(404, "Purchase order not found");

  const rowsHtml = (po.line_items ?? []).map((item, idx) => {
    const amount = Number(item.line_total ?? 0);
    const taxPct = Number(item.tax_pct ?? 0);
    const rowTotal = amount + (amount * taxPct / 100);
    return `<tr>
      <td>${idx + 1}</td>
      <td>${escapeHtml(item.description)}</td>
      <td>${escapeHtml(item.part_number || "")}</td>
      <td>${Number(item.quantity || 0).toFixed(3)}</td>
      <td>${escapeHtml(item.unit || "")}</td>
      <td>${formatINR(item.unit_price)}</td>
      <td>${taxPct}%</td>
      <td>${escapeHtml(item.hsn_code || "")}</td>
      <td style="text-align:right">${formatINR(rowTotal)}</td>
    </tr>`;
  }).join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"/><style>
    body{font-family:Arial,sans-serif;padding:24px;color:#1f2937} h1{margin:0 0 10px} table{width:100%;border-collapse:collapse;margin-top:16px}
    th,td{border:1px solid #d1d5db;padding:7px;font-size:12px;vertical-align:top} th{background:#f3f4f6;text-align:left}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:12px}.card{border:1px solid #d1d5db;border-radius:8px;padding:10px;font-size:12px}
  </style></head><body>
  <h1>Purchase Order</h1>
  <div class="meta">
    <div class="card"><strong>PO ID:</strong> #${escapeHtml(po.po_number)}<br/><strong>Order Date:</strong> ${toDisplayDate(po.order_date)}<br/><strong>Expected Delivery:</strong> ${toDisplayDate(po.expected_delivery_date)}<br/><strong>Status:</strong> ${escapeHtml(po.status)}</div>
    <div class="card"><strong>Vendor:</strong> ${escapeHtml(po.vendor_display_name || po.vendor_name)}<br/><strong>Contact:</strong> ${escapeHtml(po.contact_display_name || [po.first_name, po.last_name].filter(Boolean).join(" ") || "-")}<br/><strong>Email:</strong> ${escapeHtml(po.contact_email || "-")}<br/><strong>Phone:</strong> ${escapeHtml(po.contact_mobile || "-")}</div>
  </div>
  <div class="meta" style="margin-top:12px">
    <div class="card"><strong>Bill To</strong><br/>${escapeHtml(po.billing_address || "-").replace(/\n/g, "<br/>")}</div>
    <div class="card"><strong>Ship To</strong><br/>${escapeHtml(po.shipping_address || "-").replace(/\n/g, "<br/>")}</div>
  </div>
  <table><thead><tr><th>#</th><th>Description</th><th>Part</th><th>Qty</th><th>Unit</th><th>Unit Price</th><th>Tax</th><th>HSN</th><th>Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  <div style="margin-top:12px;font-size:13px"><strong>Subtotal:</strong> ${formatINR(po.subtotal)}<br/><strong>Discount:</strong> ${formatINR(po.discount_amount)}<br/><strong>Tax Amount:</strong> ${formatINR(po.tax_amount)}<br/><strong>Grand Total:</strong> ${formatINR(po.total_amount)}</div>
  <div style="margin-top:12px;font-size:12px"><strong>Payment Terms:</strong> ${escapeHtml(po.payment_terms || "-")}<br/><strong>Notes:</strong> ${escapeHtml(po.notes || "-")}</div>
  </body></html>`;

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "16px", right: "16px", bottom: "16px", left: "16px" } });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=${po.po_number}.pdf`);
    res.send(pdf);
  } finally {
    await browser.close();
  }
})().catch(next); }
