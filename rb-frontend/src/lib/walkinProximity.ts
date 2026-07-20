import { GEOLOCATION_OPTIONS } from "@/lib/reverseGeocode";
import { haversineDistanceKm } from "@/lib/deliveryZone";

/** Matches backend walkin GPS buffer — phones are rarely precise under ~20 m. */
export const WALKIN_GPS_MIN_BUFFER_M = 20;
export const WALKIN_GPS_MAX_ACCURACY_M = 75;

export type WalkInGeofence = {
  latitude?: number | null;
  longitude?: number | null;
  restaurant_radius_m?: number | null;
  delivery_radius_km?: number | null;
  geofence_ready?: boolean;
};

export type WalkInProximityResult =
  | { ok: true; lat: number; lng: number; accuracyM: number; distanceM: number; radiusM: number; allowedM: number }
  | { ok: false; reason: string; distanceM?: number; radiusM?: number; allowedM?: number };

function toCoord(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const WALKIN_GEO_OPTIONS: PositionOptions = {
  ...GEOLOCATION_OPTIONS,
  enableHighAccuracy: true,
  timeout: 20000,
  maximumAge: 0,
};

export function walkinAllowedRadiusM(radiusM: number, accuracyM?: number | null): number {
  const accuracy = Number.isFinite(Number(accuracyM)) ? Math.max(0, Number(accuracyM)) : 0;
  const capped = Math.min(accuracy, WALKIN_GPS_MAX_ACCURACY_M);
  return radiusM + Math.max(capped, WALKIN_GPS_MIN_BUFFER_M);
}

/**
 * Take a few GPS samples briefly and keep the most accurate reading.
 * A single getCurrentPosition often returns a coarse first fix.
 */
export function getCurrentPositionCoords(): Promise<{ lat: number; lng: number; accuracyM: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }

    let best: { lat: number; lng: number; accuracyM: number } | null = null;
    let settled = false;
    const sampleMs = 3500;

    const finish = (err?: GeolocationPositionError) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      navigator.geolocation.clearWatch(watchId);
      if (best) {
        resolve(best);
        return;
      }
      if (err?.code === 1) reject(new Error("Location permission denied. Enable GPS to continue."));
      else if (err?.code === 2) reject(new Error("Location unavailable. Try again near the restaurant."));
      else reject(new Error("Location request timed out. Try again outdoors with GPS on."));
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : WALKIN_GPS_MIN_BUFFER_M,
        };
        if (!best || next.accuracyM < best.accuracyM) best = next;
        // Good enough for tight restaurant radii
        if (next.accuracyM <= 25) finish();
      },
      (err) => finish(err),
      WALKIN_GEO_OPTIONS,
    );

    const timer = window.setTimeout(() => finish(), sampleMs);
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
  accuracyM = WALKIN_GPS_MIN_BUFFER_M,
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
  const allowedM = walkinAllowedRadiusM(radiusM, accuracyM);
  const distanceM = haversineDistanceKm(branchLat, branchLng, guestLat, guestLng) * 1000;

  if (distanceM > allowedM) {
    return {
      ok: false,
      reason: `Please be within the restaurant radius (${formatRadiusM(radiusM)} m). You are about ${Math.round(distanceM)} m away.`,
      distanceM,
      radiusM,
      allowedM,
    };
  }

  return {
    ok: true,
    lat: guestLat,
    lng: guestLng,
    accuracyM,
    distanceM,
    radiusM,
    allowedM,
  };
}

/** Request GPS and validate against the restaurant radius set by the owner. */
export async function ensureWalkInProximity(
  geofence: WalkInGeofence,
): Promise<WalkInProximityResult> {
  try {
    const { lat, lng, accuracyM } = await getCurrentPositionCoords();
    return checkWalkInProximity(lat, lng, geofence, accuracyM);
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Could not read your location.",
    };
  }
}
