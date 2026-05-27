CREATE TYPE document_category AS ENUM (
  'rfq_document',
  'technical_spec',
  'drawing',
  'certificate',
  'datasheet',
  'purchase_order',
  'contract',
  'photo',
  'other'
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(20) NOT NULL,
  entity_id UUID NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  file_name VARCHAR(255) NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size >= 0),
  category document_category NOT NULL DEFAULT 'other',
  description TEXT,
  extracted_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT documents_entity_type_check CHECK (entity_type IN ('company', 'lead', 'rfq', 'quotation'))
);

CREATE INDEX idx_documents_entity ON documents (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_documents_uploaded_by ON documents (uploaded_by);
