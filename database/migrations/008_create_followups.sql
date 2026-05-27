DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'followup_type') THEN
    CREATE TYPE followup_type AS ENUM (
      'call',
      'email',
      'whatsapp',
      'meeting',
      'send_quote',
      'send_document',
      'site_visit',
      'other'
    );
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'followup_status') THEN
    CREATE TYPE followup_status AS ENUM ('pending', 'completed', 'rescheduled', 'cancelled');
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'followup_priority') THEN
    CREATE TYPE followup_priority AS ENUM ('low', 'medium', 'high', 'urgent');
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id),
  assigned_to UUID NOT NULL REFERENCES users(id),
  type followup_type NOT NULL DEFAULT 'call',
  title VARCHAR(255) NOT NULL,
  description TEXT,
  status followup_status NOT NULL DEFAULT 'pending',
  priority followup_priority NOT NULL DEFAULT 'medium',
  due_date DATE NOT NULL,
  completed_at TIMESTAMPTZ,
  outcome TEXT,
  note_id UUID,
  rescheduled_from DATE,
  reschedule_count SMALLINT NOT NULL DEFAULT 0,
  reminder_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_followups_set_updated_at ON followups;
CREATE TRIGGER trg_followups_set_updated_at
BEFORE UPDATE ON followups
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_followups_lead_id ON followups(lead_id);
CREATE INDEX IF NOT EXISTS idx_followups_assigned_to ON followups(assigned_to);
CREATE INDEX IF NOT EXISTS idx_followups_assigned_status_due ON followups(assigned_to, status, due_date);
CREATE INDEX IF NOT EXISTS idx_followups_created_by ON followups(created_by);

ALTER TABLE notes
ADD COLUMN IF NOT EXISTS followup_id UUID;