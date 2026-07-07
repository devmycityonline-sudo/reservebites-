export const PLACEHOLDER_LOCATION_LABELS = new Set(["your city", "your area"]);

export const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

const AREA_FIELD_PRIORITY = [
  "neighbourhood",
  "suburb",
  "city_district",
  "quarter",
  "residential",
  "locality",
  "allotments",
  "plot",
  "hamlet",
  "village",
  "town",
  "municipality",
  "industrial_estate",
  "commercial",
  "retail",
  "name",
  "district",
  "county",
  "state_district",
] as const;

const CITY_FIELD_PRIORITY = [
  "city",
  "town",
  "municipality",
  "district",
  "county",
  "state_district",
] as const;

const JUNK_AREA_PATTERN = /^[A-Z]{0,3}\s*\d+$/;
const HIGHWAY_PATTERN = /^(NH|SH|MDR|ODR|VR)\s*\d+/i;

function firstPresent(addr: Record<string, string>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = addr[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

export function extractAreaFromAddress(addr: Record<string, string>): { rawArea: string; city: string } {
  const rawArea = firstPresent(addr, AREA_FIELD_PRIORITY) ?? "Your Area";
  const city = firstPresent(addr, CITY_FIELD_PRIORITY) ?? "Your City";
  return { rawArea, city };
}

export function cleanAreaLabel(
  rawArea: string,
  city: string,
  addr: Record<string, string>,
): string {
  const trimmed = rawArea.trim();
  const isJunk =
    JUNK_AREA_PATTERN.test(trimmed) ||
    HIGHWAY_PATTERN.test(trimmed) ||
    trimmed === "Your Area" ||
    trimmed === city;
  if (!isJunk) return trimmed;
  return firstPresent(addr, ["neighbourhood", "suburb", "city_district", "city", "town"]) ?? city;
}

export function isVagueArea(area: string, city: string, addr: Record<string, string>): boolean {
  return (
    area === city ||
    area === addr.state ||
    area === addr.state_district ||
    area === "Your Area"
  );
}

export function resolveCanonicalCity(
  geocodedCity: string | undefined,
  knownCities: readonly string[],
): string | undefined {
  const normalized = geocodedCity?.trim();
  if (!normalized || PLACEHOLDER_LOCATION_LABELS.has(normalized.toLowerCase())) {
    return undefined;
  }

  const lower = normalized.toLowerCase();
  for (const known of knownCities) {
    if (known.toLowerCase() === lower) return known;
  }

  for (const known of knownCities) {
    const knownLower = known.toLowerCase();
    if (knownLower.includes(lower) || lower.includes(knownLower)) return known;
  }

  return undefined;
}

export function normalizeGeocodedLocation(
  area: string,
  city: string,
  knownCities: readonly string[],
): { area: string; city: string } {
  const canonicalCity = resolveCanonicalCity(city, knownCities);
  return {
    area: area.trim() || canonicalCity || city,
    city: canonicalCity ?? city,
  };
}

const geocodeCache = new Map<string, { area: string; city: string }>();

function cacheResult(key: string, result: { area: string; city: string }) {
  geocodeCache.set(key, result);
  return result;
}

function buildGoogleResult(components: Array<{ types: string[]; long_name: string }>) {
  const get = (type: string) => components.find((c) => c.types.includes(type))?.long_name;

  const area =
    get("sublocality_level_2") ??
    get("sublocality_level_1") ??
    get("sublocality") ??
    get("neighborhood") ??
    get("locality") ??
    "Your Area";

  const city =
    get("locality") ??
    get("administrative_area_level_2") ??
    "Your City";

  return { area, city };
}

export async function reverseGeocode(lat: number, lng: number): Promise<{ area: string; city: string }> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = geocodeCache.get(key);
  if (cached) return cached;

  try {
    const token = import.meta.env.VITE_LOCATIONIQ_TOKEN;
    if (token) {
      const res = await fetch(
        `https://us1.locationiq.com/v1/reverse?key=${token}&lat=${lat}&lon=${lng}&format=json&normalizeaddress=1&addressdetails=1&zoom=18&accept-language=en`,
        { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(6000) },
      );
      if (res.ok) {
        const data = await res.json();
        const addr = (data.address ?? {}) as Record<string, string>;
        const { rawArea, city } = extractAreaFromAddress(addr);
        const area = cleanAreaLabel(rawArea, city, addr);
        if (!isVagueArea(area, city, addr)) {
          return cacheResult(key, { area, city });
        }
      }
    }
  } catch {
    /* fall through */
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&addressdetails=1&zoom=18&namedetails=1`,
      {
        headers: { "Accept-Language": "en", "User-Agent": "ReserveBites/1.0" },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (res.ok) {
      const data = await res.json();
      const addr = { ...(data.address ?? {}) } as Record<string, string>;
      const nameDetails = (data.namedetails ?? {}) as Record<string, string>;
      const osmName = nameDetails["name:en"] ?? nameDetails.name;
      if (osmName && !addr.neighbourhood && !addr.suburb) {
        addr.neighbourhood = osmName;
      }
      const { rawArea, city } = extractAreaFromAddress(addr);
      const area = cleanAreaLabel(rawArea, city, addr);
      return cacheResult(key, { area, city });
    }
  } catch {
    /* fall through */
  }

  try {
    const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (googleKey) {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${googleKey}&language=en&result_type=sublocality|neighborhood|locality`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (res.ok) {
        const data = await res.json();
        if (data.status === "OK" && data.results?.length > 0) {
          return cacheResult(key, buildGoogleResult(data.results[0].address_components ?? []));
        }
      }
    }
  } catch {
    /* fall through */
  }

  return { area: "Your Area", city: "Your City" };
}
