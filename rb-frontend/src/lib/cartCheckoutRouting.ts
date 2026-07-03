import type { OrderMode } from '@/components/cart/CartContext';

/**
 * Resolves where cart checkout should navigate.
 * Drive-through orders need vehicle + slot on the dedicated page, not /checkout.
 */
export function resolveCartCheckoutPath(
  mode: OrderMode | null | undefined,
  restaurantSlug: string | null | undefined,
): string {
  if (mode === 'drive_through') {
    if (restaurantSlug) {
      return `/restaurant/${restaurantSlug}/drive-through`;
    }
    return '/drive-through';
  }
  return '/checkout';
}

export function shouldRedirectCheckoutAway(mode: OrderMode | null | undefined): boolean {
  return mode === 'drive_through';
}
