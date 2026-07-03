import { getApiBaseUrl } from '@/lib/apiConfig';

const MENU_ITEM_PLACEHOLDER =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80';

function resolveMediaUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const base = getApiBaseUrl().replace(/\/$/, '');
  const path = trimmed.startsWith('/media/') ? trimmed : `/media/${trimmed.replace(/^\//, '')}`;
  return `${base}${path}`;
}

export function getMenuItemImage(image?: string | null): string {
  if (image?.trim()) {
    return resolveMediaUrl(image);
  }
  return MENU_ITEM_PLACEHOLDER;
}
