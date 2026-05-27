import { z } from "zod";

const quotationStatusSchema = z.enum(["draft", "sent", "acknowledged", "under_negotiation", "accepted", "rejected", "expired", "superseded"]);
const paymentStatusSchema = z.enum(["not_applicable", "unpaid", "partially_paid", "paid", "overdue"]);
const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format");
const futureDateSchema = dateStringSchema.refine((value) => {
  const today = new Date(new Date().toDateString());
  return new Date(value) >= today;
}, "Date cannot be in the past");

function stripHtml(value) {
  if (typeof value !== "string") return value;
  return value.replace(/<[^>]*>/g, "").trim();
}

const lineItemSchema = z.object({
  id: z.string().uuid().optional(),
  line_number: z.coerce.number().int().positive().optional(),
  description: z.string().trim().min(1),
  part_number: z.string().trim().max(100).nullable().optional(),
  quantity: z.coerce.number().positive(),
  unit: z.string().trim().max(50).nullable().optional(),
  unit_price: z.coerce.number().positive(),
  discount_pct: z.coerce.number().min(0).max(100).nullable().optional(),
  tax_code: z.string().trim().max(30).nullable().optional(),
  tax_pct: z.coerce.number().min(0).max(100).nullable().optional(),
  hsn_code: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional()
});

