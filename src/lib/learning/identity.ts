import { createHash } from 'node:crypto';

export function canonicalizeUrl(value: string): string {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid content URL');
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  const videoId = url.hostname === 'youtu.be' ? url.pathname.slice(1) :
    ['youtube.com', 'm.youtube.com'].includes(url.hostname) ?
      (url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1]) : null;
  if (videoId && /^[\w-]{11}$/.test(videoId)) return `https://youtube.com/watch?v=${videoId}`;
  url.protocol = 'https:';
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/$/, '') || '/';
  return url.toString();
}

export function learningId(url: string): string {
  return createHash('sha256').update(canonicalizeUrl(url)).digest('hex').slice(0, 32);
}
