import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { LocationData } from "@/lib/locationTypes";
import {
  dismissLocationConfirmBanner,
  getHeaderLocationDisplay,
  getLocationConfirmBannerMessage,
  isLocationUserConfirmed,
  shouldShowLocationConfirmBanner,
  LOCATION_CONFIRM_BANNER_SESSION_KEY,
} from "@/lib/headerLocationDisplay";

const sampleLocation: LocationData = {
  lat: 23.02,
  lng: 72.57,
  area: "Satellite",
  city: "Ahmedabad",
  confirmed: false,
};

describe("headerLocationDisplay", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("shows an honest CTA when geolocation is denied and no location is saved", () => {
    expect(getHeaderLocationDisplay(null, "denied")).toEqual({
      primaryLabel: "Select your location",
      citySuffix: null,
      deliverToPrefix: false,
      headerPrefix: null,
      emphasizeChange: true,
      isUnconfirmedGuess: false,
      isBrowseFallback: false,
    });
  });

  it("shows detecting state while location is loading", () => {
    expect(getHeaderLocationDisplay(null, "loading").primaryLabel).toBe("Detecting…");
  });

  it("emphasizes change affordance for auto-detected locations", () => {
    expect(getHeaderLocationDisplay(sampleLocation, "granted")).toMatchObject({
      primaryLabel: "Satellite",
      citySuffix: "Ahmedabad",
      deliverToPrefix: true,
      headerPrefix: null,
      emphasizeChange: true,
      isUnconfirmedGuess: true,
      isBrowseFallback: false,
    });
  });

  it("treats user-confirmed and legacy stored locations as settled", () => {
    expect(isLocationUserConfirmed({ ...sampleLocation, confirmed: true })).toBe(true);
    expect(isLocationUserConfirmed({ ...sampleLocation, confirmed: undefined })).toBe(true);
    expect(isLocationUserConfirmed({ ...sampleLocation, confirmed: false })).toBe(false);
  });

  it("keeps the normal deliver-to label for confirmed locations", () => {
    expect(getHeaderLocationDisplay({ ...sampleLocation, confirmed: true }, "granted")).toMatchObject({
      emphasizeChange: false,
      isUnconfirmedGuess: false,
    });
  });

  it("shows the homepage banner for unconfirmed locations until dismissed", () => {
    expect(shouldShowLocationConfirmBanner(sampleLocation, "granted")).toBe(true);
    dismissLocationConfirmBanner();
    expect(sessionStorage.getItem(LOCATION_CONFIRM_BANNER_SESSION_KEY)).toBe("1");
    expect(shouldShowLocationConfirmBanner(sampleLocation, "granted")).toBe(false);
  });

  it("does not show the banner while loading or for confirmed locations", () => {
    expect(shouldShowLocationConfirmBanner(sampleLocation, "loading")).toBe(false);
    expect(
      shouldShowLocationConfirmBanner({ ...sampleLocation, confirmed: true }, "granted"),
    ).toBe(false);
  });

  it("builds a banner message that points users to change location", () => {
    expect(getLocationConfirmBannerMessage(sampleLocation)).toBe(
      "Delivering to Satellite, Ahmedabad — not right? Tap to change your location.",
    );
  });
});
