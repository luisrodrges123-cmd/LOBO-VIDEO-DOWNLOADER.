import { env } from '../config/env.js';

const API_BASE = 'https://api.interapi.dev/api/v1';
const endpointByPlatform = { tiktok: 'tiktok', youtube: 'youtube', instagram: 'instagram' };

export class InterApiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function safeHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function interApiConfigured() {
  return Boolean(env.INTERAPI_API_KEY?.trim());
}

export async function getAuthorizedVideoLinks(platform, sourceUrl) {
  if (!interApiConfigured()) throw new InterApiError('El proveedor de video aún no está configurado en el servidor.', 503);
  const endpoint = endpointByPlatform[platform];
  if (!endpoint) throw new InterApiError('Esa plataforma no está disponible.', 400);

  const url = new URL(`${API_BASE}/${endpoint}`);
  url.searchParams.set('url', sourceUrl);

  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { 'X-API-Key': env.INTERAPI_API_KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store'
    });
  } catch {
    throw new InterApiError('El proveedor no respondió. Intenta más tarde.', 502);
  }

  if (!response.ok) {
    if (response.status === 401) throw new InterApiError('La clave del proveedor no es válida. El administrador debe revisarla.', 503);
    if (response.status === 402) throw new InterApiError('El saldo de créditos del proveedor se agotó.', 503);
    if (response.status === 403 || response.status === 404) throw new InterApiError('El contenido es privado, no está disponible o el proveedor no pudo encontrarlo.', 404);
    if (response.status === 429) throw new InterApiError('El proveedor alcanzó su límite temporal. Intenta más tarde.', 429);
    if (response.status >= 500) throw new InterApiError('El proveedor de video está temporalmente fuera de servicio.', 502);
    throw new InterApiError('El proveedor rechazó el enlace. Revisa que sea válido.', 400);
  }

  const data = await response.json().catch(() => null);
  if (!data || data.status && data.status !== 'success') throw new InterApiError('El proveedor no pudo procesar este enlace.', 422);

  const candidates = Array.isArray(data.media) ? data.media : [];
  const videos = candidates
    .filter(item => item && (item.type === 'video' || ['mp4', 'webm', 'mov'].includes(String(item.ext || '').toLowerCase())))
    .map(item => ({ url: safeHttpsUrl(item.url || item.download_url), quality: String(item.quality || item.ext || 'Video').slice(0, 40) }))
    .filter(item => item.url);

  if (!videos.length) {
    const fallback = safeHttpsUrl(data.video_hd_url) || safeHttpsUrl(data.video_url);
    if (fallback) videos.push({ url: fallback, quality: 'Video' });
  }

  const unique = [...new Map(videos.map(item => [item.url, item])).values()].slice(0, 8);
  if (!unique.length) throw new InterApiError('No se encontró un video descargable en ese enlace.', 422);

  return {
    title: typeof data.title === 'string' ? data.title.slice(0, 160) : '',
    downloads: unique,
    requestCost: Number(response.headers.get('X-Request-Cost')) || ({ tiktok: 6, instagram: 6, youtube: 15 }[platform])
  };
}
