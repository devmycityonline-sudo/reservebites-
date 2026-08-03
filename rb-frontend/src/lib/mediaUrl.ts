import { getApiBaseUrl } from '@/lib/apiConfig';

function rewriteMediaOrigin(url: URL): string {
  const base = new URL(getApiBaseUrl());
  return `${base.origin}${url.pathname}${url.search}`;
}

export function resolveMediaUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.pathname.startsWith('/media/') ||
        parsed.pathname.startsWith('/api/media-proxy')
      ) {
        return rewriteMediaOrigin(parsed);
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
