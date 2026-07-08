import { describe, expect, it } from "vitest";

import {
  cleanAreaLabel,
  extractAreaFromAddress,
  isVagueArea,
  resolveCanonicalCity,
} from "@/lib/reverseGeocode";

describe("extractAreaFromAddress", () => {
  it("prefers suburb and neighbourhood over road", () => {
    const result = extractAreaFromAddress({
      road: "NH48",
      suburb: "Navrangpura",
      city: "Ahmedabad",
      state: "Gujarat",
    });
    expect(result.rawArea).toBe("Navrangpura");
    expect(result.city).toBe("Ahmedabad");
  });

  it("never uses state as city", () => {
    const result = extractAreaFromAddress({
      neighbourhood: "Sector 21",
      state: "Gujarat",
      state_district: "Gandhinagar",
    });
    expect(result.city).toBe("Gandhinagar");
    expect(result.city).not.toBe("Gujarat");
  });

  it("maps Sarkhej town to Ahmedabad city and keeps locality as area", () => {
    const result = extractAreaFromAddress({
      suburb: "Makarba",
      town: "Sarkhej",
      state_district: "Ahmedabad",
      state: "Gujarat",
    });
    expect(result.city).toBe("Ahmedabad");
    expect(result.rawArea).toBe("Makarba");
  });

  it("maps city=Sarkhej to Ahmadabad parent city", () => {
    const result = extractAreaFromAddress({
      city: "Sarkhej",
      state_district: "Ahmedabad",
      state: "Gujarat",
    });
    expect(result.city).toBe("Ahmedabad");
    expect(result.rawArea.toLowerCase()).toBe("sarkhej");
  });
});

describe("cleanAreaLabel", () => {
  it("replaces highway junk with city-level label", () => {
    const area = cleanAreaLabel("NH48", "Ahmedabad", {
      road: "NH48",
      city: "Ahmedabad",
    });
    expect(area).toBe("Ahmedabad");
  });
});

describe("isVagueArea", () => {
  it("flags city-level area labels as vague", () => {
    expect(isVagueArea("Ahmedabad", "Ahmedabad", { city: "Ahmedabad" })).toBe(true);
  });
});

describe("resolveCanonicalCity", () => {
  const known = ["Mumbai", "Ahmedabad", "Bengaluru"];

  it("matches exact city names case-insensitively", () => {
    expect(resolveCanonicalCity("ahmedabad", known)).toBe("Ahmedabad");
  });

  it("matches partial city names in either direction", () => {
    expect(resolveCanonicalCity("New Mumbai", ["Mumbai"])).toBe("Mumbai");
  });

  it("maps Ahmedabad localities to Ahmedabad", () => {
    expect(resolveCanonicalCity("Sarkhej", known)).toBe("Ahmedabad");
    expect(resolveCanonicalCity("Makarba", known)).toBe("Ahmedabad");
  });

  it("returns undefined when geocoded city cannot be confirmed", () => {
    expect(resolveCanonicalCity("Gujarat", known)).toBeUndefined();
    expect(resolveCanonicalCity("Your City", known)).toBeUndefined();
  });
});
