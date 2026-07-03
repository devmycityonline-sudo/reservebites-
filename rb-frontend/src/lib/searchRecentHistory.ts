const STORAGE_KEY = 'rb_recent_searches';

/** Maximum recent search terms persisted in localStorage. */
export const MAX_RECENT_SEARCHES = 8;
const MAX_RECENT = MAX_RECENT_SEARCHES;

function normalize(term: string): string {
  return term.trim().replace(/\s+/g, ' ');
}

export function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
  } catch {
    return [];
  }
}

export function recordRecentSearch(term: string): string[] {
  const cleaned = normalize(term);
  if (cleaned.length < 2) return loadRecentSearches();

  const lower = cleaned.toLowerCase();
  const existing = loadRecentSearches().filter((entry) => entry.toLowerCase() !== lower);
  const next = [cleaned, ...existing].slice(0, MAX_RECENT);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function removeRecentSearch(term: string): string[] {
  const lower = term.toLowerCase();
  const next = loadRecentSearches().filter((entry) => entry.toLowerCase() !== lower);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
