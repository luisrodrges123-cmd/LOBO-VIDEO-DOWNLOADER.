CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username varchar(32) NOT NULL UNIQUE,
 email citext NOT NULL UNIQUE, password_hash text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
 daily_limit integer NOT NULL DEFAULT 10 CHECK (daily_limit BETWEEN 0 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_status text NOT NULL DEFAULT 'free';
ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_until timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_override_status text NOT NULL DEFAULT 'none';
ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_override_until timestamptz;
CREATE TABLE IF NOT EXISTS billing_events (event_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS media_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 object_key text NOT NULL UNIQUE, original_name text NOT NULL, mime_type text NOT NULL,
 size_bytes bigint NOT NULL, visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_assets_public_idx ON media_assets(status,visibility,created_at DESC);
CREATE INDEX IF NOT EXISTS media_assets_user_idx ON media_assets(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS media_downloads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_downloads_quota_idx ON media_downloads(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS movies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL UNIQUE REFERENCES media_assets(id) ON DELETE CASCADE,
 title varchar(140) NOT NULL, synopsis text NOT NULL DEFAULT '', genre varchar(60) NOT NULL DEFAULT 'General',
 release_year integer, poster_url text, premium_only boolean NOT NULL DEFAULT true,
 published boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS movies_catalog_idx ON movies(published,created_at DESC);
CREATE TABLE IF NOT EXISTS user_roles (user_id uuid REFERENCES users(id) ON DELETE CASCADE, role text NOT NULL CHECK(role IN ('user','admin')), PRIMARY KEY(user_id,role));
CREATE TABLE IF NOT EXISTS user_sessions (sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS user_sessions_expire_idx ON user_sessions(expire);
CREATE TABLE IF NOT EXISTS download_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE SET NULL, url text NOT NULL, platform text NOT NULL, status text NOT NULL CHECK(status IN ('validated','unsupported','rejected','failed')), detail text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS download_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid REFERENCES download_jobs(id) ON DELETE SET NULL, user_id uuid REFERENCES users(id) ON DELETE SET NULL, action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS platform_integrations (platform text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false, integration_type text NOT NULL DEFAULT 'none', config jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS system_settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS announcements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, body text NOT NULL, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS app_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version_name text NOT NULL, version_code integer NOT NULL, minimum_version_code integer NOT NULL DEFAULT 1, release_notes text NOT NULL DEFAULT '', download_url text, published boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(version_code));
CREATE TABLE IF NOT EXISTS maintenance_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enabled boolean NOT NULL, message text NOT NULL, actor_id uuid REFERENCES users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES users(id) ON DELETE SET NULL, event text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, ip_hash text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS password_reset_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
INSERT INTO system_settings(key,value) VALUES ('maintenance', '{"enabled":false,"message":"Servicio temporalmente en mantenimiento."}'), ('platform', '{"name":"LOBO VIDEO DOWNLOADER","dailyLimit":10,"platforms":{"youtube":true,"tiktok":true,"facebook":true,"instagram":true}}') ON CONFLICT(key) DO NOTHING;
INSERT INTO platform_integrations(platform,enabled) VALUES ('youtube',false),('tiktok',false),('facebook',false),('instagram',false) ON CONFLICT(platform) DO NOTHING;
