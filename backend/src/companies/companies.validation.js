import { z } from "zod";

const websiteSchema = z
  .string()
  .trim()
  .regex(/^https?:\/\//, "Website must start with http:// or https://");

const baseCompanySchema = {
  company_name: z.string().trim().min(2).max(255),
  industry: z.string().trim().max(100).nullable().optional(),
  company_type: z.string().trim().max(50).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  state: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  gst_number: z.string().trim().max(50).nullable().optional(),
  turnover_bucket: z.string().trim().max(20).nullable().optional(),
  contact_person: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().email("Invalid email address").max(255).nullable().optional(),
  company_domain: z.string().trim().max(255).nullable().optional(),
  website: websiteSchema.max(500).nullable().optional(),
  billing_address: z.string().trim().max(10000).nullable().optional(),
  delivery_address: z.string().trim().max(10000).nullable().optional(),
  source: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().nullable().optional()
};

export const createSchema = z.object(baseCompanySchema);

export const updateSchema = z.object({
  ...Object.fromEntries(
    Object.entries(baseCompanySchema).map(([key, schema]) => [key, schema.optional()])
  )
});
