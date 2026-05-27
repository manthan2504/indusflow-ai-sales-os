CREATE TABLE lead_stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  changed_by UUID NOT NULL REFERENCES users(id),
  from_stage lead_status,
  to_stage lead_status NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
