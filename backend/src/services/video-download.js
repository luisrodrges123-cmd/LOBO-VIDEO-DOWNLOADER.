import crypto from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Transform, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { env } from '../config/env.js';

const ticketKey = crypto.createHash('sha256').update(`VIDEOGO video delivery:${env.SESSION_SECRET}`).digest();
const maxRedirects = 4;

export function createVideoDownloadTicket(sourceUrl, userId, platform) {
  const target = new URL(sourceUrl);
  if (target.protocol !== 'https:' || target.username || target.password) throw new Error('Enlace de descarga no válido.');
  const payload = Buffer.from(JSON.stringify({ sourceUrl: target.toString(), uid: String(userId), platform, exp: Date.now() + 5 * 60_000 })).toString('base64url');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ticketKey, iv);
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function readVideoDownloadTicket(ticket, userId) {
  try {
    if (typeof ticket !== 'string' || ticket.length > 12_000) return null;
    const data = Buffer.from(ticket, 'base64url');
    if (data.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', ticketKey, data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    const serialized = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
    const payload = JSON.parse(Buffer.from(serialized, 'base64url').toString());
    const target = new URL(payload.sourceUrl);
    if (!['instagram', 'tiktok', 'youtube'].includes(payload.platform) || payload.uid !== String(userId) || payload.exp < Date.now() || payload.exp > Date.now() + 5 * 60_000 || target.protocol !== 'https:' || target.username || target.password) return null;
    return payload;
  } catch {
    return null;
  }
}

function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0);
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase();
    return normalized === '::' || normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') ||
      normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb') ||
      normalized.startsWith('ff') || normalized.startsWith('::ffff:');
  }
  return true;
}

async function assertPublicHost(url) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('Destino de descarga no permitido.');
    return;
  }
  const addresses = await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) throw new Error('Destino de descarga no permitido.');
}

export async function streamVideoDownload(req, res, ticket) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  req.on('aborted', () => controller.abort());
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  const proxyUrl = new URL(ticket.platform === 'youtube' ? '/api/v1/youtube/file' : '/api/v1/media/file', 'https://api.interapi.dev');
  proxyUrl.searchParams.set('url', ticket.sourceUrl);
  if (ticket.platform === 'youtube') {
    proxyUrl.searchParams.set('kind', 'video');
    proxyUrl.searchParams.set('format_id', 'best');
  } else {
    proxyUrl.searchParams.set('source', ticket.platform);
  }
  let url = proxyUrl;
  try {
    let remote;
    for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
      await assertPublicHost(url);
      const headers = { Accept: 'video/*,application/octet-stream;q=0.9,*/*;q=0.5' };
      if (url.hostname === 'api.interapi.dev') headers['X-API-Key'] = env.INTERAPI_API_KEY || '';
      remote = await fetch(url, { redirect: 'manual', signal: controller.signal, headers });
      if (remote.status >= 300 && remote.status < 400 && remote.headers.get('location')) {
        if (redirects === maxRedirects) throw new Error('El proveedor redirigió demasiadas veces.');
        await remote.body?.cancel().catch(() => {});
        url = new URL(remote.headers.get('location'), url);
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Destino de descarga no permitido.');
        continue;
      }
      break;
    }
    if (!remote?.ok || !remote.body) throw new Error('El archivo ya no está disponible. Vuelve a consultar el enlace.');
    const contentType = (remote.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('video/') && !['application/octet-stream', 'binary/octet-stream', 'application/mp4'].includes(contentType)) {
      await remote.body.cancel().catch(() => {});
      throw new Error('El proveedor no devolvió un archivo de video descargable.');
    }
    const extension = contentType === 'video/webm' ? 'webm' : contentType === 'video/quicktime' ? 'mov' : 'mp4';
    const filename = `videogo-${ticket.platform}-${new Date().toISOString().slice(0, 10)}.${extension}`;
    res.set({
      'Content-Type': contentType.startsWith('video/') ? contentType : 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    let bytes = 0;
    const maxBytes = env.VIDEO_DOWNLOAD_MAX_BYTES;
    const limitStream = new Transform({ transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxBytes ? new Error('El video supera el tamaño máximo permitido.') : null, bytes > maxBytes ? undefined : chunk);
    } });
    await pipeline(Readable.fromWeb(remote.body), limitStream, res, { signal: controller.signal });
  } catch (error) {
    if (!res.headersSent && !res.destroyed) res.status(error.name === 'AbortError' ? 504 : 502).json({ error: error.name === 'AbortError' ? 'La descarga tardó demasiado. Intenta de nuevo.' : 'No se pudo entregar el video. Vuelve a consultar el enlace.' });
    else if (!res.destroyed) res.destroy(error);
  } finally {
    clearTimeout(timeout);
  }
}
