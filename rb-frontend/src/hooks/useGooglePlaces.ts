import { useCallback } from "react";

import { olaAutocomplete } from "@/lib/olaMaps";

export type PlaceSearchType = "state" | "city" | "area";

/**
 * Place-name suggestions via Ola Maps autocomplete.
 * Prefer LocationSearch / Header for full lat/lng picks.
 */
export function useGooglePlaces() {
  const searchPlaces = useCallback(async (
    query: string,
    type: PlaceSearchType,
    filterState?: string,
    filterCity?: string,
  ): Promise<string[]> => {
    if (!query.trim()) return [];

    let searchQuery = query.trim();
    if (type === "city" && filterState) {
      searchQuery = `${searchQuery}, ${filterState}, India`;
    }
    if (type === "area" && filterCity) {
      searchQuery = `${searchQuery}, ${filterCity}, India`;
    }

    try {
      const predictions = await olaAutocomplete(searchQuery, { limit: 8 });
      const names = predictions.map((p) => {
        if (type === "state") return p.state || p.mainText;
        if (type === "city") return p.city || p.mainText;
        return p.area || p.mainText;
      }).filter(Boolean);
      return [...new Set(names)];
    } catch {
      return [];
    }
  }, []);

  return { searchPlaces };
}
