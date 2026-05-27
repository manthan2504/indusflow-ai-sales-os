CREATE TABLE IF NOT EXISTS rfq_email_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  detection_id UUID NOT NULL REFERENCES rfq_email_detections(id) ON DELETE CASCADE,
  thread_id VARCHAR(255),
  replied_to_provider_message_id VARCHAR(255) NOT NULL,
  sent_provider_message_id VARCHAR(255),
  recipient_email VARCHAR(320) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  body TEXT NOT NULL,
  ai_prompt TEXT,
  ai_generated_draft TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'sent',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfq_email_replies_user_sent_at
  ON rfq_email_replies (user_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_rfq_email_replies_detection
  ON rfq_email_replies (detection_id, sent_at DESC);
