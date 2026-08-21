import { AlertTriangle, MapPin } from "lucide-react";

import { useLocation2 } from "@/components/location/LocationContext";
import { Button } from "@/components/ui/button";
import { getCityFilterFallbackBannerCopy } from "@/lib/cityFilterFallback";
import {
  locationNoticeActionClassName,
  locationNoticeBannerClassName,
  locationNoticeBodyClassName,
  locationNoticeIconClassName,
  locationNoticeMetaClassName,
  locationNoticeTitleClassName,
} from "@/lib/locationNoticeBanner";

type CityFilterHintProps = {
  /** @deprecated Fallback state now comes from LocationContext */
  show?: boolean;
  className?: string;
};

export function CityFilterHint({ show, className = "" }: CityFilterHintProps) {
  const { cityBrowseFallback, openLocationPicker, locationFailureReason, status } = useLocation2();
  const fallbackActive = cityBrowseFallback?.active === true;
  const visible = show ?? fallbackActive;

  if (!visible || !fallbackActive || !cityBrowseFallback) {
    return null;
  }

  const copy = getCityFilterFallbackBannerCopy(cityBrowseFallback);
  const failureHint =
    status === "denied" && locationFailureReason === "permission_denied"
      ? "Location access is blocked in your browser."
      : status === "denied" && locationFailureReason === "ip_lookup_failed"
        ? "We couldn't detect your location automatically."
        : null;

  return (
    <div role="status" className={locationNoticeBannerClassName(className)}>
      <AlertTriangle className={locationNoticeIconClassName} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className={locationNoticeTitleClassName}>{copy.title}</p>
        <p className={locationNoticeBodyClassName}>{copy.body}</p>
        {failureHint ? <p className={locationNoticeMetaClassName}>{failureHint}</p> : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={locationNoticeActionClassName}
          onClick={() => openLocationPicker()}
        >
          <MapPin className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Change location
        </Button>
      </div>
    </div>
  );
}
