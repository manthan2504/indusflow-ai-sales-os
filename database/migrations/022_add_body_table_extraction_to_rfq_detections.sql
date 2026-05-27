ALTER TABLE rfq_email_detections
  ADD COLUMN IF NOT EXISTS extracted_line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS extraction_source VARCHAR(30);
