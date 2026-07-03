import { getAccessToken } from '@/lib/auth';

export type MultipartHttpError = Error & {
  response?: { status: number; data: unknown };
};

function parseErrorMessage(body: unknown): string {
  if (!body || typeof body !== 'object') return 'Request failed';
  const record = body as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message) return record.message;
  if (typeof record.error === 'string' && record.error) return record.error;
  if (typeof record.detail === 'string' && record.detail) return record.detail;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (key === 'success' || key === 'errors') continue;
    if (Array.isArray(value)) {
      parts.push(`${key}: ${value.map(String).join(', ')}`);
    } else if (typeof value === 'string') {
      parts.push(`${key}: ${value}`);
    }
  }
  return parts.join(' | ') || 'Request failed';
}

/** Native fetch multipart upload — avoids axios forcing application/json on FormData. */
export async function postMultipart<T>(path: string, formData: FormData, method: 'POST' | 'PATCH' = 'POST'): Promise<{ data: T }> {
  const headers: Record<string, string> = {};
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, {
    method,
    body: formData,
    headers,
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const err = new Error(parseErrorMessage(body)) as MultipartHttpError;
    err.response = { status: response.status, data: body };
    throw err;
  }

  return { data: body as T };
}

export function appendUploadFile(formData: FormData, field: string, file: File | Blob | null | undefined) {
  if (!file || !(file instanceof Blob)) return false;
  const filename = file instanceof File && file.name ? file.name : `${field}.jpg`;
  formData.append(field, file, filename);
  return true;
}

export function isUploadableFile(value: unknown): value is File | Blob {
  return value instanceof Blob;
}
