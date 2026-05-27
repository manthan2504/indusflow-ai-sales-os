ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS document_type VARCHAR(20) NOT NULL DEFAULT 'quotation',
  ADD COLUMN IF NOT EXISTS source_quotation_id UUID REFERENCES quotations(id) ON DELETE SET NULL;

UPDATE quotations
SET document_type = 'quotation'
WHERE document_type IS NULL;

CREATE INDEX IF NOT EXISTS idx_quotations_document_type_created_at
  ON quotations (document_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quotations_source_quotation_id
  ON quotations (source_quotation_id);

CREATE TABLE IF NOT EXISTS invoice_number_global_sequence (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_number INTEGER NOT NULL DEFAULT 0
);

INSERT INTO invoice_number_global_sequence (id, last_number)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  max_inv INTEGER;
BEGIN
  SELECT COALESCE(MAX((regexp_match(quote_number, '^INV([0-9]+)$'))[1]::INTEGER), 0)
  INTO max_inv
  FROM quotations
  WHERE document_type = 'invoice';

  UPDATE invoice_number_global_sequence
  SET last_number = GREATEST(last_number, max_inv)
  WHERE id = 1;
END $$;

CREATE OR REPLACE FUNCTION get_next_invoice_number()
RETURNS VARCHAR(50)
AS $$
DECLARE
  next_number INTEGER;
BEGIN
  UPDATE invoice_number_global_sequence
  SET last_number = last_number + 1
  WHERE id = 1
  RETURNING last_number INTO next_number;

  RETURN 'INV' || LPAD(next_number::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;
