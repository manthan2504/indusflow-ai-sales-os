CREATE TABLE IF NOT EXISTS zoho_mail_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(50) NOT NULL DEFAULT 'zoho_mail',
  zoho_account_id VARCHAR(255),
  access_token_encrypted TEXT NOT NULL,
  refresh_token_encrypted TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  scope TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_zoho_mail_connections_set_updated_at ON zoho_mail_connections;
CREATE TRIGGER trg_zoho_mail_connections_set_updated_at
BEFORE UPDATE ON zoho_mail_connections
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS rfq_email_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(50) NOT NULL DEFAULT 'zoho_mail',
  provider_message_id VARCHAR(255) NOT NULL,
  folder_id VARCHAR(255),
  sender_name VARCHAR(255),
  sender_email VARCHAR(255),
  sender_domain VARCHAR(255),
  matched_company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  matched_contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL,
  subject TEXT,
  snippet TEXT,
  received_at TIMESTAMPTZ,
  detected_keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  confidence_score INTEGER NOT NULL DEFAULT 0,
  confidence_label VARCHAR(20) NOT NULL DEFAULT 'low',
  has_attachments BOOLEAN NOT NULL DEFAULT FALSE,
  attachment_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'detected',
  created_lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  created_rfq_id UUID REFERENCES rfqs(id) ON DELETE SET NULL,
  ignored_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rfq_email_detections_user_provider_msg UNIQUE(user_id, provider, provider_message_id),
  CONSTRAINT chk_rfq_email_detections_status CHECK (status IN ('detected', 'converted', 'ignored', 'linked'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_email_detections_user_status ON rfq_email_detections(user_id, status, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_rfq_email_detections_sender_domain ON rfq_email_detections(sender_domain);

DROP TRIGGER IF EXISTS trg_rfq_email_detections_set_updated_at ON rfq_email_detections;
CREATE TRIGGER trg_rfq_email_detections_set_updated_at
BEFORE UPDATE ON rfq_email_detections
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
