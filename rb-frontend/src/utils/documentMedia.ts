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
    return {
      url: value,
      filename: fileNameFromUrl(value),
      is_image: isImageUrl(value),
    };
  }
  return {
    url: value.url,
    filename: value.filename || fileNameFromUrl(value.url),
    is_image: value.is_image ?? isImageUrl(value.url),
  };
};

export const documentMediaUrl = (value: DocumentMediaValue): string | null =>
  resolveDocumentMedia(value)?.url ?? null;
