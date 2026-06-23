import { createContext, useContext, useEffect, useState } from "react";

export interface LocationData {
  lat: number;
  lng: number;
  area: string;
  city: string;
}

type LocationStatus = "idle" | "loading" | "granted" | "denied";

interface LocationContextValue {
  location: LocationData | null;
  status: LocationStatus;
  requestLocation: () => void;
  setManualLocation: (loc: LocationData) => void;
  /** @deprecated use setManualLocation */
  setManualCity: (city: string) => void;
  history: LocationData[];
}

const STORAGE_KEY = "rb_location";
const HISTORY_KEY = "rb_location_history";
const MAX_HISTORY = 2;

function readStored(): LocationData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocationData) : null;
  } catch {
    return null;
  }
}

function readHistory(): LocationData[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as LocationData[]) : [];
  } catch {
    return [];
  }
}

function saveLocation(loc: LocationData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
}

function saveHistory(loc: LocationData) {
  const prev = readHistory();
  // deduplicate by area+city
  const filtered = prev.filter(
    (h) => !(h.area === loc.area && h.city === loc.city)
  );
  const next = [loc, ...filtered].slice(0, MAX_HISTORY);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

// const geocodeCache = new Map<string, { area: string; city: string }>();

// export async function reverseGeocode(
//   lat: number,
//   lng: number
// ): Promise<{ area: string; city: string }> {
//   const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
//   if (geocodeCache.has(key)) return geocodeCache.get(key)!;

//   try {
//     const token = import.meta.env.VITE_LOCATIONIQ_TOKEN;
//     const res = await fetch(
//       // `https://us1.locationiq.com/v1/reverse?key=${token}&lat=${lat}&lon=${lng}&format=json&normalizeaddress=1`,
//       `https://us1.locationiq.com/v1/reverse?key=${token}&lat=${lat}&lon=${lng}&format=json&normalizeaddress=1&addressdetails=1&zoom=16&accept-language=en`,
//       { headers: { "Accept-Language": "en" } }
//     );
//     if (!res.ok) return { area: "Your Area", city: "Your City" };
//     const data = await res.json();
//    const addr = data.address ?? {};

// const rawArea: string =
// addr.name ??
//   addr.neighbourhood ??
//   addr.suburb ??
//   addr.quarter ??
//   addr.residential ??
//   addr.locality ??
//   addr.allotments ??
//   addr.plot ??
//   addr.village ??
//   addr.hamlet ??
//   addr.city_district ??
//   addr.district ??
//   addr.municipality ??
//   addr.town ??
//   addr.industrial_estate ??
//   addr.commercial ??
//   addr.retail ??
//   addr.amenity ??
//   addr.building ??
//   addr.road ??
//   addr.pedestrian ??
//   addr.county ??
//   addr.state_district ??
//   addr.city ??
//   "Your Area";

// const city: string =
//   addr.city ??
//   addr.town ??
//   addr.municipality ??
//   addr.district ??
//   addr.county ??
//   addr.state_district ??
//   addr.state ??
//   "Your City";

// const isJunkArea =
//   /^[A-Z]{0,3}\s*\d+$/.test(rawArea.trim()) ||
//   /^(NH|SH|MDR|ODR|VR)\s*\d+/i.test(rawArea.trim());
// const area = isJunkArea ? (addr.city ?? addr.town ?? city) : rawArea.trim();

    

//     const result = { area, city };
//     geocodeCache.set(key, result);
//     return result;
//   } catch {
//     return { area: "Your Area", city: "Your City" };
//   }
// }


function extractArea(addr: Record<string, string>): { rawArea: string; city: string } {
  const rawArea: string =
    addr.name ??
    addr.neighbourhood ??
    addr.suburb ??
    addr.quarter ??
    addr.residential ??
    addr.locality ??
    addr.allotments ??
    addr.plot ??
    addr.hamlet ??
    addr.village ??
    addr.city_district ??
    addr.district ??
    addr.municipality ??
    addr.town ??
    addr.industrial_estate ??
    addr.commercial ??
    addr.retail ??
    addr.amenity ??
    addr.building ??
    addr.road ??
    addr.pedestrian ??
    addr.county ??
    addr.state_district ??
    addr.city ??
    "Your Area";

  const city: string =
    addr.city ??
    addr.town ??
    addr.municipality ??
    addr.district ??
    addr.county ??
    addr.state_district ??
    addr.state ??
    "Your City";

  return { rawArea, city };
}

function cleanArea(rawArea: string, city: string, addr: Record<string, string>): string {
  const isJunk =
    /^[A-Z]{0,3}\s*\d+$/.test(rawArea.trim()) ||
    /^(NH|SH|MDR|ODR|VR)\s*\d+/i.test(rawArea.trim()) ||
    rawArea === "Your Area";
  return isJunk ? (addr.city ?? addr.town ?? city) : rawArea.trim();
}

const geocodeCache = new Map<string, { area: string; city: string }>();

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ area: string; city: string }> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (geocodeCache.has(key)) return geocodeCache.get(key)!;

  // ── Attempt 1: LocationIQ zoom=18 ─────────────────────────────────────────
  try {
    const token = import.meta.env.VITE_LOCATIONIQ_TOKEN;
    const res = await fetch(
      `https://us1.locationiq.com/v1/reverse?key=${token}&lat=${lat}&lon=${lng}&format=json&normalizeaddress=1&addressdetails=1&zoom=18&accept-language=en`,
      { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(6000) }
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data.address ?? {};
      const { rawArea, city } = extractArea(addr);
      const area = cleanArea(rawArea, city, addr);

      // Only accept if meaningful — not just city/state level
      const isVague =
        area === city ||
        area === addr.state ||
        area === addr.state_district ||
        area === "Your Area";

      if (!isVague) {
        const result = { area, city };
        geocodeCache.set(key, result);
        return result;
      }
    }
  } catch { /* fall through */ }

  // ── Attempt 2: Nominatim (OpenStreetMap) — best suburb coverage ───────────
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&addressdetails=1&zoom=18&namedetails=1`,
      {
        headers: { "Accept-Language": "en", "User-Agent": "ReserveBites/1.0" },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data.address ?? {};
      const nameDetails = data.namedetails ?? {};

      // namedetails has actual OSM contributor name — often the real locality
      const osmName: string | undefined =
        nameDetails["name:en"] ?? nameDetails["name"] ?? undefined;
      if (osmName && !addr.neighbourhood && !addr.suburb) {
        addr.neighbourhood = osmName;
      }

      const { rawArea, city } = extractArea(addr);
      const area = cleanArea(rawArea, city, addr);
      const result = { area, city };
      geocodeCache.set(key, result);
      return result;
    }
  } catch { /* fall through */ }

  // ── Attempt 3: Google Maps (only if key available) ────────────────────────
  try {
    const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (googleKey) {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${googleKey}&language=en&result_type=sublocality|neighborhood|locality`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.status === "OK" && data.results?.length > 0) {
          const components = data.results[0].address_components ?? [];
          const get = (type: string) =>
            components.find((c: { types: string[]; long_name: string }) =>
              c.types.includes(type)
            )?.long_name;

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
            get("administrative_area_level_1") ??
            "Your City";

          const result = { area, city };
          geocodeCache.set(key, result);
          return result;
        }
      }
    }
  } catch { /* fall through */ }

  return { area: "Your Area", city: "Your City" };
}

