function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

function isLocalhostHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function normalizePublicUrl(value: string | null | undefined, fallbackPath = '/') {
  const currentOrigin = typeof window !== 'undefined' ? stripTrailingSlash(window.location.origin) : '';
  const fallback = currentOrigin ? `${currentOrigin}${fallbackPath}` : fallbackPath;

  if (!value) return fallback;

  try {
    const parsed = currentOrigin ? new URL(value, currentOrigin) : new URL(value);
    if (typeof window !== 'undefined' && isLocalhostHost(parsed.hostname) && !isLocalhostHost(window.location.hostname)) {
      return `${currentOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    if (!currentOrigin) return value;
    if (/^https?:\/\//i.test(value)) return value;
    return `${currentOrigin}${value.startsWith('/') ? value : `/${value}`}`;
  }
}