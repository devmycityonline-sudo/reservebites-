import { resolveMediaUrl } from '@/lib/mediaUrl';

export type DocumentMediaEntry = {
  url: string;
  filename: string;
  is_image: boolean;
};

export type DocumentMediaValue = string | DocumentMediaEntry | null | undefined;

export const isImageUrl = (url?: string | null): boolean => {
  if (!url) return false;
  const path = url.split('?')[0].toLowerCase();
  return path.startsWith('data:image') || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(path);
};

export const fileNameFromUrl = (url: string) => {
  try {
    const part = url.split('?')[0].split('/').pop() || 'document';
    return decodeURIComponent(part);
  } catch {
    return 'document';
  }
};

export const resolveDocumentMedia = (value: DocumentMediaValue): DocumentMediaEntry | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const url = resolveMediaUrl(value);
    return {
      url,
      filename: fileNameFromUrl(value),
      is_image: isImageUrl(value),
    };
  }
  const rawUrl = value.url;
  return {
    url: resolveMediaUrl(rawUrl),
    filename: value.filename || fileNameFromUrl(rawUrl),
    is_image: value.is_image ?? isImageUrl(rawUrl),
  };
};

export const documentMediaUrl = (value: DocumentMediaValue): string | null =>
  resolveDocumentMedia(value)?.url ?? null;
