import type { NextApiRequest, NextApiResponse } from 'next';
import { revokeTikTokAccount, type TikTokSession } from '../../../../backend/src/services/tiktok-oauth';

type RequestWithSession = NextApiRequest & { session?: TikTokSession };
export const config = { api: { bodyParser: false } };

export default async function handler(req: RequestWithSession, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  const origin = req.headers.origin;
  if (origin && origin !== process.env.APP_ORIGIN) return res.status(403).json({ error: 'Origen no permitido.' });
  const userId = req.session?.user?.id;
  if (!userId) return res.status(401).json({ error: 'Inicia sesión para desconectar TikTok.' });
  try {
    const result = await revokeTikTokAccount(userId);
    return res.status(200).json({ ok: true, revoked: result.revoked, message: result.revoked
      ? 'TikTok se desconectó de VIDEOGO y se revocó el acceso.'
      : 'TikTok se desconectó de VIDEOGO. Si quieres, revoca también el acceso desde la configuración de TikTok.' });
  } catch {
    return res.status(503).json({ error: 'No se pudo desconectar TikTok. Intenta de nuevo.' });
  }
}
