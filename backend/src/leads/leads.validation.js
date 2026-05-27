import { z } from "zod";

const leadStatus = z.enum([
  "new",
  "qualified",
  "proposal_sent",
  "negotiation",
  "won",
  "lost"
]);

const leadPriority = z.enum(["low", "medium", "high"]);

const leadSource = z.enum([
  "inbound",
  "referral",
  "whatsapp",
  "cold_outreach",
  "event",
  "other"
]);

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format");

export const createSchema = z.object({
  company_id: z.string().uuid().nullable().optional(),
  contact_id: z.string().uuid().nullable().optional(),
  owner_id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(255),
  contact_name: z.string().trim().max(255).optional(),
  contact_phone: z.string().trim().max(50).optional(),
  contact_email: z.string().trim().email().max(255).optional(),
  product_category: z.string().trim().max(100).optional(),
  estimated_value: z.number().nonnegative().nullable().optional(),
  status: leadStatus.optional(),
  source: leadSource.nullable().optional(),
  priority: leadPriority.optional(),
  health_score: z.number().int().min(0).max(100).nullable().optional(),
  expected_close_date: dateStringSchema.nullable().optional(),
  lost_reason: z.string().trim().max(255).nullable().optional()
});

export const updateSchema = createSchema
  .omit({ status: true, health_score: true })
  .partial();

export const statusSchema = z.object({
  status: leadStatus
});
