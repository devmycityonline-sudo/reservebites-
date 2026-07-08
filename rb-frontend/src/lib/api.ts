import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken, getPreferredSessionRole } from '@/lib/auth';
import { refreshAccessToken } from '@/lib/tokenRefresh';

const API_BASE = getApiBaseUrl();

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  let json: { success?: boolean; data?: T; error?: string };
  try {
    json = await res.json();
  } catch {
    throw new ApiRequestError('Invalid server response', res.status);
  }

  if (!json.success) {
    throw new ApiRequestError(json.error || 'Request failed', res.status);
  }

  return json.data as T;
}

async function parseListResponse<T>(res: Response): Promise<T[]> {
  let json: { success?: boolean; data?: T[]; error?: string };
  try {
    json = await res.json();
  } catch {
    throw new ApiRequestError('Invalid server response', res.status);
  }

  if (!json.success) {
    throw new ApiRequestError(json.error || 'Request failed', res.status);
  }

  return json.data ?? [];
}

function withTrailingSlash(path: string): string {
  const [pathname, query] = path.split('?');
  if (!pathname.startsWith('/api/') || pathname.endsWith('/')) {
    return path;
  }
  return query ? `${pathname}/?${query}` : `${pathname}/`;
}

async function fetchWithAuth(path: string, options: RequestInit = {}, retried = false): Promise<Response> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const normalizedPath = withTrailingSlash(path);
  const res = await fetch(`${API_BASE}${normalizedPath}`, { ...options, headers });

  if (res.status === 401 && !retried && !normalizedPath.includes('/token/refresh/')) {
    const newToken = await refreshAccessToken(getPreferredSessionRole() ?? undefined);
    if (newToken) {
      return fetchWithAuth(normalizedPath, options, true);
    }
    throw new ApiRequestError('Unauthorized', 401);
  }

  return res;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetchWithAuth(path, options);
  if (res.status === 401) {
    throw new ApiRequestError('Unauthorized', 401);
  }
  return parseResponse<T>(res);
}

async function requestList<T>(path: string, options: RequestInit = {}): Promise<T[]> {
  const res = await fetchWithAuth(path, options);
  if (res.status === 401) {
    throw new ApiRequestError('Unauthorized', 401);
  }
  return parseListResponse<T>(res);
}

export type Permission = {
  id: number;
  name: string;
  codename: string;
  description: string | null;
  applicable_panels: string[];
  created_at: string;
};

export type Role = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  panel: string | null;
  permissions: Permission[];
  created_at: string;
  user_count: number;
};

export const permissionsApi = {
  list: (panel?: string) =>
    requestList<Permission>(panel ? `/api/permissions/?panel=${encodeURIComponent(panel)}` : '/api/permissions/'),
  get: (id: number) => request<Permission>(`/api/permissions/${id}/`),
  create: (body: { name: string; codename: string; description?: string; applicable_panels?: string[] }) =>
    request<Permission>('/api/permissions/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: number, body: { name: string; codename: string; description?: string; applicable_panels?: string[] }) =>
    request<Permission>(`/api/permissions/${id}/`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id: number) =>
    request<{ message: string }>(`/api/permissions/${id}/`, { method: 'DELETE' }),
};

export const rolesApi = {
  list: () => requestList<Role>('/api/roles/'),
  get: (id: number) => request<Role>(`/api/roles/${id}/`),
  create: (body: { name: string; panel?: string; description?: string; permission_ids?: number[] }) =>
    request<Role>('/api/roles/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: number, body: { name: string; panel?: string; description?: string }) =>
    request<Role>(`/api/roles/${id}/`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id: number) =>
    request<{ message: string }>(`/api/roles/${id}/`, { method: 'DELETE' }),
  assignPermissions: (id: number, permissionIds: number[]) =>
    request<Role>(`/api/roles/${id}/assign-permissions/`, {
      method: 'POST',
      body: JSON.stringify({ permission_ids: permissionIds }),
    }),
};

export function toSnakeCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
