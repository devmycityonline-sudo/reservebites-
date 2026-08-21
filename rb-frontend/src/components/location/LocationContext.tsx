import { createContext, useContext, useEffect, useState } from "react";

import { CITIES_BY_STATE } from "@/constants/indianGeo";
import { getBranchCities } from "@/lib/branchCitiesCache";
import {
  GEOLOCATION_OPTIONS,
  normalizeGeocodedLocation,
  reverseGeocode,
} from "@/lib/reverseGeocode";

const KNOWN_INDIA_CITIES = Object.values(CITIES_BY_STATE).flat();

export type { LocationData } from "@/lib/locationTypes";
export { GEOLOCATION_OPTIONS, reverseGeocode } from "@/lib/reverseGeocode";

import type { LocationData, LocationFailureReason } from "@/lib/locationTypes";
import type { CityBrowseFallbackState } from "@/lib/cityFilterFallback";

type LocationStatus = "idle" | "loading" | "granted" | "denied";

interface LocationContextValue {
  location: LocationData | null;
  status: LocationStatus;
  locationFailureReason: LocationFailureReason;
  requestLocation: () => void;
  setManualLocation: (loc: LocationData) => void;
  /** @deprecated use setManualLocation */
  setManualCity: (city: string) => void;
  history: LocationData[];
  openLocationPicker: () => void;
  locationPickerRequestId: number;
  cityBrowseFallback: CityBrowseFallbackState | null;
  setCityBrowseFallback: (state: CityBrowseFallbackState | null) => void;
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
  const filtered = prev.filter((h) => !(h.area === loc.area && h.city === loc.city));
  const next = [loc, ...filtered].slice(0, MAX_HISTORY);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

async function resolveLocationFromCoords(lat: number, lng: number): Promise<LocationData> {
  const geocoded = await reverseGeocode(lat, lng);
  const branchCities = await getBranchCities().catch(() => [] as string[]);
  const knownCities = [...new Set([...KNOWN_INDIA_CITIES, ...branchCities])];
  const normalized = normalizeGeocodedLocation(geocoded.area, geocoded.city, knownCities);
  return { lat, lng, area: normalized.area, city: normalized.city };
}

const LocationContext = createContext<LocationContextValue | null>(null);

export const LocationProvider = ({ children }: { children: React.ReactNode }) => {
  const [location, setLocationState] = useState<LocationData | null>(readStored);
  const [status, setStatus] = useState<LocationStatus>(readStored() ? "granted" : "idle");
  const [history, setHistory] = useState<LocationData[]>(readHistory());
  const [locationPickerRequestId, setLocationPickerRequestId] = useState(0);
  const [cityBrowseFallback, setCityBrowseFallback] = useState<CityBrowseFallbackState | null>(null);
  const [locationFailureReason, setLocationFailureReason] = useState<LocationFailureReason>(null);

  const persist = (loc: LocationData, confirmed: boolean) => {
    const next = { ...loc, confirmed };
    setLocationState(next);
    setStatus("granted");
    setLocationFailureReason(null);
    saveLocation(next);
    saveHistory(next);
    setHistory(readHistory());
  };

  const openLocationPicker = () => {
    setLocationPickerRequestId((current) => current + 1);
  };

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setStatus("denied");
      setLocationFailureReason("unavailable");
      return;
    }

    const ipFallback = async () => {
      try {
        const res = await fetch("https://ipapi.co/json/");
        if (!res.ok) {
          setStatus("denied");
          setLocationFailureReason("ip_lookup_failed");
          return;
        }

        const data = await res.json();
        if (data.latitude != null && data.longitude != null) {
          const loc = await resolveLocationFromCoords(Number(data.latitude), Number(data.longitude));
          persist(loc, false);
        } else {
          setStatus("denied");
          setLocationFailureReason("ip_lookup_failed");
        }
      } catch {
        setStatus("denied");
        setLocationFailureReason("ip_lookup_failed");
      }
    };

    setStatus("loading");
    setLocationFailureReason(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        const loc = await resolveLocationFromCoords(lat, lng);
        persist(loc, false);
      },
      async (error) => {
        setLocationFailureReason(error?.code === 1 ? "permission_denied" : "unavailable");
        await ipFallback();
      },
      GEOLOCATION_OPTIONS,
    );
  };

  const setManualLocation = (loc: LocationData) => {
    persist(loc, true);
  };

  const setManualCity = (city: string) => {
    persist({ lat: 0, lng: 0, area: city, city }, true);
  };

  useEffect(() => {
    setCityBrowseFallback(null);
  }, [location?.area, location?.city, location?.lat, location?.lng]);

  useEffect(() => {
    if (!readStored()) {
      requestLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <LocationContext.Provider
      value={{
        location,
        status,
        locationFailureReason,
        requestLocation,
        setManualLocation,
        setManualCity,
        history,
        openLocationPicker,
        locationPickerRequestId,
        cityBrowseFallback,
        setCityBrowseFallback,
      }}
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