export function parseCreatePayload(payload) {
  return z.object({
    valid_until: futureDateSchema,
    reference_number: z.string().trim().max(100).nullable().optional(),
    subject: z.preprocess(stripHtml, z.string().trim().max(500).nullable().optional()),
    project_name: z.string().trim().max(255).nullable().optional(),
    salesperson_name: z.string().trim().max(255).nullable().optional(),
    place_of_supply: z.string().trim().max(255).nullable().optional(),
    gst_treatment: z.string().trim().max(100).nullable().optional(),
    gstin_snapshot: z.string().trim().max(50).nullable().optional(),
    payment_terms: z.string().trim().max(255).nullable().optional(),
    delivery_terms: z.string().trim().max(100).nullable().optional(),
    delivery_weeks: z.coerce.number().int().min(0).max(999).nullable().optional(),
    shipping_charges: z.coerce.number().min(0).max(999999999).nullable().optional(),
    adjustment_amount: z.coerce.number().min(-999999999).max(999999999).nullable().optional(),
    tds_amount: z.coerce.number().min(0).max(999999999).nullable().optional(),
    tcs_amount: z.coerce.number().min(0).max(999999999).nullable().optional(),
    notes: z.string().trim().max(20000).nullable().optional(),
    customer_note: z.preprocess(stripHtml, z.string().trim().max(20000).nullable().optional()),
    terms_and_conditions: z.preprocess(stripHtml, z.string().trim().max(20000).nullable().optional()),
    discount_pct: z.coerce.number().min(0).max(100).nullable().optional(),
    tax_pct: z.coerce.number().min(0).max(100).nullable().optional(),
    contact_id: z.string().uuid().nullable().optional(),
    source_quotation_id: z.string().uuid().optional(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required")
  }).parse(payload ?? {});
}

export function parseUpdatePayload(payload) {
  return z.object({
    quote_number: z.string().trim().regex(/^#?QT\d{1,10}$/i, "Quote ID must be in #QT0001 format").optional(),
    valid_until: futureDateSchema.optional(),
    reference_number: z.string().trim().max(100).nullable().optional(),
    subject: z.preprocess(stripHtml, z.string().trim().max(500).nullable().optional()),
    project_name: z.string().trim().max(255).nullable().optional(),
    salesperson_name: z.string().trim().max(255).nullable().optional(),
    place_of_supply: z.string().trim().max(255).nullable().optional(),
    gst_treatment: z.string().trim().max(100).nullable().optional(),
    gstin_snapshot: z.string().trim().max(50).nullable().optional(),
    payment_terms: z.string().trim().max(255).nullable().optional(),
    delivery_terms: z.string().trim().max(100).nullable().optional(),
    delivery_weeks: z.coerce.number().int().min(0).max(999).nullable().optional(),
    shipping_charges: z.coerce.number().min(0).max(999999999).nullable().optional(),
    adjustment_amount: z.coerce.number().min(-999999999).max(999999999).nullable().optional(),
    tds_amount: z.coerce.number().min(0).max(999999999).nullable().optional(),
    tcs_amount: z.coerce.number().min(0).max(999999999).nullable().optional(),
    notes: z.string().trim().max(20000).nullable().optional(),
    customer_note: z.preprocess(stripHtml, z.string().trim().max(20000).nullable().optional()),
    terms_and_conditions: z.preprocess(stripHtml, z.string().trim().max(20000).nullable().optional()),
    discount_pct: z.coerce.number().min(0).max(100).nullable().optional(),
    tax_pct: z.coerce.number().min(0).max(100).nullable().optional(),
    contact_id: z.string().uuid().nullable().optional(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required").optional()
  }).parse(payload ?? {});
}

export function parseStatusPayload(payload) {
  return z.object({
    status: quotationStatusSchema,
    acceptance_note: z.string().trim().max(5000).nullable().optional(),
    po_reference: z.string().trim().max(100).nullable().optional(),
    rejection_reason: z.string().trim().max(5000).nullable().optional()
  }).parse(payload ?? {});
}

export function parseApprovalPayload(payload) {
  return z.object({
    approved: z.boolean(),
    approval_comment: z.string().trim().max(5000).nullable().optional()
  }).parse(payload ?? {});
}

export function parseNegotiationPayload(payload) {
  return z.object({
    customer_objections: z.string().trim().max(10000).nullable().optional(),
    internal_negotiation_note: z.string().trim().max(10000).nullable().optional()
  }).refine(
    (value) => value.customer_objections !== undefined || value.internal_negotiation_note !== undefined,
    { message: "At least one negotiation field is required" }
  ).parse(payload ?? {});
}

export function parseGlobalListQuery(query) {
  return z.object({
    status: z.string().optional(),
    document_type: z.enum(["quotation", "invoice"]).optional(),
    rfq_id: z.string().uuid().optional(),
    valid_until_from: dateStringSchema.optional(),
    valid_until_to: dateStringSchema.optional(),
    created_by: z.string().uuid().optional()
  }).parse(query);
}

export function parseSendPayload(payload) {
  return z.object({ sent_to_email: z.string().email().optional() }).parse(payload ?? {});
}

export function parseRevisionPayload(payload) {
  return z.object({ revision_note: z.string().trim().max(5000).nullable().optional() }).parse(payload ?? {});
}

export function parseLineItemPayload(payload) {
  return lineItemSchema.parse(payload ?? {});
}

export function parseDuplicatePayload(payload) {
  return z.object({
    target_rfq_id: z.string().uuid().optional()
  }).parse(payload ?? {});
}

export function parseEmailDraftPayload(payload) {
  return z.object({
    instruction: z.string().trim().max(5000).optional()
  }).parse(payload ?? {});
}

export function parseEmailSendPayload(payload) {
  return z.object({
    mode: z.enum(["reply_thread", "new_email"]).default("reply_thread"),
    to_email: z.string().trim().email().max(320),
    cc_email: z.string().trim().max(2000).optional(),
    bcc_email: z.string().trim().max(2000).optional(),
    subject: z.string().trim().min(1).max(500),
    body: z.string().trim().min(1).max(30000)
  }).parse(payload ?? {});
}

export function parseDeleteQuery(query) {
  return z.object({
    confirm_cascade: z.enum(["true", "false"]).optional()
  }).parse(query ?? {});
}

export function parseInvoiceFinancePayload(payload) {
  return z.object({
    due_date: dateStringSchema.optional(),
    payment_status: paymentStatusSchema.optional(),
    amount_received: z.coerce.number().min(0).max(999999999).optional(),
    payment_reference: z.string().trim().max(150).nullable().optional(),
    payment_received_at: z.string().datetime().nullable().optional()
  }).refine(
    (value) => Object.keys(value).length > 0,
    { message: "At least one invoice finance field is required" }
  ).parse(payload ?? {});
}
