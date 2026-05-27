CREATE TABLE IF NOT EXISTS quotation_email_sends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  detection_id UUID REFERENCES rfq_email_detections(id) ON DELETE SET NULL,
  mode VARCHAR(20) NOT NULL DEFAULT 'reply_thread',
  to_email VARCHAR(320) NOT NULL,
  cc_email VARCHAR(2000),
  bcc_email VARCHAR(2000),
  subject VARCHAR(500) NOT NULL,
  body TEXT NOT NULL,
  sent_provider_message_id VARCHAR(255),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quotation_email_sends_user_sent_at
  ON quotation_email_sends(user_id, sent_at DESC);
