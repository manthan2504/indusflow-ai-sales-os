ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS reference_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS project_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS salesperson_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS place_of_supply VARCHAR(255),
  ADD COLUMN IF NOT EXISTS gst_treatment VARCHAR(100),
  ADD COLUMN IF NOT EXISTS gstin_snapshot VARCHAR(50),
  ADD COLUMN IF NOT EXISTS shipping_charges NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS adjustment_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS terms_and_conditions TEXT;

UPDATE quotations q
SET
  gstin_snapshot = COALESCE(q.gstin_snapshot, c.gst_number),
  place_of_supply = COALESCE(q.place_of_supply, c.state),
  salesperson_name = COALESCE(
    q.salesperson_name,
    owner_user.full_name,
    (SELECT u.full_name FROM users u WHERE u.id = q.created_by)
  ),
  gst_treatment = COALESCE(q.gst_treatment, 'Registered Business - Regular'),
  terms_and_conditions = COALESCE(
    q.terms_and_conditions,
    '1. Validity - 30 days from date of quotation.' || E'\n' ||
    '2. Delivery - To be confirmed at order stage based on final scope.' || E'\n' ||
    '3. Payment - As mutually agreed in the purchase order.' || E'\n' ||
    '4. Freight - Extra as applicable.'
  )
FROM rfqs r
JOIN leads l ON l.id = r.lead_id
LEFT JOIN companies c ON c.id = l.company_id
LEFT JOIN users owner_user ON owner_user.id = l.owner_id
WHERE q.rfq_id = r.id;
