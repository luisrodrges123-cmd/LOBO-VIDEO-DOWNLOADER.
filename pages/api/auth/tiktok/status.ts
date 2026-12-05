import type { NextApiRequest, NextApiResponse } from 'next';
import { getTikTokAccountStatus, type TikTokSession } from '../../../../backend/src/services/tiktok-oauth';

type RequestWithSession = NextApiRequest & { session?: TikTokSession };

export default async function handler(req: RequestWithSession, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  const userId = req.session?.user?.id;
  if (!userId) return res.status(401).json({ error: 'Inicia sesión para consultar las conexiones.' });
  try { return res.status(200).json(await getTikTokAccountStatus(userId)); }
  catch { return res.status(503).json({ error: 'No se pudo consultar la conexión de TikTok. Intenta de nuevo.' }); }
}
