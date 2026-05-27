ALTER TABLE rfq_email_detections
  ADD COLUMN IF NOT EXISTS cc_recipients TEXT,
  ADD COLUMN IF NOT EXISTS bcc_recipients TEXT;
