DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'note_type') THEN
    CREATE TYPE note_type AS ENUM (
      'call',
      'meeting',
      'whatsapp',
      'rfq',
      'followup',
      'objection',
      'general'
    );
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  note_type note_type NOT NULL DEFAULT 'general',
  body TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  contact_name VARCHAR(255),
  interaction_date DATE,
  ai_summary TEXT,
  sentiment VARCHAR(20),
  followup_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notes_body_not_empty_chk CHECK (LENGTH(BTRIM(body)) > 0)
);

DROP TRIGGER IF EXISTS trg_notes_set_updated_at ON notes;
CREATE TRIGGER trg_notes_set_updated_at
BEFORE UPDATE ON notes
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_notes_lead_id ON notes(lead_id);
CREATE INDEX IF NOT EXISTS idx_notes_created_by ON notes(created_by);
CREATE INDEX IF NOT EXISTS idx_notes_lead_created_at_desc ON notes(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_body_fts ON notes USING GIN (to_tsvector('english', body));
