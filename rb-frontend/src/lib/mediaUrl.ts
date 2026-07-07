import { getApiBaseUrl } from '@/lib/apiConfig';

const LOCAL_MEDIA_HOSTS = new Set(['localhost', '127.0.0.1']);

function rewriteLocalMediaOrigin(url: URL): string {
  const base = new URL(getApiBaseUrl());
  return `${base.origin}${url.pathname}${url.search}`;
}

export function resolveMediaUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (LOCAL_MEDIA_HOSTS.has(parsed.hostname) && parsed.pathname.startsWith('/media/')) {
        return rewriteLocalMediaOrigin(parsed);
      }
      return trimmed;
    } catch {
      return trimmed;
    }
  }

  const base = getApiBaseUrl().replace(/\/$/, '');
  const path = trimmed.startsWith('/media/') ? trimmed : `/media/${trimmed.replace(/^\//, '')}`;
  return `${base}${path}`;
}
