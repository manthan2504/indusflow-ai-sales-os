CREATE TABLE IF NOT EXISTS dismissed_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_key VARCHAR(100) NOT NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dismissed_notifications_user_key_unique UNIQUE (user_id, notification_key)
);

CREATE INDEX IF NOT EXISTS idx_dismissed_notifications_user_id
  ON dismissed_notifications(user_id);