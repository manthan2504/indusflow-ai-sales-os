import { z } from "zod";

function normalizeDateOnly(value) {
  if (value == null || value === "") return value;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  return parsed.toISOString().slice(0, 10);
}

const relaxedDateSchema = z.preprocess(
  (value) => normalizeDateOnly(value),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid deadline format").nullable().optional()
);

export const scanQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(30).default(15)
});

export const convertSchema = z.object({
  mode: z.enum(["create_lead_and_rfq", "attach_to_existing_lead"]),
  companyId: z.string().uuid().nullable().optional(),
  contactId: z.string().uuid().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  leadTitle: z.string().trim().min(1).max(255).optional(),
  rfqTitle: z.string().trim().min(1).max(255).optional(),
  rfqReference: z.string().trim().max(100).nullable().optional(),
  deadline: relaxedDateSchema,
  notes: z.string().trim().max(10000).nullable().optional()
});

export const ignoreSchema = z.object({
  ignored_reason: z.string().trim().max(2000).nullable().optional()
});

export const linkLeadSchema = z.object({
  leadId: z.string().uuid()
});

export const aiReplyDraftSchema = z.object({
  provider_message_id: z.string().trim().min(1).max(255),
  instruction: z.string().trim().max(5000).optional()
});

export const sendReplySchema = z.object({
  provider_message_id: z.string().trim().min(1).max(255),
  to_email: z.string().trim().email().max(320),
  subject: z.string().trim().min(1).max(500),
  body: z.string().trim().min(1).max(25000),
  ai_prompt: z.string().trim().max(5000).nullable().optional(),
  ai_draft: z.string().trim().max(25000).nullable().optional()
});
