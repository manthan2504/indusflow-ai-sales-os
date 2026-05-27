import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  part_number: z.string().trim().max(100).nullable().optional(),
  quantity: z.coerce.number().positive(),
  unit: z.string().trim().max(50).nullable().optional(),
  unit_price: z.coerce.number().positive(),
  tax_code: z.string().trim().max(30).nullable().optional(),
  tax_pct: z.coerce.number().min(0).max(100).nullable().optional(),
  hsn_code: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional()
});

export const createSchema = z.object({
  vendor_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  order_date: dateString.optional(),
  expected_delivery_date: dateString.nullable().optional(),
  payment_terms: z.string().trim().max(255).nullable().optional(),
  notes: z.string().trim().max(20000).nullable().optional(),
  billing_address: z.string().trim().max(10000).nullable().optional(),
  shipping_address: z.string().trim().max(10000).nullable().optional(),
  discount_pct: z.coerce.number().min(0).max(100).nullable().optional(),
  line_items: z.array(lineItemSchema).min(1)
});

export const updateSchema = createSchema.partial().omit({ vendor_id: true });

export const statusSchema = z.object({
  status: z.enum(["draft", "sent", "acknowledged", "closed", "cancelled"])
});

export const listQuerySchema = z.object({
  status: z.string().optional(),
  vendor_id: z.string().uuid().optional(),
  created_by: z.string().uuid().optional(),
  expected_delivery_from: dateString.optional(),
  expected_delivery_to: dateString.optional()
});
