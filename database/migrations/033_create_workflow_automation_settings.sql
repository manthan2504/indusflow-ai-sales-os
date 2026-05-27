CREATE TABLE IF NOT EXISTS workflow_automation_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  quote_followup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quote_followup_days INTEGER NOT NULL DEFAULT 2,
  rfq_deadline_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  rfq_deadline_alert_hours INTEGER NOT NULL DEFAULT 48,
  quotation_expiry_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quotation_expiry_reminder_days INTEGER NOT NULL DEFAULT 3,
  manager_approval_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  manager_approval_threshold NUMERIC(15,2) NOT NULL DEFAULT 100000,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workflow_automation_settings (id)
VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;
