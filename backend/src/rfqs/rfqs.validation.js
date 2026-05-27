import { z } from "zod";

const rfqStatusSchema = z.enum(["received", "under_review", "quoted", "negotiation", "won", "lost", "cancelled"]);
const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format");

function stripProtectedFields(payload) {
  const body = { ...(payload ?? {}) };
  delete body.id;
  delete body.created_by;
  delete body.created_at;
  delete body.updated_at;
  return body;
}

export function parseCreatePayload(payload) {
  const body = stripProtectedFields(payload);
  return z.object({
    rfq_number: z.string().trim().max(100).nullable().optional(),
    title: z.string().trim().min(1, "Title is required").max(255),
    received_date: dateStringSchema.optional(),
    submission_deadline: dateStringSchema.nullable().optional(),
    delivery_required_by: dateStringSchema.nullable().optional(),
    delivery_location: z.string().trim().max(255).nullable().optional(),
    scope_description: z.string().trim().max(50000).nullable().optional(),
    total_estimated_value: z.coerce.number().nonnegative().nullable().optional(),
    currency: z.string().trim().length(3).default("INR"),
    rfq_document_ref: z.string().trim().max(10000).nullable().optional(),
    contact_id: z.string().uuid().nullable().optional()
  }).parse(body);
}

export function parseUpdatePayload(payload) {
  const body = stripProtectedFields(payload);
  delete body.status;
  return z.object({
    rfq_number: z.string().trim().max(100).nullable().optional(),
    title: z.string().trim().min(1).max(255).optional(),
    received_date: dateStringSchema.optional(),
    submission_deadline: dateStringSchema.nullable().optional(),
    delivery_required_by: dateStringSchema.nullable().optional(),
    delivery_location: z.string().trim().max(255).nullable().optional(),
    scope_description: z.string().trim().max(50000).nullable().optional(),
    total_estimated_value: z.coerce.number().nonnegative().nullable().optional(),
    currency: z.string().trim().length(3).optional(),
    rfq_document_ref: z.string().trim().max(10000).nullable().optional(),
    contact_id: z.string().uuid().nullable().optional(),
    po_number: z.string().trim().max(100).nullable().optional(),
    po_date: dateStringSchema.nullable().optional(),
    po_value: z.coerce.number().nonnegative().nullable().optional(),
    lost_reason: z.string().trim().max(255).nullable().optional()
  }).parse(body);
}

export function parseStatusPayload(payload) {
  return z.object({
    status: rfqStatusSchema,
    po_number: z.string().trim().min(1).max(100).optional(),
    po_date: dateStringSchema.nullable().optional(),
    po_value: z.coerce.number().nonnegative().nullable().optional(),
    lost_reason: z.string().trim().min(1).max(255).optional()
  }).parse(payload ?? {});
}

export function parseGlobalListQuery(query) {
  return z.object({
    status: z.string().optional(),
    lead_id: z.string().uuid().optional(),
    assigned_rep: z.string().uuid().optional(),
    deadline_from: dateStringSchema.optional(),
    deadline_to: dateStringSchema.optional(),
    search: z.string().optional()
  }).parse(query);
}

export function parseRecommendationStatusPayload(payload) {
  return z.object({
    status: z.enum(["suggested", "shortlisted", "ignored"]),
    user_note: z.string().trim().max(5000).nullable().optional()
  }).parse(payload ?? {});
}
