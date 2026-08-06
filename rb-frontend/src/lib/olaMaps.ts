/** Ola Maps Places API — autocomplete + reverse geocode. */

const OLA_PLACES_BASE = "https://api.olamaps.io/places/v1";

export type OlaAddressComponent = {
  types: string[];
  short_name: string;
  long_name: string;
};

export type OlaPlaceSuggestion = {
  placeId: string;
  mainText: string;
  secondaryText: string;
  description: string;
  lat: number;
  lng: number;
  area: string;
  city: string;
  state: string;
  pincode: string;
};

export type OlaReverseGeocodeRaw = {
  formatted_address?: string;
  name?: string;
  address_components?: OlaAddressComponent[];
  geometry?: { location?: { lat: number; lng: number } };
};

export function getOlaMapsApiKey(): string {
  return (import.meta.env.VITE_OLA_MAPS_API_KEY ?? "").trim();
}

function isFiniteCoord(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function extractPincode(values: string[]): string {
  const hit = values.find((v) => /^\d{6}$/.test(v.trim()));
  return hit?.replace(/\D/g, "").slice(0, 6) ?? "";
}

function parseTermsAddress(terms: Array<{ value?: string }> | undefined): {
  area: string;
  city: string;
  state: string;
  pincode: string;
} {
  const values = (terms ?? [])
    .map((t) => (t.value ?? "").trim())
    .filter(Boolean)
    .filter((v) => !/^india$/i.test(v));

  const pincode = extractPincode(values);
  const withoutPin = values.filter((v) => v !== pincode);

  // Typical: [place..., city, state] or [place..., city, state, pin]
  const state = withoutPin.length >= 2 ? withoutPin[withoutPin.length - 1] : "";
  const city = withoutPin.length >= 2 ? withoutPin[withoutPin.length - 2] : withoutPin[0] ?? "";
  const areaParts = withoutPin.length > 2 ? withoutPin.slice(0, -2) : withoutPin.slice(0, 1);
  const area = areaParts[0] ?? city;

  return { area, city, state, pincode };
}

type OlaPrediction = {
  place_id?: string;
  description?: string;
  geometry?: { location?: { lat?: number; lng?: number } };
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
  terms?: Array<{ value?: string }>;
};

function mapPrediction(p: OlaPrediction): OlaPlaceSuggestion | null {
  const lat = p.geometry?.location?.lat;
  const lng = p.geometry?.location?.lng;
  if (!isFiniteCoord(lat) || !isFiniteCoord(lng)) return null;

  const parsed = parseTermsAddress(p.terms);
  const mainText = p.structured_formatting?.main_text?.trim() || parsed.area;
  const secondaryText = p.structured_formatting?.secondary_text?.trim() || "";
  const description = p.description?.trim() || [mainText, secondaryText].filter(Boolean).join(", ");

  return {
    placeId: p.place_id || `${lat},${lng}`,
    mainText,
    secondaryText,
    description,
    lat,
    lng,
    area: mainText || parsed.area,
    city: parsed.city,
    state: parsed.state,
    pincode: parsed.pincode,
  };
}

/** Debounced callers should pass AbortSignal to cancel in-flight searches. */
export async function olaAutocomplete(
  input: string,
  options?: { signal?: AbortSignal; limit?: number },
): Promise<OlaPlaceSuggestion[]> {
  const key = getOlaMapsApiKey();
  const q = input.trim();
  if (!key || q.length < 2) return [];

  const url = new URL(`${OLA_PLACES_BASE}/autocomplete`);
  url.searchParams.set("input", q);
  url.searchParams.set("api_key", key);

  const res = await fetch(url.toString(), {
    signal: options?.signal ?? AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    status?: string;
    predictions?: OlaPrediction[];
  };
  if ((data.status ?? "").toLowerCase() !== "ok" || !Array.isArray(data.predictions)) {
    return [];
  }

  const limit = options?.limit ?? 8;
  return data.predictions
    .map(mapPrediction)
    .filter((p): p is OlaPlaceSuggestion => p != null)
    .slice(0, limit);
}

export async function olaReverseGeocodeRaw(
  lat: number,
  lng: number,
  options?: { signal?: AbortSignal },
): Promise<OlaReverseGeocodeRaw | null> {
  const key = getOlaMapsApiKey();
  if (!key || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const url = new URL(`${OLA_PLACES_BASE}/reverse-geocode`);
  url.searchParams.set("latlng", `${lat},${lng}`);
  url.searchParams.set("api_key", key);

  const res = await fetch(url.toString(), {
    signal: options?.signal ?? AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    status?: string;
    results?: OlaReverseGeocodeRaw[];
  };
  const status = (data.status ?? "").toLowerCase();
  if (status && status !== "ok") return null;
  return data.results?.[0] ?? null;
}

/** Forward-geocode an address string (e.g. "395010 India") to coordinates. */
export async function olaGeocodeAddress(
  address: string,
  options?: { signal?: AbortSignal },
): Promise<{ lat: number; lng: number } | null> {
  const key = getOlaMapsApiKey();
  const q = address.trim();
  if (!key || !q) return null;

  const url = new URL(`${OLA_PLACES_BASE}/geocode`);
  url.searchParams.set("address", q);
  url.searchParams.set("api_key", key);

  const res = await fetch(url.toString(), {
    signal: options?.signal ?? AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    status?: string;
    geocodingResults?: Array<{ geometry?: { location?: { lat?: number; lng?: number } } }>;
    results?: Array<{ geometry?: { location?: { lat?: number; lng?: number } } }>;
  };
  const status = (data.status ?? "").toLowerCase();
  if (status && status !== "ok") return null;

  const hit = data.geocodingResults?.[0] ?? data.results?.[0];
  const lat = hit?.geometry?.location?.lat;
  const lng = hit?.geometry?.location?.lng;
  if (!isFiniteCoord(lat) || !isFiniteCoord(lng)) return null;
  return { lat, lng };
}

/**
 * Prefer the most specific neighbourhood / sublocality component from an Ola
 * reverse-geocode payload.
 */
export function extractOlaNeighbourhood(raw: OlaReverseGeocodeRaw | null | undefined): string {
  if (!raw) return "";
  const components = raw.address_components ?? [];
  const priority = [
    "neighborhood",
    "neighbourhood",
    "sublocality_level_2",
    "sublocality_level_1",
    "sublocality",
  ];
  for (const type of priority) {
    const hit = components.find((c) => c.types?.includes(type));
    const name = (hit?.long_name || hit?.short_name || "").trim();
    if (name) return name;
  }
  return (raw.name || "").trim();
}

export function mapsLinkForCoords(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}
