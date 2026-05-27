import { z } from "zod";

const followupTypeSchema = z.enum([
  "call",
  "email",
  "whatsapp",
  "meeting",
  "send_quote",
  "send_document",
  "site_visit",
  "other"
]);

const followupPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
const followupStatusSchema = z.enum(["pending", "completed", "rescheduled", "cancelled"]);
const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format");

function stripProtectedFields(payload) {
  const body = { ...(payload ?? {}) };
  delete body.created_by;
  delete body.reminder_sent_at;
  delete body.status;
  delete body.completed_at;
  delete body.reschedule_count;
  delete body.rescheduled_from;
  return body;
}

export function parseCreatePayload(payload) {
  const body = stripProtectedFields(payload);
  return z
    .object({
      title: z.string().trim().min(1, "Title is required").max(255),
      type: followupTypeSchema.default("call"),
      description: z.string().trim().nullable().optional(),
      due_date: dateStringSchema,
      priority: followupPrioritySchema.default("medium"),
      assigned_to: z.string().uuid().optional(),
      note_id: z.string().uuid().nullable().optional(),
      contact_id: z.string().uuid().nullable().optional(),
      outcome: z.string().trim().nullable().optional()
    })
    .parse(body);
}

export function parseUpdatePayload(payload) {
  const body = stripProtectedFields(payload);
  return z
    .object({
      title: z.string().trim().min(1).max(255).optional(),
      type: followupTypeSchema.optional(),
      description: z.string().trim().nullable().optional(),
      due_date: dateStringSchema.optional(),
      priority: followupPrioritySchema.optional(),
      assigned_to: z.string().uuid().optional(),
      contact_id: z.string().uuid().nullable().optional()
    })
    .parse(body);
}

export function parseCompletePayload(payload) {
  const body = stripProtectedFields(payload);
  return z
    .object({
      outcome: z.string().trim().max(5000).nullable().optional()
    })
    .parse(body);
}

export function parseGlobalListQuery(query) {
  return z
    .object({
      assigned_to: z.string().optional(),
      status: z.enum(["pending", "completed", "cancelled", "overdue"]).optional(),
      priority: followupPrioritySchema.optional(),
      due_date_from: dateStringSchema.optional(),
      due_date_to: dateStringSchema.optional(),
      lead_id: z.string().uuid().optional()
    })
    .parse(query);
}

export { followupStatusSchema };
