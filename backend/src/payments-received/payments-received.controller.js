import { pool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import {
  parseCreatePaymentPayload,
  parseOutstandingInvoicesQuery,
  parsePaymentListQuery,
  parseUpdatePaymentPayload
} from "./payments-received.validation.js";

function resolvePaymentStatus(dueDate, amountReceived, totalAmount) {
  const total = Number(totalAmount ?? 0);
  const received = Number(amountReceived ?? 0);
  if (received >= total && total > 0) return "paid";
  if (received > 0) return "partially_paid";
  if (dueDate && new Date(dueDate) < new Date(new Date().toDateString())) return "overdue";
  return "unpaid";
}

async function syncInvoicePaymentSnapshot(client, invoiceId) {
  const invoiceRes = await client.query(
    `SELECT id, document_type, due_date, total_amount
     FROM quotations
     WHERE id = $1`,
    [invoiceId]
  );
  const invoice = invoiceRes.rows[0];
  if (!invoice) throw new HttpError(404, "Invoice not found");
  if (invoice.document_type !== "invoice") throw new HttpError(409, "Only invoices can receive payments", "INVALID_DOCUMENT_TYPE");

  const paymentRes = await client.query(
    `SELECT
        COALESCE(SUM(pra.applied_amount), 0) AS amount_received,
        MAX(pr.payment_date) AS latest_payment_date,
        COUNT(*)::INTEGER AS payment_count,
        STRING_AGG(DISTINCT NULLIF(pr.reference_number, ''), ', ' ORDER BY NULLIF(pr.reference_number, '')) AS payment_reference
     FROM payment_received_allocations pra
     JOIN payments_received pr ON pr.id = pra.payment_id
     WHERE pra.invoice_id = $1
       AND pr.is_archived = FALSE`,
    [invoiceId]
  );

  const summary = paymentRes.rows[0] ?? {};
  const amountReceived = Number(summary.amount_received ?? 0);
  const paymentStatus = resolvePaymentStatus(invoice.due_date, amountReceived, invoice.total_amount);
  const reference =
    Number(summary.payment_count ?? 0) <= 1
      ? summary.payment_reference ?? null
      : "Multiple payments";

  await client.query(
    `UPDATE quotations
     SET amount_received = $2,
         payment_received_at = $3,
         payment_reference = $4,
         payment_status = $5
     WHERE id = $1`,
    [invoiceId, amountReceived.toFixed(2), summary.latest_payment_date ?? null, reference, paymentStatus]
  );
}

async function syncInvoiceSnapshots(client, invoiceIds) {
  const uniqueIds = [...new Set((invoiceIds || []).filter(Boolean))];
  for (const invoiceId of uniqueIds) {
    await syncInvoicePaymentSnapshot(client, invoiceId);
  }
}

async function ensureInvoicesForCompany(client, companyId, allocations) {
  if (!allocations?.length) return;
  const invoiceIds = allocations.map((item) => item.invoice_id);
  const result = await client.query(
    `SELECT q.id, q.document_type, q.total_amount, COALESCE(q.amount_received, 0) AS amount_received, l.company_id, q.quote_number
     FROM quotations q
     JOIN rfqs r ON r.id = q.rfq_id
     JOIN leads l ON l.id = r.lead_id
     WHERE q.id = ANY($1::uuid[])`,
    [invoiceIds]
  );
  if (result.rows.length !== invoiceIds.length) throw new HttpError(400, "One or more selected invoices do not exist", "INVALID_INVOICE");
  for (const row of result.rows) {
    if (row.document_type !== "invoice") throw new HttpError(409, "Payments can only be allocated to invoices", "INVALID_DOCUMENT_TYPE");
    if (companyId && row.company_id !== companyId) throw new HttpError(400, "All allocations must belong to the selected company", "COMPANY_INVOICE_MISMATCH");
  }
  return result.rows;
}

async function getPaymentById(paymentId) {
  const paymentRes = await pool.query(
    `SELECT pr.*, c.company_name, u.full_name AS created_by_name
     FROM payments_received pr
     LEFT JOIN companies c ON c.id = pr.company_id
     LEFT JOIN users u ON u.id = pr.created_by
     WHERE pr.id = $1
       AND pr.is_archived = FALSE`,
    [paymentId]
  );
  const payment = paymentRes.rows[0];
  if (!payment) return null;
  const allocationsRes = await pool.query(
    `SELECT
        pra.id,
        pra.invoice_id,
        pra.applied_amount,
        q.quote_number,
        q.total_amount,
        q.due_date,
        q.payment_status,
        l.title AS lead_title,
        c.company_name
     FROM payment_received_allocations pra
     JOIN quotations q ON q.id = pra.invoice_id
     JOIN rfqs r ON r.id = q.rfq_id
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     WHERE pra.payment_id = $1
     ORDER BY q.created_at DESC`,
    [paymentId]
  );
  return { ...payment, allocations: allocationsRes.rows };
}

export function listPaymentsReceived(req, res, next) {
  void (async () => {
    const query = parsePaymentListQuery(req.query);
    const params = [];
    const where = ["pr.is_archived = FALSE"];
    if (query.invoice_id) {
      params.push(query.invoice_id);
      where.push(`EXISTS (SELECT 1 FROM payment_received_allocations pra WHERE pra.payment_id = pr.id AND pra.invoice_id = $${params.length})`);
    }
    if (query.company_id) {
      params.push(query.company_id);
      where.push(`pr.company_id = $${params.length}`);
    }
    if (query.search) {
      params.push(`%${query.search.toLowerCase()}%`);
      where.push(`(
        LOWER(COALESCE(pr.payment_number, '')) LIKE $${params.length}
        OR LOWER(COALESCE(pr.reference_number, '')) LIKE $${params.length}
        OR LOWER(COALESCE(pr.customer_display_name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(c.company_name, '')) LIKE $${params.length}
      )`);
    }
    const result = await pool.query(
      `SELECT
          pr.*,
          c.company_name,
          COUNT(pra.id)::INTEGER AS allocation_count,
          COALESCE(SUM(pra.applied_amount), 0) AS allocated_amount,
          STRING_AGG(DISTINCT q.quote_number, ', ' ORDER BY q.quote_number) AS invoice_numbers
       FROM payments_received pr
       LEFT JOIN companies c ON c.id = pr.company_id
       LEFT JOIN payment_received_allocations pra ON pra.payment_id = pr.id
       LEFT JOIN quotations q ON q.id = pra.invoice_id
       WHERE ${where.join(" AND ")}
       GROUP BY pr.id, c.company_name
       ORDER BY pr.payment_date DESC, pr.created_at DESC`,
      params
    );
    sendSuccess(res, result.rows);
  })().catch(next);
}

export function getPaymentReceivedById(req, res, next) {
  void (async () => {
    const payment = await getPaymentById(req.params.id);
    if (!payment) throw new HttpError(404, "Payment received not found");
    sendSuccess(res, payment);
  })().catch(next);
}

export function listOutstandingInvoices(req, res, next) {
  void (async () => {
    const query = parseOutstandingInvoicesQuery(req.query);
    const params = [];
    const where = ["q.document_type = 'invoice'"];
    if (query.company_id) {
      params.push(query.company_id);
      where.push(`l.company_id = $${params.length}`);
    }
    const result = await pool.query(
      `SELECT
          q.id,
          q.quote_number,
          q.total_amount,
          q.amount_received,
          q.due_date,
          q.payment_status,
          l.company_id,
          l.title AS lead_title,
          c.company_name
       FROM quotations q
       JOIN rfqs r ON r.id = q.rfq_id
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN companies c ON c.id = l.company_id
       WHERE ${where.join(" AND ")}
         AND COALESCE(q.total_amount, 0) - COALESCE(q.amount_received, 0) > 0.009
       ORDER BY c.company_name NULLS LAST, q.due_date NULLS LAST, q.created_at DESC`,
      params
    );
    sendSuccess(res, result.rows.map((row) => ({
      ...row,
      outstanding_amount: Number(row.total_amount || 0) - Number(row.amount_received || 0)
    })));
  })().catch(next);
}

export function createPaymentReceived(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = parseCreatePaymentPayload(req.body);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const invoices = await ensureInvoicesForCompany(client, payload.company_id ?? null, payload.allocations);
      const totalAllocated = payload.allocations.reduce((sum, item) => sum + Number(item.applied_amount || 0), 0);
      const totalAmount = Number(payload.amount || 0);
      if (totalAllocated - totalAmount > 0.001) {
        throw new HttpError(400, "Allocated amount cannot exceed the payment amount", "OVER_ALLOCATED_PAYMENT");
      }
      for (const row of invoices) {
        const allocation = payload.allocations.find((item) => item.invoice_id === row.id);
        const outstanding = Number(row.total_amount || 0) - Number(row.amount_received || 0);
        if (Number(allocation?.applied_amount || 0) - outstanding > 0.001) {
          throw new HttpError(400, `Allocation exceeds outstanding amount for invoice ${row.quote_number}`, "INVOICE_OVERPAID");
        }
      }

      const paymentNumberRes = await client.query("SELECT get_next_payment_received_number() AS payment_number");
      const paymentNumber = paymentNumberRes.rows[0]?.payment_number;
      const inserted = await client.query(
        `INSERT INTO payments_received (
          payment_number, company_id, created_by, customer_display_name, payment_date, amount, unapplied_amount,
          payment_mode, deposit_to, reference_number, notes, tax_deducted_amount
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING id`,
        [
          paymentNumber,
          payload.company_id ?? invoices[0]?.company_id ?? null,
          req.auth.userId,
          payload.customer_display_name ?? null,
          payload.payment_date,
          totalAmount,
          Math.max(0, totalAmount - totalAllocated),
          payload.payment_mode ?? null,
          payload.deposit_to ?? null,
          payload.reference_number ?? null,
          payload.notes ?? null,
          Number(payload.tax_deducted_amount ?? 0)
        ]
      );
      const paymentId = inserted.rows[0].id;

      for (const allocation of payload.allocations) {
        await client.query(
          `INSERT INTO payment_received_allocations (payment_id, invoice_id, applied_amount)
           VALUES ($1,$2,$3)`,
          [paymentId, allocation.invoice_id, Number(allocation.applied_amount || 0)]
        );
      }

      await syncInvoiceSnapshots(client, payload.allocations.map((item) => item.invoice_id));
      await client.query("COMMIT");
      const payment = await getPaymentById(paymentId);
      sendSuccess(res, payment, 201);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function updatePaymentReceived(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = parseUpdatePaymentPayload(req.body);

    const existing = await getPaymentById(req.params.id);
    if (!existing) throw new HttpError(404, "Payment received not found");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const nextAllocations = payload.allocations ?? existing.allocations.map((item) => ({
        invoice_id: item.invoice_id,
        applied_amount: Number(item.applied_amount || 0)
      }));
      const targetCompanyId = payload.company_id ?? existing.company_id ?? null;
      const invoices = await ensureInvoicesForCompany(client, targetCompanyId, nextAllocations);
      const existingInvoiceIds = existing.allocations.map((item) => item.invoice_id);
      const incomingTotalAmount = Number(payload.amount ?? existing.amount ?? 0);
      const allocatedAmount = nextAllocations.reduce((sum, item) => sum + Number(item.applied_amount || 0), 0);
      if (allocatedAmount - incomingTotalAmount > 0.001) {
        throw new HttpError(400, "Allocated amount cannot exceed the payment amount", "OVER_ALLOCATED_PAYMENT");
      }

      const existingMap = new Map(existing.allocations.map((item) => [item.invoice_id, Number(item.applied_amount || 0)]));
      for (const row of invoices) {
        const allocation = nextAllocations.find((item) => item.invoice_id === row.id);
        const previousApplied = existingMap.get(row.id) || 0;
        const effectiveOutstanding = Number(row.total_amount || 0) - (Number(row.amount_received || 0) - previousApplied);
        if (Number(allocation?.applied_amount || 0) - effectiveOutstanding > 0.001) {
          throw new HttpError(400, `Allocation exceeds outstanding amount for invoice ${row.quote_number}`, "INVOICE_OVERPAID");
        }
      }

      const keys = [
        "company_id",
        "customer_display_name",
        "payment_date",
        "amount",
        "payment_mode",
        "deposit_to",
        "reference_number",
        "notes",
        "tax_deducted_amount"
      ].filter((key) => payload[key] !== undefined);
      if (keys.length) {
        const params = [req.params.id];
        const setSql = keys.map((key) => {
          params.push(key === "amount" || key === "tax_deducted_amount" ? Number(payload[key] || 0) : payload[key]);
          return `${key} = $${params.length}`;
        });
        params.push(Math.max(0, incomingTotalAmount - allocatedAmount));
        setSql.push(`unapplied_amount = $${params.length}`);
        await client.query(`UPDATE payments_received SET ${setSql.join(", ")} WHERE id = $1`, params);
      } else {
        await client.query("UPDATE payments_received SET unapplied_amount = $2 WHERE id = $1", [req.params.id, Math.max(0, incomingTotalAmount - allocatedAmount)]);
      }

      if (payload.allocations) {
        await client.query("DELETE FROM payment_received_allocations WHERE payment_id = $1", [req.params.id]);
        for (const allocation of nextAllocations) {
          await client.query(
            `INSERT INTO payment_received_allocations (payment_id, invoice_id, applied_amount)
             VALUES ($1,$2,$3)`,
            [req.params.id, allocation.invoice_id, Number(allocation.applied_amount || 0)]
          );
        }
      }

      await syncInvoiceSnapshots(client, [...existingInvoiceIds, ...nextAllocations.map((item) => item.invoice_id)]);
      await client.query("COMMIT");
      const payment = await getPaymentById(req.params.id);
      sendSuccess(res, payment);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function deletePaymentReceived(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");

    const existing = await getPaymentById(req.params.id);
    if (!existing) throw new HttpError(404, "Payment received not found");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE payments_received SET is_archived = TRUE WHERE id = $1", [req.params.id]);
      await syncInvoiceSnapshots(client, existing.allocations.map((item) => item.invoice_id));
      await client.query("COMMIT");
      sendSuccess(res, { id: req.params.id, deleted: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}
