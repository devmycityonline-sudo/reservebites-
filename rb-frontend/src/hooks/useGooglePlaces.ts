import { useCallback } from "react";

export type PlaceSearchType = "state" | "city" | "area";

function waitForGoogleMaps(timeoutMs = 10000): Promise<void> {
  if (window.google?.maps?.places) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      if (window.google?.maps?.places) {
        window.clearInterval(interval);
        resolve();
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        window.clearInterval(interval);
        reject(new Error("Google Maps Places API failed to load"));
      }
    }, 100);
  });
}

export function useGooglePlaces() {
  const searchPlaces = useCallback(async (
    query: string,
    type: PlaceSearchType,
    filterState?: string,
    filterCity?: string,
  ): Promise<string[]> => {
    if (!query.trim()) return [];

    try {
      await waitForGoogleMaps();
    } catch {
      return [];
    }

    if (!window.google?.maps?.places) return [];

    const service = new window.google.maps.places.AutocompleteService();

    let searchQuery = query.trim();
    if (type === "city" && filterState) {
      searchQuery = `${searchQuery}, ${filterState}, India`;
    }
    if (type === "area" && filterCity) {
      searchQuery = `${searchQuery}, ${filterCity}, India`;
    }

    const getTypesList = (): string[] => {
      if (type === "state") return ["administrative_area_level_1"];
      if (type === "city") return ["locality", "administrative_area_level_2"];
      return ["sublocality_level_1", "neighborhood"];
    };

    const extractName = (prediction: google.maps.places.AutocompletePrediction): string | undefined => {
      if (type === "state") {
        return prediction.structured_formatting?.main_text;
      }
      return prediction.terms[0]?.value;
    };

    const callForType = (placeType: string): Promise<string[]> =>
      new Promise((resolve) => {
        service.getPlacePredictions(
          {
            input: searchQuery,
            componentRestrictions: { country: "in" },
            types: [placeType],
          },
          (predictions, status) => {
            if (
              status !== window.google.maps.places.PlacesServiceStatus.OK ||
              !predictions
            ) {
              resolve([]);
              return;
            }

            const names = predictions
              .map(extractName)
              .filter((name): name is string => Boolean(name));

            resolve(names);
          },
        );
      });

    const typesList = getTypesList();
    const allResults = await Promise.all(typesList.map(callForType));
    return [...new Set(allResults.flat())];
  }, []);

  return { searchPlaces };
}
