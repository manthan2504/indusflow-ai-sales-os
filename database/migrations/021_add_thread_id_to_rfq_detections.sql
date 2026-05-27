ALTER TABLE rfq_email_detections
  ADD COLUMN IF NOT EXISTS thread_id VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_rfq_email_detections_thread_id
  ON rfq_email_detections (thread_id)
  WHERE thread_id IS NOT NULL;
