import { resolveMediaUrl } from '@/lib/mediaUrl';

export const MENU_ITEM_IMAGE_FALLBACK =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80';

export function getMenuItemImage(image?: string | null): string {
  if (image?.trim()) {
    return resolveMediaUrl(image);
  }
  return MENU_ITEM_IMAGE_FALLBACK;
}
