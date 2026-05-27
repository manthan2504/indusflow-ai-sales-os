ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS approval_comment TEXT,
  ADD COLUMN IF NOT EXISTS customer_objections TEXT,
  ADD COLUMN IF NOT EXISTS internal_negotiation_note TEXT,
  ADD COLUMN IF NOT EXISTS customer_objection_recorded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS customer_objection_recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS internal_negotiation_noted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS internal_negotiation_noted_by UUID REFERENCES users(id) ON DELETE SET NULL;
