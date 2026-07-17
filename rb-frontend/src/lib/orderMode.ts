/** Canonical cart / API order modes (underscored). */
export type CanonicalOrderMode = 'delivery' | 'takeaway' | 'dine_in' | 'drive_through';

export const ORDER_MODE_HUB_PATHS = {
  delivery: '/delivery',
  takeaway: '/takeaway',
  dine_in: '/dine-in',
  drive_through: '/drive-through',
} as const satisfies Record<CanonicalOrderMode, string>;

/**
 * Normalize route-style (`drive-through`) and API-style (`drive_through`)
 * strings to the same canonical mode used by CartContext.
 */
export function normalizeOrderMode(mode: string | null | undefined): CanonicalOrderMode | null {
  if (!mode) return null;
  const normalized = mode.trim().toLowerCase().replace(/-/g, '_');
  if (normalized === 'delivery') return 'delivery';
  if (normalized === 'takeaway') return 'takeaway';
  if (normalized === 'dine_in' || normalized === 'dinein') return 'dine_in';
  if (normalized === 'drive_through' || normalized === 'drivethrough') return 'drive_through';
  return null;
}

/** Map a customer hub path (`/drive-through`) to canonical cart mode. */
export function orderModeFromPath(path: string): CanonicalOrderMode | null {
  const pathname = (path.split('?')[0] ?? path).replace(/\/+$/, '') || '/';
  if (pathname === ORDER_MODE_HUB_PATHS.delivery) return 'delivery';
  if (pathname === ORDER_MODE_HUB_PATHS.takeaway) return 'takeaway';
  if (pathname === ORDER_MODE_HUB_PATHS.dine_in) return 'dine_in';
  if (pathname === ORDER_MODE_HUB_PATHS.drive_through) return 'drive_through';
  return null;
}

export function isOrderModeHubPath(path: string): boolean {
  return orderModeFromPath(path) !== null;
}

export function hubPathForOrderMode(mode: CanonicalOrderMode): string {
  return ORDER_MODE_HUB_PATHS[mode];
}
