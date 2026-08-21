import type { LocationData } from '@/lib/locationTypes';

/** True when lat/lng are finite and not the manual-city placeholder (0,0). */
export function hasUsableGeoCoords(location: LocationData | null | undefined): boolean {
  if (location?.lat == null || location?.lng == null) return false;
  if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return false;
  if (location.lat === 0 && location.lng === 0) return false;
  return true;
}
