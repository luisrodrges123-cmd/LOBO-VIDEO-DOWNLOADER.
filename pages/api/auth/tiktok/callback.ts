import type { NextApiRequest, NextApiResponse } from 'next';
import { pool } from '../../../../backend/src/db/pool.js';
import {
  exchangeAuthorizationCode,
  fetchTikTokProfile,
  getTikTokConfig,
  readCookie,
  saveTikTokAccount,
  stateCookieHeader,
  TIKTOK_STATE_COOKIE,
  verifyOAuthState,
  type SessionUser,
  type TikTokSession,
} from '../../../../backend/src/services/tiktok-oauth';

type RequestWithSession = NextApiRequest & { session?: TikTokSession };
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
const redirect = (res: NextApiResponse, result: string) => res.redirect(302, `/?tiktok=${encodeURIComponent(result)}`);
const sessionCall = (session: TikTokSession, method: 'regenerate' | 'save') => new Promise<void>((resolve, reject) => {
  const callback = (error?: Error) => error ? reject(error) : resolve();
  if (method === 'regenerate') session.regenerate?.(callback);
  else session.save?.(callback);
});

export default async function handler(req: RequestWithSession, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', stateCookieHeader('', true));
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  const intent = verifyOAuthState(readCookie(req.headers.cookie, TIKTOK_STATE_COOKIE), one(req.query.state));
  if (!intent) return redirect(res, 'state-error');
  if (one(req.query.error)) return redirect(res, 'denied');

  const config = getTikTokConfig();
  const code = one(req.query.code);
  if (!config || !code || code.length > 4096) return redirect(res, 'authorization-error');
  if (intent === 'link' && !req.session?.user?.id) return redirect(res, 'session-expired');

  try {
    const token = await exchangeAuthorizationCode(code, config);
    const profile = await fetchTikTokProfile(token.access_token);
    if (profile.openId !== token.open_id) return redirect(res, 'authorization-error');

    if (intent === 'link') {
      const userId = req.session!.user!.id;
      const existing = await pool.query('SELECT user_id,open_id FROM tiktok_accounts WHERE open_id=$1 OR user_id=$2', [profile.openId, userId]);
      if (existing.rows.some((row: { user_id: string; open_id: string }) => row.user_id !== userId || row.open_id !== profile.openId)) return redirect(res, 'already-linked');
      await saveTikTokAccount(userId, profile, token);
      return redirect(res, 'connected');
    }

    const linked = await pool.query(
      `SELECT u.id,u.username,u.full_name,u.email,u.status,u.created_at,u.admin_totp_enabled_at,
              COALESCE(array_agg(ur.role) FILTER (WHERE ur.role IS NOT NULL),'{}') AS roles
       FROM tiktok_accounts ta JOIN users u ON u.id=ta.user_id
       LEFT JOIN user_roles ur ON ur.user_id=u.id
       WHERE ta.open_id=$1 GROUP BY u.id`,
      [profile.openId],
    );
    const user = linked.rows[0];
    if (!user) return redirect(res, 'not-linked');
    if (user.status !== 'active') return redirect(res, 'account-unavailable');

    await saveTikTokAccount(user.id, profile, token);
    await pool.query('UPDATE users SET last_login_at=now() WHERE id=$1', [user.id]);
    const currentSession = req.session;
    if (!currentSession?.regenerate || !currentSession.save) return redirect(res, 'session-error');
    await sessionCall(currentSession, 'regenerate');
    const activeSession = req.session!;
    if (user.admin_totp_enabled_at && user.roles.some((role: string) => ['admin', 'superadmin'].includes(role))) {
      activeSession.pending2FA = { userId: user.id, expiresAt: Date.now() + 5 * 60 * 1000 };
      await sessionCall(activeSession, 'save');
      return redirect(res, 'admin-2fa');
    }
    const sessionUser: SessionUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      status: user.status,
      created_at: user.created_at,
      roles: user.roles,
    };
    activeSession.user = sessionUser;
    await sessionCall(activeSession, 'save');
    return redirect(res, 'signed-in');
  } catch {
    return redirect(res, 'authorization-error');
  }
}
