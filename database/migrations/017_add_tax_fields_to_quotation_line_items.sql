ALTER TABLE quotation_line_items
  ADD COLUMN IF NOT EXISTS tax_code VARCHAR(30),
  ADD COLUMN IF NOT EXISTS tax_pct NUMERIC(5,2);

UPDATE quotation_line_items li
SET tax_code = COALESCE(li.tax_code, 'gst_18'),
    tax_pct = COALESCE(li.tax_pct, q.tax_pct, 18)
FROM quotations q
WHERE li.quotation_id = q.id;

