ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check CHECK (role IN ('user','moderator','admin','superadmin'));

CREATE TABLE IF NOT EXISTS platform_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  identifier varchar(64) NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('tiktok','instagram','facebook')),
  service_url text NOT NULL,
  integration_type text NOT NULL DEFAULT 'official_api',
  active boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 100 CHECK (priority BETWEEN 1 AND 10000),
  request_limit integer NOT NULL DEFAULT 60 CHECK (request_limit BETWEEN 1 AND 100000),
  secret_env_key varchar(100),
  connection_status text NOT NULL DEFAULT 'pending' CHECK (connection_status IN ('pending','connected','error','disabled')),
  last_checked_at timestamptz,
  response_time_ms integer,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (service_url LIKE 'https://%'),
  CHECK (secret_env_key IS NULL OR secret_env_key ~ '^[A-Z][A-Z0-9_]{2,99}$')
);
CREATE INDEX IF NOT EXISTS platform_providers_platform_active_idx ON platform_providers(platform,active,priority);

CREATE TABLE IF NOT EXISTS role_permissions (
  role text NOT NULL CHECK (role IN ('user','moderator','admin','superadmin')),
  permission text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(role,permission)
);
INSERT INTO role_permissions(role,permission) VALUES
 ('superadmin','users.read'),('superadmin','users.manage'),('superadmin','roles.manage'),('superadmin','providers.manage'),('superadmin','analytics.read'),('superadmin','audit.read'),('superadmin','security.manage'),('superadmin','settings.manage'),('superadmin','reports.read'),('superadmin','media.moderate'),
 ('admin','users.read'),('admin','users.manage'),('admin','providers.manage'),('admin','analytics.read'),('admin','audit.read'),('admin','settings.manage'),('admin','reports.read'),('admin','media.moderate'),
 ('moderator','reports.read'),('moderator','media.moderate'),
 ('user','profile.read'),('user','profile.update'),('user','history.read'),('user','links.validate')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS account_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_tokens_user_purpose_idx ON account_tokens(user_id,purpose,expires_at);
