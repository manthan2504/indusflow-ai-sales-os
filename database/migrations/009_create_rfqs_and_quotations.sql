DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rfq_status') THEN
    CREATE TYPE rfq_status AS ENUM ('received', 'under_review', 'quoted', 'negotiation', 'won', 'lost', 'cancelled');
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'quotation_status') THEN
    CREATE TYPE quotation_status AS ENUM ('draft', 'sent', 'acknowledged', 'under_negotiation', 'accepted', 'rejected', 'expired', 'superseded');
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS rfqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES users(id),
  rfq_number VARCHAR(100),
  title VARCHAR(255) NOT NULL,
  status rfq_status NOT NULL DEFAULT 'received',
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  submission_deadline DATE,
  delivery_required_by DATE,
  delivery_location VARCHAR(255),
  scope_description TEXT,
  total_estimated_value NUMERIC(15,2),
  currency CHAR(3) DEFAULT 'INR',
  lost_reason VARCHAR(255),
  po_number VARCHAR(100),
  po_date DATE,
  po_value NUMERIC(15,2),
  rfq_document_ref TEXT,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_rfqs_set_updated_at ON rfqs;
CREATE TRIGGER trg_rfqs_set_updated_at
BEFORE UPDATE ON rfqs
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS quote_number_sequences (
  year INTEGER PRIMARY KEY,
  last_number INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION get_next_quote_number()
RETURNS VARCHAR(50)
AS $$
DECLARE
  current_year INTEGER;
  next_number INTEGER;
BEGIN
  current_year := EXTRACT(YEAR FROM NOW())::INTEGER;

  INSERT INTO quote_number_sequences (year, last_number)
  VALUES (current_year, 1)
  ON CONFLICT (year)
  DO UPDATE SET last_number = quote_number_sequences.last_number + 1
  RETURNING last_number INTO next_number;

  RETURN 'ENCON-' || current_year::TEXT || '-' || LPAD(next_number::TEXT, 5, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id UUID NOT NULL REFERENCES rfqs(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES users(id),
  quote_number VARCHAR(50) NOT NULL UNIQUE,
  version SMALLINT NOT NULL DEFAULT 1,
  revision_note TEXT,
  status quotation_status NOT NULL DEFAULT 'draft',
  valid_until DATE NOT NULL,
  payment_terms VARCHAR(255),
  delivery_terms VARCHAR(100),
  delivery_weeks SMALLINT,
  notes TEXT,
  subtotal NUMERIC(15,2),
  discount_pct NUMERIC(5,2),
  discount_amount NUMERIC(15,2),
  tax_pct NUMERIC(5,2) DEFAULT 18,
  tax_amount NUMERIC(15,2),
  total_amount NUMERIC(15,2),
  sent_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  attachments JSONB,
  sent_to_email VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_quotations_set_updated_at ON quotations;
CREATE TRIGGER trg_quotations_set_updated_at
BEFORE UPDATE ON quotations
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS quotation_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  line_number SMALLINT NOT NULL,
  description TEXT NOT NULL,
  part_number VARCHAR(100),
  quantity NUMERIC(12,3) NOT NULL,
  unit VARCHAR(50),
  unit_price NUMERIC(15,2) NOT NULL,
  discount_pct NUMERIC(5,2),
  line_total NUMERIC(15,2) NOT NULL,
  hsn_code VARCHAR(20),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_quotation_line_items_quotation_id_line_number UNIQUE (quotation_id, line_number)
);

CREATE INDEX IF NOT EXISTS idx_rfqs_lead_id ON rfqs(lead_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_status ON rfqs(status);
CREATE INDEX IF NOT EXISTS idx_rfqs_submission_deadline
  ON rfqs(submission_deadline)
  WHERE status NOT IN ('won', 'lost', 'cancelled');

CREATE INDEX IF NOT EXISTS idx_quotations_rfq_id ON quotations(rfq_id);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status);
CREATE INDEX IF NOT EXISTS idx_quotations_valid_until
  ON quotations(valid_until)
  WHERE status NOT IN ('accepted', 'rejected', 'superseded');

CREATE INDEX IF NOT EXISTS idx_line_items_quotation_id ON quotation_line_items(quotation_id);
