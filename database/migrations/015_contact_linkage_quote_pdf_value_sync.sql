ALTER TABLE notes
  ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL;

ALTER TABLE followups
  ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL;

ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_note TEXT;

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS billing_address TEXT,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'companies' AND column_name = 'address'
  ) THEN
    EXECUTE 'UPDATE companies SET billing_address = COALESCE(billing_address, address) WHERE billing_address IS NULL';
  END IF;
END;
$$;

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS estimated_value_source VARCHAR(50),
  ADD COLUMN IF NOT EXISTS estimated_value_source_ref VARCHAR(100);

ALTER TABLE lead_stage_history
  ADD COLUMN IF NOT EXISTS note TEXT;

CREATE INDEX IF NOT EXISTS idx_notes_contact_id ON notes(contact_id);
CREATE INDEX IF NOT EXISTS idx_followups_contact_id ON followups(contact_id);
CREATE INDEX IF NOT EXISTS idx_quotations_contact_id ON quotations(contact_id);
