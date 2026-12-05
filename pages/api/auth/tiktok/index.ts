import { randomBytes } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getTikTokConfig, makeAuthorizationUrl, signOAuthState, stateCookieHeader, type TikTokSession, type TikTokIntent } from '../../../../backend/src/services/tiktok-oauth';

type RequestWithSession = NextApiRequest & { session?: TikTokSession };

export default function handler(req: RequestWithSession, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  const config = getTikTokConfig();
  if (!config) return res.redirect(302, '/?tiktok=not-configured');

  const requestedIntent = Array.isArray(req.query.intent) ? req.query.intent[0] : req.query.intent;
  const intent: TikTokIntent = requestedIntent === 'link' ? 'link' : 'login';
  if (intent === 'link' && !req.session?.user?.id) return res.redirect(302, '/?tiktok=sign-in-to-link');

  const state = randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie', stateCookieHeader(signOAuthState(state, intent)));
  return res.redirect(302, makeAuthorizationUrl(config.clientKey, config.redirectUri, state, config.scopes));
}
