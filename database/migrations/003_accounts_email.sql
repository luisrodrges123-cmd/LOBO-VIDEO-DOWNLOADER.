ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('pending','active','blocked','deleted','deletion_requested'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name text NOT NULL DEFAULT 'Usuario';
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_totp_encrypted text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_totp_pending_encrypted text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_totp_enabled_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
UPDATE users SET full_name=username WHERE full_name='Usuario';
CREATE TABLE IF NOT EXISTS user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title varchar(140) NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx ON user_notifications(user_id,read_at,created_at DESC);
CREATE TABLE IF NOT EXISTS user_notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  security_emails boolean NOT NULL DEFAULT true,
  product_emails boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
