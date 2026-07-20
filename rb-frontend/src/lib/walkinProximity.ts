import { GEOLOCATION_OPTIONS } from "@/lib/reverseGeocode";
import { haversineDistanceKm } from "@/lib/deliveryZone";

/** Matches backend — laptop Wi‑Fi vs phone GPS often differs by 50–150 m. */
export const WALKIN_GPS_MIN_BUFFER_M = 50;
export const WALKIN_GPS_MAX_ACCURACY_M = 150;

export type WalkInGeofence = {
  latitude?: number | null;
  longitude?: number | null;
  restaurant_radius_m?: number | null;
  delivery_radius_km?: number | null;
  geofence_ready?: boolean;
};

export type GeoCoords = {
  lat: number;
  lng: number;
  accuracyM: number;
};

export type WalkInProximityResult =
  | { ok: true; lat: number; lng: number; accuracyM: number; distanceM: number; radiusM: number; allowedM: number }
  | { ok: false; reason: string; distanceM?: number; radiusM?: number; allowedM?: number; accuracyM?: number };

function toCoord(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const WALKIN_GEO_OPTIONS: PositionOptions = {
  ...GEOLOCATION_OPTIONS,
  enableHighAccuracy: true,
  timeout: 25000,
  maximumAge: 0,
};

function normalizeAccuracyM(raw: number | null | undefined): number {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) return WALKIN_GPS_MIN_BUFFER_M;
  return Math.min(raw, WALKIN_GPS_MAX_ACCURACY_M);
}

export function walkinAllowedRadiusM(radiusM: number, accuracyM?: number | null): number {
  const accuracy = normalizeAccuracyM(accuracyM ?? null);
  return radiusM + Math.max(accuracy, WALKIN_GPS_MIN_BUFFER_M);
}

/**
 * Take GPS samples briefly and keep the most accurate reading.
 * A single getCurrentPosition often returns a coarse / wrong first fix on laptops.
 */
export function getCurrentPositionCoords(): Promise<GeoCoords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }

    let best: GeoCoords | null = null;
    let settled = false;
    const sampleMs = 4500;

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
        const next: GeoCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: normalizeAccuracyM(pos.coords.accuracy),
        };
        if (!best || next.accuracyM < best.accuracyM) best = next;
        if (next.accuracyM <= 30) finish();
      },
      (err) => {
        // Keep sampling unless permission denied — other errors may recover.
        if (err.code === 1) finish(err);
      },
      WALKIN_GEO_OPTIONS,
    );

    const timer = window.setTimeout(() => finish(), sampleMs);
  });
}

/** Reject pins where longitude looks like a duplicated latitude (common laptop GPS glitch). */
export function looksLikeDuplicatedLatitude(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  // India-ish latitude band; Ahmedabad longitude must be ~72, not ~23.
  if (lat < 6 || lat > 38) return false;
  if (lng < 6 || lng > 38) return false;
  return Math.abs(lat - lng) < 2;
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

  if (looksLikeDuplicatedLatitude(branchLat, branchLng)) {
    return {
      ok: false,
      reason:
        "Restaurant map pin looks invalid (longitude may be wrong). Ask staff to set location again with Use current location on a phone.",
    };
  }

  const radiusM = resolveRestaurantRadiusM(geofence);
  const allowedM = walkinAllowedRadiusM(radiusM, accuracyM);
  const distanceM = haversineDistanceKm(branchLat, branchLng, guestLat, guestLng) * 1000;

  if (distanceM > allowedM) {
    return {
      ok: false,
      reason: `Please be within the restaurant radius (${formatRadiusM(radiusM)} m). You are about ${Math.round(distanceM)} m away (GPS ±${Math.round(normalizeAccuracyM(accuracyM))} m).`,
      distanceM,
      radiusM,
      allowedM,
      accuracyM: normalizeAccuracyM(accuracyM),
    };
  }

  return {
    ok: true,
    lat: guestLat,
    lng: guestLng,
    accuracyM: normalizeAccuracyM(accuracyM),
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
