CREATE TABLE IF NOT EXISTS ai_outputs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  feature_type VARCHAR(30) NOT NULL,
  output_text TEXT NOT NULL,
  input_hash VARCHAR(64),
  model_used VARCHAR(50),
  tokens_used INTEGER,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_outputs_lead_feature UNIQUE (lead_id, feature_type)
);

CREATE INDEX IF NOT EXISTS idx_ai_outputs_lead_id ON ai_outputs(lead_id);
