CREATE TABLE IF NOT EXISTS rfq_vendor_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id UUID NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  confidence_label VARCHAR(20),
  match_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  missing_info TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  recommended_products TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  risk_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ai_summary TEXT,
  source_used VARCHAR(50),
  status VARCHAR(30) NOT NULL DEFAULT 'suggested',
  user_note TEXT,
  rfq_summary TEXT,
  requirements_detected JSONB NOT NULL DEFAULT '{}'::jsonb,
  generation_method VARCHAR(30) NOT NULL DEFAULT 'deterministic',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rfq_vendor_recommendations_rfq_vendor UNIQUE (rfq_id, vendor_id),
  CONSTRAINT chk_rfq_vendor_recommendations_status CHECK (status IN ('suggested', 'shortlisted', 'ignored'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_vendor_recommendations_rfq
  ON rfq_vendor_recommendations(rfq_id, score DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rfq_vendor_recommendations_vendor
  ON rfq_vendor_recommendations(vendor_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_rfq_vendor_recommendations_set_updated_at ON rfq_vendor_recommendations;
CREATE TRIGGER trg_rfq_vendor_recommendations_set_updated_at
BEFORE UPDATE ON rfq_vendor_recommendations
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
