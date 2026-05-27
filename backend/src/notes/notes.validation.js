import { z } from "zod";

const noteTypeSchema = z.enum([
  "call",
  "meeting",
  "whatsapp",
  "rfq",
  "followup",
  "objection",
  "general"
]);

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format");

function stripProtectedFields(payload) {
  const body = { ...(payload ?? {}) };
  delete body.ai_summary;
  delete body.sentiment;
  delete body.followup_id;
  delete body.created_by;
  return body;
}

export function parseCreatePayload(payload) {
  const body = stripProtectedFields(payload);
  const schema = z.object({
    body: z.string().trim().min(1, "Body is required"),
    note_type: noteTypeSchema.default("general"),
    contact_id: z.string().uuid().nullable().optional(),
    contact_name: z.string().trim().max(255).nullable().optional(),
    interaction_date: dateStringSchema.nullable().optional()
  });
  return schema.parse(body);
}

export function parseUpdatePayload(payload) {
  const body = stripProtectedFields(payload);
  const schema = z.object({
    body: z.string().trim().min(1, "Body is required").optional(),
    note_type: noteTypeSchema.optional(),
    contact_id: z.string().uuid().nullable().optional(),
    contact_name: z.string().trim().max(255).nullable().optional(),
    interaction_date: dateStringSchema.nullable().optional()
  });
  return schema.parse(body);
}
