import heroFoodFallback from '@/assets/hero-food.jpg';
import { resolveMediaUrl } from '@/lib/mediaUrl';

type RestaurantImageSource = {
  cover_image?: string | null;
  banner?: string | null;
  logo?: string | null;
};

/** Local brand fallback — never random remote Unsplash. */
export const RESTAURANT_IMAGE_FALLBACK = heroFoodFallback;

export function getRestaurantCoverImage(restaurant?: RestaurantImageSource | null): string {
  if (!restaurant) {
    return RESTAURANT_IMAGE_FALLBACK;
  }
  for (const candidate of [restaurant.cover_image, restaurant.banner, restaurant.logo]) {
    if (candidate?.trim()) {
      return resolveMediaUrl(candidate);
    }
  }
  return RESTAURANT_IMAGE_FALLBACK;
}

export function getRestaurantLogoUrl(logo?: string | null): string | null {
  if (!logo?.trim()) return null;
  return resolveMediaUrl(logo);
}

/** Distinct per-category avatar when CMS image is missing (no shared placeholder photo). */
export function getCategoryFallbackImage(name: string): string {
  const label = (name || '?').trim();
  const initial = (label.charAt(0) || '?').toUpperCase();
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  const c1 = `hsl(${hue} 72% 48%)`;
  const c2 = `hsl(${(hue + 28) % 360} 85% 42%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
  </linearGradient></defs>
  <rect width="140" height="140" rx="70" fill="url(#g)"/>
  <text x="70" y="78" text-anchor="middle" font-family="system-ui,sans-serif" font-size="56" font-weight="700" fill="white">${initial}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
