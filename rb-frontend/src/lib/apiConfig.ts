const API_PORT = '8000';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

/**
 * Resolves API base URL at request time.
 *
 * Dev / LAN rules:
 * - On localhost → use VITE_API_BASE_URL or http://localhost:8000
 * - On a LAN IP/hostname (e.g. 192.168.1.35:8080) → use the *same origin*
 *   as the page so requests go through the Vite proxy (/api, /media, /ws).
 *   That works even when Django is bound only to 127.0.0.1:8000.
 *
 * Flutter / native clients should hit Django directly at
 * http://<LAN-IP>:8000 (start backend with 0.0.0.0:8000 — see README).
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    const onLocalMachine = hostname === 'localhost' || hostname === '127.0.0.1';

    if (!onLocalMachine) {
      // e.g. http://192.168.1.35:8080 — Vite proxies to Django on this machine
      return stripTrailingSlash(origin);
    }

    const envUrl = import.meta.env.VITE_API_BASE_URL?.trim();
    if (envUrl) {
      return stripTrailingSlash(envUrl);
    }

    return `http://localhost:${API_PORT}`;
  }

  const envUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (envUrl) {
    return stripTrailingSlash(envUrl);
  }

  return `http://localhost:${API_PORT}`;
}
