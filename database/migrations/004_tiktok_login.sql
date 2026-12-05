CREATE TABLE IF NOT EXISTS tiktok_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  open_id text NOT NULL UNIQUE,
  display_name text NOT NULL,
  avatar_url text,
  access_token_encrypted text NOT NULL,
  refresh_token_encrypted text NOT NULL,
  granted_scopes text[] NOT NULL DEFAULT '{}',
  access_token_expires_at timestamptz NOT NULL,
  refresh_token_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tiktok_accounts_user_idx ON tiktok_accounts(user_id);
