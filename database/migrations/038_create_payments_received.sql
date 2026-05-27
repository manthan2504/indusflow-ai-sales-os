CREATE TABLE IF NOT EXISTS payment_received_number_global_sequence (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_number INTEGER NOT NULL DEFAULT 0
);

INSERT INTO payment_received_number_global_sequence (id, last_number)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION get_next_payment_received_number()
RETURNS VARCHAR(50)
AS $$
DECLARE
  next_number INTEGER;
BEGIN
  INSERT INTO payment_received_number_global_sequence (id, last_number)
  VALUES (1, 1)
  ON CONFLICT (id)
  DO UPDATE SET last_number = payment_received_number_global_sequence.last_number + 1
  RETURNING last_number INTO next_number;

  RETURN 'PR' || LPAD(next_number::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS payments_received (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_number VARCHAR(50) NOT NULL UNIQUE,
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  customer_display_name VARCHAR(255),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  unapplied_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (unapplied_amount >= 0),
  payment_mode VARCHAR(60),
  deposit_to VARCHAR(120),
  reference_number VARCHAR(150),
  notes TEXT,
  tax_deducted_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (tax_deducted_amount >= 0),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_payments_received_set_updated_at ON payments_received;
CREATE TRIGGER trg_payments_received_set_updated_at
BEFORE UPDATE ON payments_received
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS payment_received_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments_received(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  applied_amount NUMERIC(15,2) NOT NULL CHECK (applied_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_payment_received_allocations UNIQUE (payment_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_payments_received_company_id ON payments_received(company_id);
CREATE INDEX IF NOT EXISTS idx_payments_received_payment_date ON payments_received(payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payment_received_allocations_payment_id ON payment_received_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_received_allocations_invoice_id ON payment_received_allocations(invoice_id);

INSERT INTO payments_received (
  payment_number,
  company_id,
  created_by,
  customer_display_name,
  payment_date,
  amount,
  unapplied_amount,
  payment_mode,
  deposit_to,
  reference_number,
  notes,
  tax_deducted_amount,
  created_at,
  updated_at
)
SELECT
  get_next_payment_received_number(),
  l.company_id,
  q.created_by,
  c.company_name,
  COALESCE(q.payment_received_at::date, q.created_at::date, CURRENT_DATE),
  q.amount_received,
  0,
  NULL,
  NULL,
  q.payment_reference,
  'Backfilled from existing invoice finance fields',
  0,
  COALESCE(q.payment_received_at, q.updated_at, q.created_at, NOW()),
  COALESCE(q.updated_at, q.created_at, NOW())
FROM quotations q
JOIN rfqs r ON r.id = q.rfq_id
JOIN leads l ON l.id = r.lead_id
LEFT JOIN companies c ON c.id = l.company_id
WHERE q.document_type = 'invoice'
  AND COALESCE(q.amount_received, 0) > 0
  AND NOT EXISTS (
    SELECT 1
    FROM payment_received_allocations pra
    WHERE pra.invoice_id = q.id
  );

INSERT INTO payment_received_allocations (payment_id, invoice_id, applied_amount)
SELECT
  pr.id,
  q.id,
  q.amount_received
FROM quotations q
JOIN rfqs r ON r.id = q.rfq_id
JOIN leads l ON l.id = r.lead_id
JOIN payments_received pr
  ON pr.company_id IS NOT DISTINCT FROM l.company_id
 AND pr.created_by = q.created_by
 AND pr.amount = q.amount_received
 AND pr.reference_number IS NOT DISTINCT FROM q.payment_reference
 AND pr.notes = 'Backfilled from existing invoice finance fields'
WHERE q.document_type = 'invoice'
  AND COALESCE(q.amount_received, 0) > 0
  AND NOT EXISTS (
    SELECT 1
    FROM payment_received_allocations existing
    WHERE existing.invoice_id = q.id
  );
