import { z } from "zod";

const allocationSchema = z.object({
  invoice_id: z.string().uuid(),
  applied_amount: z.coerce.number().positive().max(999999999)
});

function hasUniqueInvoiceAllocations(value) {
  const ids = (value?.allocations || []).map((item) => item.invoice_id);
  return ids.length === new Set(ids).size;
}

const basePaymentSchema = z.object({
  company_id: z.string().uuid().nullable().optional(),
  customer_display_name: z.string().trim().max(255).nullable().optional(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
  amount: z.coerce.number().positive().max(999999999),
  payment_mode: z.string().trim().max(60).nullable().optional(),
  deposit_to: z.string().trim().max(120).nullable().optional(),
  reference_number: z.string().trim().max(150).nullable().optional(),
  notes: z.string().trim().max(10000).nullable().optional(),
  tax_deducted_amount: z.coerce.number().min(0).max(999999999).optional(),
  allocations: z.array(allocationSchema).min(1, "At least one invoice allocation is required")
}).refine(hasUniqueInvoiceAllocations, {
  message: "Each invoice can only be allocated once in a payment"
});

export function parseCreatePaymentPayload(payload) {
  return basePaymentSchema.parse(payload ?? {});
}

export function parseUpdatePaymentPayload(payload) {
  return basePaymentSchema.partial()
    .refine(
      (value) => Object.keys(value).length > 0,
      { message: "At least one payment field is required" }
    )
    .refine(
      (value) => value.allocations === undefined || hasUniqueInvoiceAllocations(value),
      { message: "Each invoice can only be allocated once in a payment" }
    )
    .parse(payload ?? {});
}

export function parsePaymentListQuery(query) {
  return z.object({
    invoice_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    search: z.string().trim().max(200).optional()
  }).parse(query ?? {});
}

export function parseOutstandingInvoicesQuery(query) {
  return z.object({
    company_id: z.string().uuid().optional()
  }).parse(query ?? {});
}
