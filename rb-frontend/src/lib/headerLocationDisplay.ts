import type { CityBrowseFallbackState } from "@/lib/cityFilterFallback";
import type { LocationData, LocationFailureReason } from "@/lib/locationTypes";

export type LocationStatus = "idle" | "loading" | "granted" | "denied";

export type LocationStatus = "idle" | "loading" | "granted" | "denied";

export type HeaderLocationDisplay = {
  primaryLabel: string;
  citySuffix: string | null;
  deliverToPrefix: boolean;
  headerPrefix: string | null;
  emphasizeChange: boolean;
  isUnconfirmedGuess: boolean;
  isBrowseFallback: boolean;
};

/** Legacy stored locations without `confirmed` are treated as user-confirmed. */
export function isLocationUserConfirmed(location: LocationData | null): boolean {
  if (!location) return false;
  return location.confirmed !== false;
}

export function getHeaderLocationDisplay(
  location: LocationData | null,
  status: LocationStatus,
  cityBrowseFallback?: CityBrowseFallbackState | null,
  locationFailureReason: LocationFailureReason = null,
): HeaderLocationDisplay {
  if (cityBrowseFallback?.active) {
    const showingLabel = cityBrowseFallback.resultsCityLabel ?? 'All areas';
    return {
      primaryLabel: showingLabel,
      citySuffix: null,
      deliverToPrefix: false,
      headerPrefix: 'Showing in',
      emphasizeChange: true,
      isUnconfirmedGuess: false,
      isBrowseFallback: true,
    };
  }

  if (status === 'loading') {
    return {
      primaryLabel: 'Detecting…',
      citySuffix: null,
      deliverToPrefix: false,
      headerPrefix: null,
      emphasizeChange: false,
      isUnconfirmedGuess: false,
      isBrowseFallback: false,
    };
  }

  if (!location || status === 'denied') {
    const primaryLabel =
      locationFailureReason === 'permission_denied'
        ? 'Location access blocked'
        : locationFailureReason === 'ip_lookup_failed'
          ? "Couldn't detect location"
          : 'Select your location';
    return {
      primaryLabel,
      citySuffix: null,
      deliverToPrefix: false,
      headerPrefix: null,
      emphasizeChange: true,
      isUnconfirmedGuess: false,
      isBrowseFallback: false,
    };
  }

  const isUnconfirmedGuess = !isLocationUserConfirmed(location);
  const citySuffix =
    location.city && location.city !== location.area ? location.city : null;

  return {
    primaryLabel: location.area,
    citySuffix,
    deliverToPrefix: true,
    headerPrefix: null,
    emphasizeChange: isUnconfirmedGuess,
    isUnconfirmedGuess,
    isBrowseFallback: false,
  };
}

export const LOCATION_CONFIRM_BANNER_SESSION_KEY = "rb_location_confirm_banner_dismissed";

export function getLocationConfirmBannerMessage(location: LocationData): string {
  const citySuffix =
    location.city && location.city !== location.area ? `, ${location.city}` : "";
  return `Delivering to ${location.area}${citySuffix} — not right? Tap to change your location.`;
}

export function isLocationConfirmBannerDismissed(): boolean {
  try {
    return sessionStorage.getItem(LOCATION_CONFIRM_BANNER_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissLocationConfirmBanner(): void {
  try {
    sessionStorage.setItem(LOCATION_CONFIRM_BANNER_SESSION_KEY, "1");
  } catch {
    // ignore
  }
}

export function shouldShowLocationConfirmBanner(
  location: LocationData | null,
  status: LocationStatus,
): boolean {
  if (status === "loading" || !location) return false;
  if (isLocationUserConfirmed(location)) return false;
  return !isLocationConfirmBannerDismissed();
}
