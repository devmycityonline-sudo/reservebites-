import { GEOLOCATION_OPTIONS } from "@/lib/reverseGeocode";
import { haversineDistanceKm } from "@/lib/deliveryZone";

export type WalkInGeofence = {
  latitude?: number | null;
  longitude?: number | null;
  restaurant_radius_m?: number | null;
  delivery_radius_km?: number | null;
  geofence_ready?: boolean;
};

export type WalkInProximityResult =
  | { ok: true; lat: number; lng: number; distanceM: number; radiusM: number }
  | { ok: false; reason: string; distanceM?: number; radiusM?: number };

function toCoord(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function getCurrentPositionCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        if (err.code === 1) reject(new Error("Location permission denied. Enable GPS to continue."));
        else if (err.code === 2) reject(new Error("Location unavailable. Try again near the restaurant."));
        else reject(new Error("Location request timed out. Try again."));
      },
      GEOLOCATION_OPTIONS,
    );
  });
}

function resolveRestaurantRadiusM(geofence: WalkInGeofence): number {
  const rest = Number(geofence.restaurant_radius_m);
  if (Number.isFinite(rest) && rest > 0) return rest;
  const deliveryKm = Number(geofence.delivery_radius_km);
  if (Number.isFinite(deliveryKm) && deliveryKm > 0) return deliveryKm * 1000;
  return 7000;
}

function formatRadiusM(meters: number): string {
  return Number.isInteger(meters) ? String(meters) : meters.toFixed(0);
}

/** Pure check when guest coords are already known. */
export function checkWalkInProximity(
  guestLat: number,
  guestLng: number,
  geofence: WalkInGeofence,
): WalkInProximityResult {
  const branchLat = toCoord(geofence.latitude);
  const branchLng = toCoord(geofence.longitude);

  if (branchLat == null || branchLng == null || geofence.geofence_ready === false) {
    return {
      ok: false,
      reason: "This restaurant has not set its map location yet. Ask staff for help.",
    };
  }

  const radiusM = resolveRestaurantRadiusM(geofence);
  const distanceM = haversineDistanceKm(branchLat, branchLng, guestLat, guestLng) * 1000;

  if (distanceM > radiusM) {
    return {
      ok: false,
      reason: `Please be within the restaurant radius (${formatRadiusM(radiusM)} m) to join the queue.`,
      distanceM,
      radiusM,
    };
  }

  return { ok: true, lat: guestLat, lng: guestLng, distanceM, radiusM };
}

/** Request GPS and validate against the restaurant radius set by the owner. */
export async function ensureWalkInProximity(
  geofence: WalkInGeofence,
): Promise<WalkInProximityResult> {
  try {
    const { lat, lng } = await getCurrentPositionCoords();
    return checkWalkInProximity(lat, lng, geofence);
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Could not read your location.",
    };
  }
}
