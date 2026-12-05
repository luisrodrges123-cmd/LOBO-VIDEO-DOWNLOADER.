import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { pool } from '../db/pool.js';

export const TIKTOK_STATE_COOKIE = 'lobo.tiktok.state';
const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const USER_INFO_URL = 'https://open.tiktokapis.com/v2/user/info/';
const REVOKE_URL = 'https://open.tiktokapis.com/v2/oauth/revoke/';
const STATE_TTL_SECONDS = 600;

export type TikTokIntent = 'login' | 'link';
export type TikTokTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  open_id: string;
  scope?: string;
  token_type?: string;
};
export type TikTokProfile = { openId: string; displayName: string; avatarUrl: string | null };

export type SessionUser = {
  id: string;
  username: string;
  full_name: string;
  email: string;
  status: string;
  created_at: string;
  roles: string[];
};

export type TikTokSession = {
  user?: SessionUser;
  pending2FA?: { userId: string; expiresAt: number };
  regenerate?: (callback: (error?: Error) => void) => void;
  save?: (callback: (error?: Error) => void) => void;
};

export function getTikTokConfig() {
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  const redirectUri = process.env.TIKTOK_REDIRECT_URI?.trim();
  if (!clientKey || !clientSecret || !redirectUri) return null;
  let parsed: URL;
  try { parsed = new URL(redirectUri); } catch { return null; }
  if (parsed.username || parsed.password || parsed.hash || parsed.search || parsed.pathname !== '/api/auth/tiktok/callback') return null;
  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') return null;
  return {
    clientKey,
    clientSecret,
    redirectUri,
    scopes: process.env.TIKTOK_VIDEO_LIST_APPROVED === 'true'
      ? ['user.info.basic', 'video.list']
      : ['user.info.basic'],
  };
}

function signingKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('OAuth state signing is not configured.');
  return createHash('sha256').update(`videogo:tiktok:state:${secret}`).digest();
}

function tokenKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('Token encryption is not configured.');
  return createHash('sha256').update(`videogo:tiktok:tokens:${secret}`).digest();
}

export function signOAuthState(state: string, intent: TikTokIntent) {
  const payload = `${state}.${intent}`;
  const signature = createHmac('sha256', signingKey()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyOAuthState(cookieValue: string | undefined, returnedState: string | undefined): TikTokIntent | null {
  if (!cookieValue || !returnedState) return null;
  const [state, intent, signature, extra] = cookieValue.split('.');
  if (extra || !state || !signature || (intent !== 'login' && intent !== 'link')) return null;
  const supplied = Buffer.from(signature, 'base64url');
  const expected = createHmac('sha256', signingKey()).update(`${state}.${intent}`).digest();
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  return state === returnedState ? intent : null;
}

export function makeAuthorizationUrl(clientKey: string, redirectUri: string, state: string, scopes: string[]) {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_key: clientKey,
    response_type: 'code',
    scope: scopes.join(','),
    redirect_uri: redirectUri,
    state,
  }).toString();
  return url.toString();
}

export function stateCookieHeader(value: string, clear = false) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const expiry = clear ? '; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT' : `; Max-Age=${STATE_TTL_SECONDS}`;
  return `${TIKTOK_STATE_COOKIE}=${clear ? '' : encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${secure}${expiry}`;
}

export function readCookie(header: string | undefined, name: string) {
  for (const entry of (header || '').split(';')) {
    const index = entry.indexOf('=');
    if (index < 0) continue;
    if (entry.slice(0, index).trim() !== name) continue;
    try { return decodeURIComponent(entry.slice(index + 1).trim()); } catch { return undefined; }
  }
  return undefined;
}

export function encryptTikTokToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptTikTokToken(encrypted: string) {
  const [ivText, tagText, ciphertextText] = encrypted.split('.');
  if (!ivText || !tagText || !ciphertextText) throw new Error('Stored TikTok token is invalid.');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
}

function expiry(seconds: unknown) {
  const duration = Number(seconds);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 366 * 24 * 60 * 60) throw new Error('TikTok returned an invalid token lifetime.');
  return new Date(Date.now() + duration * 1000);
}

function scopesFrom(value: unknown) {
  return typeof value === 'string' ? value.split(',').map(scope => scope.trim()).filter(Boolean) : [];
}

async function fetchJson(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  const body = await response.json().catch(() => null) as Record<string, any> | null;
  const providerCode = typeof body?.error === 'object' && body.error ? String(body.error.code || '') : '';
  const providerError = typeof body?.error === 'string' && body.error !== '' && body.error !== 'ok';
  if (!response.ok || !body || providerError || providerCode && providerCode !== 'ok' && providerCode !== 'success' || body.error_code && body.error_code !== 0) throw new Error('TikTok request failed.');
  return body;
}

export async function exchangeAuthorizationCode(code: string, config: NonNullable<ReturnType<typeof getTikTokConfig>>) {
  const body = new URLSearchParams({
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: config.redirectUri,
  });
  const result = await fetchJson(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body });
  const token = result as TikTokTokenResponse;
  if (!token.access_token || !token.refresh_token || !token.open_id) throw new Error('TikTok token response is incomplete.');
  expiry(token.expires_in);
  expiry(token.refresh_expires_in);
  return token;
}

