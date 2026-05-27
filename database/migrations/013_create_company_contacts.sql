CREATE TABLE IF NOT EXISTS company_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  designation VARCHAR(150),
  department VARCHAR(100),
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  alternate_phone VARCHAR(30),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_contacts_company_email
  ON company_contacts (company_id, LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_contacts_primary_per_company
  ON company_contacts (company_id)
  WHERE is_primary = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_company_contacts_company_id ON company_contacts(company_id);
CREATE INDEX IF NOT EXISTS idx_company_contacts_email ON company_contacts(email);
CREATE INDEX IF NOT EXISTS idx_company_contacts_is_primary ON company_contacts(is_primary);
CREATE INDEX IF NOT EXISTS idx_company_contacts_is_active ON company_contacts(is_active);

DROP TRIGGER IF EXISTS trg_company_contacts_set_updated_at ON company_contacts;
CREATE TRIGGER trg_company_contacts_set_updated_at
BEFORE UPDATE ON company_contacts
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL;

ALTER TABLE rfqs
  ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES company_contacts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_contact_id ON leads(contact_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_contact_id ON rfqs(contact_id);
