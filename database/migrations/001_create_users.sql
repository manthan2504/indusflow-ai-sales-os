-- Initial users table for authentication and authorization.
-- Requires PostgreSQL 13+ (gen_random_uuid). For PG12, enable pgcrypto and use gen_random_uuid from that extension.

CREATE TYPE user_role AS ENUM ('admin', 'sales_rep', 'manager');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(320) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role user_role NOT NULL DEFAULT 'sales_rep',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users (email);
