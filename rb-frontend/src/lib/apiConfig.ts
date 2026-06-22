const API_PORT = '8000';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

/**
 * Resolves API base URL at request time.
 * When opened via LAN IP (e.g. 192.168.1.22:8080), always uses that IP for the API —
 * never localhost, even if VITE_API_BASE_URL points to localhost.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    const onLocalMachine = hostname === 'localhost' || hostname === '127.0.0.1';

    if (!onLocalMachine) {
      return `http://${hostname}:${API_PORT}`;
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
