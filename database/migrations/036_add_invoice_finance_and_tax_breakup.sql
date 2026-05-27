ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS amount_received NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(150),
  ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tds_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tcs_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS supply_tax_mode VARCHAR(20) NOT NULL DEFAULT 'intra_state';

UPDATE quotations
SET
  due_date = COALESCE(due_date, valid_until),
  payment_status = COALESCE(NULLIF(payment_status, ''), CASE WHEN document_type = 'invoice' THEN 'unpaid' ELSE 'not_applicable' END),
  amount_received = COALESCE(amount_received, 0),
  cgst_amount = COALESCE(cgst_amount, 0),
  sgst_amount = COALESCE(sgst_amount, 0),
  igst_amount = COALESCE(igst_amount, 0),
  tds_amount = COALESCE(tds_amount, 0),
  tcs_amount = COALESCE(tcs_amount, 0),
  supply_tax_mode = COALESCE(NULLIF(supply_tax_mode, ''), 'intra_state');
