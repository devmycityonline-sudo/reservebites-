import { MapPin, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocation2 } from "@/components/location/LocationContext";
import {
  dismissLocationConfirmBanner,
  getLocationConfirmBannerMessage,
  shouldShowLocationConfirmBanner,
} from "@/lib/headerLocationDisplay";
import {
  locationNoticeBannerClassName,
  locationNoticeDismissClassName,
  locationNoticeIconClassName,
  locationNoticeLinkClassName,
} from "@/lib/locationNoticeBanner";

export function LocationConfirmBanner() {
  const { location, status, openLocationPicker } = useLocation2();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(shouldShowLocationConfirmBanner(location, status));
  }, [location, status]);

  if (!visible || !location) return null;

  const message = getLocationConfirmBannerMessage(location);

  return (
    <div
      className={locationNoticeBannerClassName("mx-auto mb-4 max-w-4xl")}
      role="status"
    >
      <MapPin className={locationNoticeIconClassName} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{message}</p>
        <Button
          type="button"
          variant="link"
          className={locationNoticeLinkClassName}
          onClick={() => openLocationPicker()}
        >
          Change location
        </Button>
      </div>
      <button
        type="button"
        aria-label="Dismiss location hint"
        className={locationNoticeDismissClassName}
        onClick={() => {
          dismissLocationConfirmBanner();
          setVisible(false);
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
