CREATE TYPE lead_status AS ENUM (
  'new',
  'qualified',
  'proposal_sent',
  'negotiation',
  'won',
  'lost'
);

CREATE TYPE lead_priority AS ENUM (
  'low',
  'medium',
  'high'
);

CREATE TYPE lead_source AS ENUM (
  'inbound',
  'referral',
  'whatsapp',
  'cold_outreach',
  'event',
  'other'
);
