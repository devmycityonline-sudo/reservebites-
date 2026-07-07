import { resolveMediaUrl } from '@/lib/mediaUrl';

const RESTAURANT_PLACEHOLDER =
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&q=80';

type RestaurantImageSource = {
  cover_image?: string | null;
  banner?: string | null;
  logo?: string | null;
};

export function getRestaurantCoverImage(restaurant?: RestaurantImageSource | null): string {
  if (!restaurant) {
    return RESTAURANT_PLACEHOLDER;
  }
  for (const candidate of [restaurant.cover_image, restaurant.banner, restaurant.logo]) {
    if (candidate?.trim()) {
      return resolveMediaUrl(candidate);
    }
  }
  return RESTAURANT_PLACEHOLDER;
}

export function getRestaurantLogoUrl(logo?: string | null): string | null {
  if (!logo?.trim()) return null;
  return resolveMediaUrl(logo);
}
