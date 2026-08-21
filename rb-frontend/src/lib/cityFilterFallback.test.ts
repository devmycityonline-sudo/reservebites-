import { describe, expect, it } from "vitest";

import { mergeCityBrowseFallback } from "@/lib/cityFilterFallback";

describe("mergeCityBrowseFallback", () => {
  it("returns the previous reference when fallback content is unchanged", () => {
    const previous = {
      active: true as const,
      reason: "city_not_in_service_area" as const,
      requestedCity: "Surat",
      resultsCityLabel: "Ahmedabad",
    };
    const next = {
      active: true as const,
      reason: "city_not_in_service_area" as const,
      requestedCity: "Surat",
      resultsCityLabel: "Ahmedabad",
    };
    expect(mergeCityBrowseFallback(previous, next)).toBe(previous);
  });
});
