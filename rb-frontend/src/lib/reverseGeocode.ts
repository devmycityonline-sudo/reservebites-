import { olaReverseGeocodeRaw } from "@/lib/olaMaps";

export const PLACEHOLDER_LOCATION_LABELS = new Set(["your city", "your area"]);

export const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

/** Geocoders often put localities in `city`/`town`. Map them to the parent city. */
export const LOCALITY_TO_PARENT_CITY: Record<string, string> = {
  sarkhej: "Ahmedabad",
  makarba: "Ahmedabad",
  bopal: "Ahmedabad",
  thaltej: "Ahmedabad",
  satellite: "Ahmedabad",
  vastrapur: "Ahmedabad",
  navrangpura: "Ahmedabad",
  maninagar: "Ahmedabad",
  chandkheda: "Ahmedabad",
  paldi: "Ahmedabad",
  bodakdev: "Ahmedabad",
  "sg highway": "Ahmedabad",
  "prahlad nagar": "Ahmedabad",
  prahladnagar: "Ahmedabad",
  gota: "Ahmedabad",
  ambli: "Ahmedabad",
  shela: "Ahmedabad",
  memnagar: "Ahmedabad",
  naranpura: "Ahmedabad",
  ellisbridge: "Ahmedabad",
  isanpur: "Ahmedabad",
  vatva: "Ahmedabad",
  naroda: "Ahmedabad",
  juhapura: "Ahmedabad",
  amdavad: "Ahmedabad",
  ahemdabad: "Ahmedabad",
  ahmadabad: "Ahmedabad",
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
  "municipality",
  "state_district",
  "county",
  "district",
  "town",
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

function parentCityForLocality(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return LOCALITY_TO_PARENT_CITY[value.trim().toLowerCase()];
}

export function extractAreaFromAddress(addr: Record<string, string>): { rawArea: string; city: string } {
  const neighbourhood = firstPresent(addr, [
    "neighbourhood",
    "suburb",
    "city_district",
    "quarter",
    "residential",
    "locality",
  ]);
  const townish = firstPresent(addr, ["town", "village", "hamlet"]);
  const cityField = firstPresent(addr, ["city", "municipality"]);
  const district = firstPresent(addr, ["state_district", "county", "district"]);

  // Prefer admin city/district over OSM town/village (Sarkhej often lands in town).
  let city =
    cityField ??
    district ??
    townish ??
    firstPresent(addr, CITY_FIELD_PRIORITY) ??
    "Your City";

  // If geocoder put a known locality into city/town, promote parent city.
  const localityHit = parentCityForLocality(cityField) ?? parentCityForLocality(townish) ?? parentCityForLocality(city);
  if (localityHit) {
    city = localityHit;
  } else if (district && townish && !cityField && district.toLowerCase() !== townish.toLowerCase()) {
    city = district;
  }

  let rawArea =
    neighbourhood ??
    townish ??
    firstPresent(addr, AREA_FIELD_PRIORITY) ??
    "Your Area";

  // Keep Sarkhej/Makarba as area when it was wrongly used as city.
  if (
    (rawArea === "Your Area" || rawArea.toLowerCase() === city.toLowerCase()) &&
    townish &&
    townish.toLowerCase() !== city.toLowerCase()
  ) {
    rawArea = townish;
  }
  if (
    (rawArea === "Your Area" || rawArea.toLowerCase() === city.toLowerCase()) &&
    cityField &&
    parentCityForLocality(cityField) &&
    cityField.toLowerCase() !== city.toLowerCase()
  ) {
    rawArea = cityField;
  }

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
  const mappedParent = LOCALITY_TO_PARENT_CITY[lower];
  if (mappedParent) {
    const mappedLower = mappedParent.toLowerCase();
    for (const known of knownCities) {
      if (known.toLowerCase() === mappedLower) return known;
    }
    return mappedParent;
  }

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
  const trimmedCity = city.trim();
  const trimmedArea = area.trim();
  const localityParent = LOCALITY_TO_PARENT_CITY[trimmedCity.toLowerCase()];
  const canonicalCity =
    resolveCanonicalCity(localityParent ?? trimmedCity, knownCities) ??
    localityParent ??
    trimmedCity;

  let nextArea = trimmedArea;
  if (
    !nextArea ||
    PLACEHOLDER_LOCATION_LABELS.has(nextArea.toLowerCase()) ||
    nextArea.toLowerCase() === canonicalCity.toLowerCase()
  ) {
    // Preserve locality (e.g. Sarkhej) in area when city was remapped to Ahmedabad.
    if (localityParent && trimmedCity.toLowerCase() !== canonicalCity.toLowerCase()) {
      nextArea = trimmedCity;
    } else {
      nextArea = trimmedArea || canonicalCity || trimmedCity;
    }
  }

  return {
    area: nextArea,
    city: canonicalCity,
  };
}

export type ReverseGeocodeResult = {
  area: string;
  city: string;
  state?: string;
  pincode?: string;
};

const geocodeCache = new Map<string, ReverseGeocodeResult>();

function cacheResult(key: string, result: ReverseGeocodeResult) {
  geocodeCache.set(key, result);
  return result;
}

function buildGoogleResult(components: Array<{ types: string[]; long_name: string }>): ReverseGeocodeResult {
  const get = (type: string) => components.find((c) => c.types.includes(type))?.long_name;

  let area =
    get("sublocality_level_2") ??
    get("sublocality_level_1") ??
    get("sublocality") ??
    get("neighborhood") ??
    get("locality") ??
    "Your Area";

  let city =
    get("administrative_area_level_2") ??
    get("locality") ??
    "Your City";

  const localityParent = parentCityForLocality(city) ?? parentCityForLocality(area);
  if (localityParent) {
    if (city.toLowerCase() !== localityParent.toLowerCase()) {
      if (!area || area === "Your Area" || area.toLowerCase() === localityParent.toLowerCase()) {
        area = city !== "Your City" ? city : area;
      }
      city = localityParent;
    }
  }

  const state = get("administrative_area_level_1");
  const postal = components.find((c) => c.types.includes("postal_code"))?.long_name;

  return {
    area,
    city,
    state: state || undefined,
    pincode: postal?.replace(/\D/g, "").slice(0, 6) || undefined,
  };
}

function withAdminFields(
  result: { area: string; city: string },
  addr: Record<string, string>,
): ReverseGeocodeResult {
  return {
    ...result,
    state: addr.state?.trim() || undefined,
    pincode: (addr.postcode || "").replace(/\D/g, "").slice(0, 6) || undefined,
  };
}

export async function reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = geocodeCache.get(key);
  if (cached) return cached;

  // Primary: Ola Maps reverse geocode
  try {
    const raw = await olaReverseGeocodeRaw(lat, lng);
    if (raw?.address_components?.length) {
      const result = buildGoogleResult(raw.address_components);
      if (result.area !== "Your Area" || result.city !== "Your City") {
        // Prefer place name as area when components are too coarse
        if (
          raw.name &&
          (result.area === "Your Area" ||
            result.area.toLowerCase() === result.city.toLowerCase())
        ) {
          result.area = raw.name;
        }
        return cacheResult(key, result);
      }
    }
  } catch {
    /* fall through */
  }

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
          return cacheResult(key, withAdminFields({ area, city }, addr));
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
      return cacheResult(key, withAdminFields({ area, city }, addr));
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
