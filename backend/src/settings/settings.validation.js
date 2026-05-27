import { z } from "zod";

const emailSchema = z.string().trim().email("Invalid email address").max(320);

export const workspaceProfileSchema = z.object({
  company_name: z.string().trim().max(255).nullable().optional(),
  company_email: emailSchema.nullable().optional().or(z.literal("")),
  company_phone: z.string().trim().max(50).nullable().optional(),
  accounts_email: emailSchema.nullable().optional().or(z.literal(""))
});

export const workflowAutomationSettingsSchema = z.object({
  quote_followup_enabled: z.boolean().optional(),
  quote_followup_days: z.coerce.number().int().min(1).max(30).optional(),
  rfq_deadline_alert_enabled: z.boolean().optional(),
  rfq_deadline_alert_hours: z.coerce.number().int().min(1).max(168).optional(),
  quotation_expiry_reminder_enabled: z.boolean().optional(),
  quotation_expiry_reminder_days: z.coerce.number().int().min(1).max(30).optional(),
  manager_approval_enabled: z.boolean().optional(),
  manager_approval_threshold: z.coerce.number().min(0).max(999999999).optional()
}).refine((value) => Object.keys(value).length > 0, {
  message: "At least one workflow automation field is required"
});

export const workspaceAccessCreateSchema = z.object({
  full_name: z.string().trim().min(1, "Full name is required").max(255),
  email: emailSchema,
  role: z.enum(["admin", "sales_rep", "manager", "accountant"]),
  designation: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  can_login: z.boolean().optional(),
  is_active: z.boolean().optional()
});

export const workspaceAccessUpdateSchema = workspaceAccessCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one field is required" }
);

export const documentPreferencesSchema = z.object({
  quotation_validity_days: z.coerce.number().int().min(1).max(180).optional(),
  default_gst_treatment: z.string().trim().max(100).optional(),
  default_payment_terms: z.string().trim().max(255).nullable().optional(),
  default_delivery_terms: z.string().trim().max(255).nullable().optional(),
  default_delivery_weeks: z.coerce.number().int().min(0).max(999).nullable().optional(),
  default_subject_prefix: z.string().trim().max(255).nullable().optional(),
  default_customer_note: z.string().trim().max(20000).nullable().optional(),
  default_commercial_notes: z.string().trim().max(20000).nullable().optional(),
  default_terms_and_conditions: z.string().trim().max(20000).nullable().optional()
}).refine((value) => Object.keys(value).length > 0, {
  message: "At least one document preference field is required"
});

export const documentTemplateCreateSchema = z.object({
  name: z.string().trim().min(1).max(150),
  document_type: z.enum(["quotation", "invoice"]).default("quotation"),
  subject: z.string().trim().max(500).nullable().optional(),
  customer_note: z.string().trim().max(20000).nullable().optional(),
  commercial_notes: z.string().trim().max(20000).nullable().optional(),
  terms_and_conditions: z.string().trim().max(20000).nullable().optional(),
  payment_terms: z.string().trim().max(255).nullable().optional(),
  delivery_terms: z.string().trim().max(255).nullable().optional(),
  delivery_weeks: z.coerce.number().int().min(0).max(999).nullable().optional(),
  shipping_charges: z.coerce.number().min(0).max(999999999).optional(),
  adjustment_amount: z.coerce.number().min(-999999999).max(999999999).optional(),
  tds_amount: z.coerce.number().min(0).max(999999999).optional(),
  tcs_amount: z.coerce.number().min(0).max(999999999).optional(),
  is_active: z.boolean().optional()
});

export const documentTemplateUpdateSchema = documentTemplateCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one template field is required" }
);
