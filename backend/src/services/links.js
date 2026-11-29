const hosts = {
 youtube: ['youtube.com','www.youtube.com','m.youtube.com','youtu.be'],
 tiktok: ['tiktok.com','www.tiktok.com','vm.tiktok.com'],
 facebook: ['facebook.com','www.facebook.com','m.facebook.com','fb.watch'],
 instagram: ['instagram.com','www.instagram.com']
};
const blocked = (hostname) => hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':');
export function validateLink(raw) {
 let url;
 try { url = new URL(raw); } catch { return { ok:false, reason:'URL inválida.' }; }
 if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok:false, reason:'Solo se aceptan enlaces HTTP o HTTPS.' };
 const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
 if (blocked(hostname)) return { ok:false, reason:'No se permiten direcciones internas o locales.' };
 const platform = Object.keys(hosts).find(key => hosts[key].includes(hostname));
 if (!platform) return { ok:false, reason:'Plataforma no compatible.' };
 return { ok:true, platform, canonicalUrl:url.toString() };
}
