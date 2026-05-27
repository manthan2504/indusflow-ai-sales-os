CREATE INDEX idx_companies_created_by ON companies(created_by);

CREATE INDEX idx_leads_company_id ON leads(company_id);
CREATE INDEX idx_leads_owner_id ON leads(owner_id);
CREATE INDEX idx_leads_owner_status ON leads(owner_id, status);
CREATE INDEX idx_leads_expected_close_active
  ON leads(expected_close_date)
  WHERE status NOT IN ('won', 'lost');

CREATE INDEX idx_lead_stage_history_lead_changed_at
  ON lead_stage_history(lead_id, changed_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_companies_set_updated_at
BEFORE UPDATE ON companies
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_leads_set_updated_at
BEFORE UPDATE ON leads
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
