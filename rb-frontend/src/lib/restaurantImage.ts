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

/** Curated food photos keyed by category keywords (stable Unsplash IDs, not random). */
const CATEGORY_FALLBACK_PHOTOS: Array<{ match: RegExp; url: string }> = [
  { match: /pizza|pizaa/i, url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=280&h=280&fit=crop&q=80' },
  { match: /burger|slider/i, url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=280&h=280&fit=crop&q=80' },
  { match: /thali|indian|curry|biryani/i, url: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=280&h=280&fit=crop&q=80' },
  { match: /dosa|idli|south/i, url: 'https://images.unsplash.com/photo-1630383249896-424e482df921?w=280&h=280&fit=crop&q=80' },
  { match: /sushi|japanese|ramen/i, url: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=280&h=280&fit=crop&q=80' },
  { match: /pasta|italian|noodle/i, url: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=280&h=280&fit=crop&q=80' },
  { match: /dessert|sweet|cake|ice.?cream/i, url: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=280&h=280&fit=crop&q=80' },
  { match: /drink|beverage|juice|coffee|shake/i, url: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=280&h=280&fit=crop&q=80' },
  { match: /chinese|momos?|manchurian/i, url: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=280&h=280&fit=crop&q=80' },
  { match: /roll|wrap|shawarma/i, url: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=280&h=280&fit=crop&q=80' },
  { match: /salad|healthy|bowl/i, url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=280&h=280&fit=crop&q=80' },
];

const GENERIC_CATEGORY_PHOTO =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=280&h=280&fit=crop&q=80';

/** Food photo when CMS / menu images are missing — keyword match, then generic dish photo. */
export function getCategoryFallbackImage(name: string): string {
  const label = (name || '').trim();
  if (!label) return GENERIC_CATEGORY_PHOTO;
  for (const entry of CATEGORY_FALLBACK_PHOTOS) {
    if (entry.match.test(label)) return entry.url;
  }
  return GENERIC_CATEGORY_PHOTO;
}