export async function fetchTikTokProfile(accessToken: string): Promise<TikTokProfile> {
  const url = new URL(USER_INFO_URL);
  url.searchParams.set('fields', 'open_id,display_name,avatar_url');
  const result = await fetchJson(url.toString(), { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } });
  const user = result.data?.user;
  if (!user?.open_id || typeof user.display_name !== 'string') throw new Error('TikTok profile response is incomplete.');
  const avatarUrl = typeof user.avatar_url === 'string' ? user.avatar_url.slice(0, 2048) : null;
  if (avatarUrl) {
    try { if (new URL(avatarUrl).protocol !== 'https:') throw new Error('Invalid avatar URL.'); }
    catch { return { openId: String(user.open_id), displayName: user.display_name.slice(0, 100), avatarUrl: null }; }
  }
  return { openId: String(user.open_id), displayName: user.display_name.slice(0, 100), avatarUrl };
}

export async function saveTikTokAccount(userId: string, profile: TikTokProfile, token: TikTokTokenResponse) {
  const result = await pool.query(
    `INSERT INTO tiktok_accounts(user_id,open_id,display_name,avatar_url,access_token_encrypted,refresh_token_encrypted,granted_scopes,access_token_expires_at,refresh_token_expires_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT(user_id) DO UPDATE SET open_id=EXCLUDED.open_id,display_name=EXCLUDED.display_name,avatar_url=EXCLUDED.avatar_url,
       access_token_encrypted=EXCLUDED.access_token_encrypted,refresh_token_encrypted=EXCLUDED.refresh_token_encrypted,
       granted_scopes=EXCLUDED.granted_scopes,access_token_expires_at=EXCLUDED.access_token_expires_at,
       refresh_token_expires_at=EXCLUDED.refresh_token_expires_at,updated_at=now()
     WHERE tiktok_accounts.open_id=EXCLUDED.open_id
     RETURNING user_id`,
    [userId, profile.openId, profile.displayName, profile.avatarUrl, encryptTikTokToken(token.access_token), encryptTikTokToken(token.refresh_token), scopesFrom(token.scope), expiry(token.expires_in), expiry(token.refresh_expires_in)],
  );
  if (!result.rowCount) throw new Error('TikTok account is already linked to another VIDEOGO account.');
}

export async function getTikTokAccountStatus(userId: string) {
  const found = await pool.query(
    'SELECT display_name,avatar_url,granted_scopes,access_token_encrypted,refresh_token_encrypted,access_token_expires_at,refresh_token_expires_at FROM tiktok_accounts WHERE user_id=$1',
    [userId],
  );
  if (!found.rowCount) return { connected: false as const };
  const row = found.rows[0];
  let needsReconnect = new Date(row.refresh_token_expires_at).getTime() <= Date.now();
  if (!needsReconnect && new Date(row.access_token_expires_at).getTime() <= Date.now() + 5 * 60 * 1000) {
    const config = getTikTokConfig();
    if (!config) needsReconnect = true;
    else {
      try {
        const refreshToken = decryptTikTokToken(row.refresh_token_encrypted);
        const body = new URLSearchParams({ client_key: config.clientKey, client_secret: config.clientSecret, grant_type: 'refresh_token', refresh_token: refreshToken });
        const refreshed = await fetchJson(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }) as TikTokTokenResponse;
        if (!refreshed.access_token || !refreshed.refresh_token) throw new Error('TikTok refresh response is incomplete.');
        await pool.query(
          'UPDATE tiktok_accounts SET access_token_encrypted=$1,refresh_token_encrypted=$2,granted_scopes=$3,access_token_expires_at=$4,refresh_token_expires_at=$5,updated_at=now() WHERE user_id=$6',
          [encryptTikTokToken(refreshed.access_token), encryptTikTokToken(refreshed.refresh_token), scopesFrom(refreshed.scope), expiry(refreshed.expires_in), expiry(refreshed.refresh_expires_in), userId],
        );
      } catch { needsReconnect = true; }
    }
  }
  return { connected: true as const, displayName: row.display_name, avatarUrl: row.avatar_url, scopes: row.granted_scopes as string[], needsReconnect };
}

export async function revokeTikTokAccount(userId: string) {
  const found = await pool.query('SELECT access_token_encrypted FROM tiktok_accounts WHERE user_id=$1', [userId]);
  if (!found.rowCount) return { connected: false, revoked: true };
  const config = getTikTokConfig();
  let revoked = false;
  if (config) {
    try {
      const body = new URLSearchParams({ client_key: config.clientKey, client_secret: config.clientSecret, token: decryptTikTokToken(found.rows[0].access_token_encrypted) });
      await fetchJson(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body });
      revoked = true;
    } catch { /* Local disconnect still removes the stored credentials. */ }
  }
  await pool.query('DELETE FROM tiktok_accounts WHERE user_id=$1', [userId]);
  return { connected: true, revoked };
}

export function scopesFromToken(value: unknown) {
  return scopesFrom(value);
}
