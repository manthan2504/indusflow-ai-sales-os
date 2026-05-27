ALTER TABLE rfq_email_detections
  ADD COLUMN IF NOT EXISTS detected_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS suggested_deadline DATE,
  ADD COLUMN IF NOT EXISTS attachment_filenames TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
