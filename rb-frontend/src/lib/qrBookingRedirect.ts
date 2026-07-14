import { resolvePublicTable } from '@/services/tablesService';
import { walkinApi } from '@/services/walkinApi';
import type { RestaurantCard } from '@/types/customer';

export type BookingScanTarget = {
  slug: string;
  branchId: number;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pickBranchForSlug(restaurants: RestaurantCard[], slug: string): BookingScanTarget | null {
  const matches = restaurants.filter((r) => r.slug === slug);
  if (matches.length === 0) return null;
  const preferred = matches.find((r) => r.primary_branch?.id === r.branch_id) ?? matches[0];
  return { slug: preferred.slug, branchId: preferred.branch_id };
}

function resolveFromNumericId(
  numericId: number,
  restaurants: RestaurantCard[],
): BookingScanTarget | null {
  const byRestaurantId = restaurants.filter((r) => r.id === numericId);
  if (byRestaurantId.length === 1) {
    return { slug: byRestaurantId[0].slug, branchId: byRestaurantId[0].branch_id };
  }
  if (byRestaurantId.length > 1) {
    const preferred =
      byRestaurantId.find((r) => r.primary_branch?.id === r.branch_id) ?? byRestaurantId[0];
    return { slug: preferred.slug, branchId: preferred.branch_id };
  }

  const byBranchId = restaurants.find((r) => r.branch_id === numericId);
  if (byBranchId) {
    return { slug: byBranchId.slug, branchId: byBranchId.branch_id };
  }

  return null;
}

function parseRestaurantPath(
  pathname: string,
  searchParams: URLSearchParams,
  restaurants: RestaurantCard[],
): BookingScanTarget | null {
  const restaurantMatch = pathname.match(/\/restaurant\/([^/?#]+)/i);
  if (!restaurantMatch) return null;

  const slug = decodeURIComponent(restaurantMatch[1]);
  if (!slug || /^\d+$/.test(slug)) {
    const numericSlug = Number(slug);
    if (Number.isFinite(numericSlug)) {
      return resolveFromNumericId(numericSlug, restaurants);
    }
    return null;
  }

  const branchParam = searchParams.get('branch');
  const branchId = branchParam ? Number(branchParam) : NaN;
  if (Number.isFinite(branchId) && branchId > 0) {
    return { slug, branchId };
  }

  return pickBranchForSlug(restaurants, slug);
}

function extractTableToken(pathname: string): string | null {
  const match = pathname.match(/\/table\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : null;
}

function extractWalkinToken(pathname: string): string | null {
  if (/\/walkin\/status\//i.test(pathname)) return null;
  const match = pathname.match(/\/walkin\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Sync resolution from URL shape or dine-in restaurant list (no network). */
export function resolveBookingScanFromLocal(
  code: string,
  restaurants: RestaurantCard[],
): BookingScanTarget | null {
  const cleaned = code.trim();
  if (!cleaned) return null;

  try {
    const url = cleaned.startsWith('http')
      ? new URL(cleaned)
      : cleaned.startsWith('/')
        ? new URL(cleaned, 'https://reservebites.local')
        : null;

    if (url) {
      const fromRestaurant = parseRestaurantPath(url.pathname, url.searchParams, restaurants);
      if (fromRestaurant) return fromRestaurant;
    }
  } catch {
    // fall through to non-URL parsing
  }

  if (UUID_RE.test(cleaned)) {
    return null;
  }

  const numericMatch = cleaned.match(/\d+/);
  if (numericMatch && /^\d+$/.test(cleaned)) {
    const numericId = Number(numericMatch[0]);
    if (Number.isFinite(numericId)) {
      const fromNumeric = resolveFromNumericId(numericId, restaurants);
      if (fromNumeric) return fromNumeric;
    }
  }

  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(cleaned) && !/^\d+$/.test(cleaned)) {
    return pickBranchForSlug(restaurants, cleaned);
  }

  if (numericMatch) {
    const numericId = Number(numericMatch[0]);
    if (Number.isFinite(numericId)) {
      return resolveFromNumericId(numericId, restaurants);
    }
  }

  return null;
}

async function resolveFromTableToken(token: string): Promise<BookingScanTarget | null> {
  const table = await resolvePublicTable(token);
  if (!table.restaurant_slug || !table.branch_id) return null;
  return { slug: table.restaurant_slug, branchId: table.branch_id };
}

async function resolveFromWalkinToken(token: string): Promise<BookingScanTarget | null> {
  const branch = await walkinApi.getPublicBranch(token);
  if (!branch.restaurant_slug || !branch.id) return null;
  return { slug: branch.restaurant_slug, branchId: branch.id };
}

function extractApiTokens(code: string): { tableToken?: string; walkinToken?: string } {
  const cleaned = code.trim();
  const tokens: { tableToken?: string; walkinToken?: string } = {};

  if (UUID_RE.test(cleaned)) {
    tokens.tableToken = cleaned;
    return tokens;
  }

  try {
    const url = cleaned.startsWith('http')
      ? new URL(cleaned)
      : cleaned.startsWith('/')
        ? new URL(cleaned, 'https://reservebites.local')
        : null;
    if (!url) return tokens;

    const tableToken = extractTableToken(url.pathname);
    if (tableToken) tokens.tableToken = tableToken;

    const walkinToken = extractWalkinToken(url.pathname);
    if (walkinToken) tokens.walkinToken = walkinToken;
  } catch {
    // ignore malformed URLs
  }

  return tokens;
}

/** Resolve QR / manual code to restaurant slug + branch for reservation redirect. */
export async function resolveBookingScanTarget(
  code: string,
  restaurants: RestaurantCard[],
): Promise<BookingScanTarget | null> {
  const local = resolveBookingScanFromLocal(code, restaurants);
  if (local) return local;

  const { tableToken, walkinToken } = extractApiTokens(code);
  if (tableToken) {
    try {
      return await resolveFromTableToken(tableToken);
    } catch {
      return null;
    }
  }
  if (walkinToken) {
    try {
      return await resolveFromWalkinToken(walkinToken);
    } catch {
      return null;
    }
  }

  return null;
}

export function buildRestaurantReservePath(slug: string, branchId: number): string {
  const params = new URLSearchParams();
  params.set('branch', String(branchId));
  params.set('mode', 'dine-in');
  return `/restaurant/${slug}/reserve?${params.toString()}`;
}

export function buildRestaurantDetailPath(
  slug: string,
  branchId: number | null | undefined,
  mode: string = 'dine-in',
): string {
  const cleanSlug = slug.trim();
  const params = new URLSearchParams();
  if (branchId) params.set('branch', String(branchId));
  if (mode) params.set('mode', mode);
  const query = params.toString();
  return query ? `/restaurant/${cleanSlug}?${query}` : `/restaurant/${cleanSlug}`;
}

export type RestaurantReserveNavigation =
  | { ok: true; path: string }
  | { ok: false; error: string };

/** Used by RestaurantDetail "Book for Later" and other dine-in reserve entry points. */
export function resolveRestaurantReserveNavigation(
  slug: string | undefined | null,
  branchId: number | null | undefined,
): RestaurantReserveNavigation {
  const cleanSlug = slug?.trim();
  if (!cleanSlug) {
    return { ok: false, error: 'Restaurant not found.' };
  }
  if (!branchId) {
    return { ok: false, error: 'Select a branch to book a table.' };
  }
  return { ok: true, path: buildRestaurantReservePath(cleanSlug, branchId) };
}
