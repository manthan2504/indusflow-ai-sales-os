ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS company_domain VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_companies_company_domain
  ON companies (LOWER(company_domain))
  WHERE company_domain IS NOT NULL;