const LocationContext = createContext<LocationContextValue | null>(null);

export const LocationProvider = ({ children }: { children: React.ReactNode }) => {
  const [location, setLocationState] = useState<LocationData | null>(readStored);
  const [status, setStatus] = useState<LocationStatus>(readStored() ? "granted" : "idle");
  const [history, setHistory] = useState<LocationData[]>(readHistory());

  const persist = (loc: LocationData) => {
    setLocationState(loc);
    setStatus("granted");
    saveLocation(loc);
    saveHistory(loc);
    setHistory(readHistory());
  };

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setStatus("denied");
      return;
    }

    const ipFallback = async () => {
      try {
        const res = await fetch("https://ipapi.co/json/");
        if (!res.ok) {
          setStatus("denied");
          return;
        }

        const data = await res.json();

        if (data.city) {
          persist({
            lat: data.latitude,
            lng: data.longitude,
            area: data.city,
            city: data.region ?? data.city,
          });
        } else {
          setStatus("denied");
        }
      } catch {
        setStatus("denied");
      }
    };

    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        const { area, city } = await reverseGeocode(lat, lng);
        persist({ lat, lng, area, city });
      },
      async () => {
        await ipFallback();
      }
    );
  };

  const setManualLocation = (loc: LocationData) => {
    persist(loc);
  };

  const setManualCity = (city: string) => {
    persist({ lat: 0, lng: 0, area: city, city });
  };

  // On first load: if nothing in storage, try GPS
  useEffect(() => {
    if (!readStored()) {
      requestLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <LocationContext.Provider
      value={{ location, status, requestLocation, setManualLocation, setManualCity, history }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation2 = () => {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation2 must be used within LocationProvider");
  return ctx;
};
