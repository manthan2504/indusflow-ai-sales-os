import { z } from "zod";

const baseVendorSchema = {
  vendor_name: z.string().trim().min(2).max(255),
  display_name: z.string().trim().max(255).nullable().optional(),
  email: z.string().trim().email("Invalid email address").max(255).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  work_phone: z.string().trim().max(50).nullable().optional(),
  mobile: z.string().trim().max(50).nullable().optional(),
  website: z.string().trim().regex(/^https?:\/\//, "Website must start with http:// or https://").max(500).nullable().optional(),
  billing_address: z.string().trim().max(10000).nullable().optional(),
  shipping_address: z.string().trim().max(10000).nullable().optional(),
  manual_product_types: z.string().trim().max(10000).nullable().optional(),
  manual_brands: z.string().trim().max(10000).nullable().optional(),
  manual_services: z.string().trim().max(10000).nullable().optional(),
  notes: z.string().trim().nullable().optional()
};

export const createSchema = z.object(baseVendorSchema);
export const updateSchema = z.object(Object.fromEntries(Object.entries(baseVendorSchema).map(([k, v]) => [k, v.optional()])));

export const contactCreateSchema = z.object({
  salutation: z.string().trim().max(20).nullable().optional(),
  first_name: z.string().trim().max(100).nullable().optional(),
  last_name: z.string().trim().max(100).nullable().optional(),
  display_name: z.string().trim().max(255).nullable().optional(),
  email: z.union([
    z.string().trim().email("Invalid email address").max(255),
    z.literal(""),
    z.null(),
    z.undefined()
  ]).transform((value) => (value ? String(value).trim() : null)).optional(),
  work_phone: z.string().trim().max(50).nullable().optional(),
  mobile: z.string().trim().max(50).nullable().optional(),
  is_primary: z.boolean().optional()
});

export const contactUpdateSchema = contactCreateSchema.partial();



