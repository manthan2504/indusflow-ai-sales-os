CREATE TABLE IF NOT EXISTS workspace_document_preferences (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  quotation_validity_days INTEGER NOT NULL DEFAULT 30,
  default_gst_treatment VARCHAR(100) NOT NULL DEFAULT 'Registered Business - Regular',
  default_payment_terms VARCHAR(255),
  default_delivery_terms VARCHAR(255),
  default_delivery_weeks INTEGER,
  default_subject_prefix VARCHAR(255),
  default_customer_note TEXT,
  default_commercial_notes TEXT,
  default_terms_and_conditions TEXT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workspace_document_preferences (
  id,
  quotation_validity_days,
  default_gst_treatment,
  default_payment_terms,
  default_delivery_terms,
  default_delivery_weeks,
  default_subject_prefix,
  default_terms_and_conditions
)
VALUES (
  TRUE,
  30,
  'Registered Business - Regular',
  'As mutually agreed in the purchase order.',
  'Ex-works / freight extra as applicable',
  4,
  'Quotation for',
  '1. Validity - 30 days from date of quotation.' || E'\n' ||
  '2. Delivery - To be confirmed at order stage based on final scope.' || E'\n' ||
  '3. Payment - As mutually agreed in the purchase order.' || E'\n' ||
  '4. Freight - Extra as applicable.'
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS workspace_document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  document_type VARCHAR(30) NOT NULL DEFAULT 'quotation',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  subject TEXT,
  customer_note TEXT,
  commercial_notes TEXT,
  terms_and_conditions TEXT,
  payment_terms VARCHAR(255),
  delivery_terms VARCHAR(255),
  delivery_weeks INTEGER,
  shipping_charges NUMERIC(15,2) NOT NULL DEFAULT 0,
  adjustment_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  tds_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  tcs_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_document_templates_active
  ON workspace_document_templates (is_active, document_type, created_at DESC);
