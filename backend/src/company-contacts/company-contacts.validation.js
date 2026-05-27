import { z } from "zod";

const baseSchema = {
  name: z.string().trim().min(1, "Name is required").max(150),
  designation: z.string().trim().max(150).optional().nullable(),
  department: z.string().trim().max(100).optional().nullable(),
  email: z.string().trim().email("Valid email is required").max(255),
  phone: z.string().trim().max(30).optional().nullable(),
  alternate_phone: z.string().trim().max(30).optional().nullable(),
  is_primary: z.boolean().optional(),
  is_active: z.boolean().optional(),
  notes: z.string().trim().optional().nullable()
};

export const createContactSchema = z.object(baseSchema);

export const updateContactSchema = z.object(
  Object.fromEntries(Object.entries(baseSchema).map(([key, schema]) => [key, schema.optional()]))
);

