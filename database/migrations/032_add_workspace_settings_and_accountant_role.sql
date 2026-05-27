DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'user_role' AND e.enumlabel = 'accountant'
  ) THEN
    ALTER TYPE user_role ADD VALUE 'accountant';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS workspace_profile (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  company_name VARCHAR(255),
  company_email VARCHAR(320),
  company_phone VARCHAR(50),
  accounts_email VARCHAR(320),
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO workspace_profile (id)
VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS workspace_access_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(320) NOT NULL,
  role user_role NOT NULL DEFAULT 'sales_rep',
  designation VARCHAR(255),
  phone VARCHAR(50),
  can_login BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  registered_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_access_users_email_lower
  ON workspace_access_users (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_workspace_access_users_registered_user_id
  ON workspace_access_users (registered_user_id);

INSERT INTO workspace_access_users (
  full_name,
  email,
  role,
  can_login,
  is_active,
  registered_user_id,
  created_by,
  updated_by
)
SELECT
  u.full_name,
  u.email,
  u.role,
  TRUE,
  TRUE,
  u.id,
  u.id,
  u.id
FROM users u
WHERE NOT EXISTS (
  SELECT 1
  FROM workspace_access_users wau
  WHERE LOWER(wau.email) = LOWER(u.email)
);
