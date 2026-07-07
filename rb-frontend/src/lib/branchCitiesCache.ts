import { publicApi } from "@/services/customerApi";

const SESSION_KEY = "rb_branch_cities_v1";
const CACHE_TTL_MS = 30 * 60 * 1000;

type CachePayload = {
  cities: string[];
  fetchedAt: number;
};

let memoryCache: CachePayload | null = null;
let inflight: Promise<string[]> | null = null;

function readSessionCache(): CachePayload | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachePayload;
    if (!Array.isArray(parsed.cities) || typeof parsed.fetchedAt !== "number") return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionCache(cities: string[]) {
  const payload: CachePayload = { cities, fetchedAt: Date.now() };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  memoryCache = payload;
}

function collectCitiesFromRestaurants(restaurants: Array<{ city?: string; branch_city?: string }>) {
  const cities = new Set<string>();
  for (const restaurant of restaurants) {
    if (restaurant.branch_city?.trim()) cities.add(restaurant.branch_city.trim());
    if (restaurant.city?.trim()) cities.add(restaurant.city.trim());
  }
  return Array.from(cities).sort((a, b) => a.localeCompare(b));
}

async function fetchBranchCities(): Promise<string[]> {
  const response = await publicApi.getPublicRestaurants({ page_size: 100 });
  return collectCitiesFromRestaurants(response.data ?? []);
}

export async function getBranchCities(): Promise<string[]> {
  if (memoryCache && Date.now() - memoryCache.fetchedAt <= CACHE_TTL_MS) {
    return memoryCache.cities;
  }

  const sessionCache = readSessionCache();
  if (sessionCache) {
    memoryCache = sessionCache;
    return sessionCache.cities;
  }

  if (!inflight) {
    inflight = fetchBranchCities()
      .then((cities) => {
        writeSessionCache(cities);
        return cities;
      })
      .finally(() => {
        inflight = null;
      });
  }

  return inflight;
}

export function __resetBranchCitiesCacheForTests() {
  memoryCache = null;
  inflight = null;
  sessionStorage.removeItem(SESSION_KEY);
}
