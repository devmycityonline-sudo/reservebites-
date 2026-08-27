import { Clock, Headphones, MapPin } from "lucide-react";

import { getHeaderLocationDisplay } from "@/lib/headerLocationDisplay";
import { cn } from "@/lib/utils";
import type { PublicBranch } from "@/types/customer";
import type { LocationData } from "@/lib/locationTypes";
import type { LocationStatus } from "@/lib/headerLocationDisplay";

import { RD_CARD } from "./restaurantDetailTheme";

type RestaurantDetailDeliveryHelpProps = {
  mode: "delivery" | "dine-in" | "takeaway" | "drive-through";
  selectedBranch: PublicBranch | null;
  deliveryTimeLabel: string | null;
  location: LocationData | null;
  locationStatus: LocationStatus;
  onOpenLocationPicker: () => void;
  className?: string;
};

export function RestaurantDetailDeliveryHelp({
  mode,
  selectedBranch,
  deliveryTimeLabel,
  location,
  locationStatus,
  onOpenLocationPicker,
  className,
}: RestaurantDetailDeliveryHelpProps) {
  const locationDisplay = getHeaderLocationDisplay(location, locationStatus);
  const deliveryAddress =
    location != null ? [location.area, location.city].filter(Boolean).join(", ") : null;
  const helpPhone = selectedBranch?.phone?.trim();

  if (mode !== "delivery" && !selectedBranch && !helpPhone) return null;

  return (
    <div className={cn("space-y-3", className)}>
      {mode === "delivery" ? (
        <div className={cn(RD_CARD, "p-4")}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A89F98]">
                Delivering to
              </p>
              {deliveryAddress ? (
                <p className="mt-1 text-sm font-medium leading-snug text-[#1F1A17]">{deliveryAddress}</p>
              ) : (
                <p className="mt-1 text-sm text-[#8A817A]">{locationDisplay.primaryLabel}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenLocationPicker}
              className="shrink-0 text-xs font-bold text-[#FF6D00] hover:text-[#E85F00]"
            >
              Change →
            </button>
          </div>
          {deliveryTimeLabel ? (
            <div className="mt-3 flex items-center gap-2 border-t border-orange-100/60 pt-3 text-sm text-[#5C534C]">
              <Clock className="h-4 w-4 shrink-0 text-[#FF6D00]" />
              <span>
                ETA <span className="font-semibold text-[#1F1A17]">{deliveryTimeLabel}</span>
              </span>
            </div>
          ) : null}
        </div>
      ) : selectedBranch ? (
        <div className={cn(RD_CARD, "p-4")}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Pickup from</p>
          <p className="mt-1 flex items-start gap-2 text-sm font-medium text-gray-900">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
            <span>
              {selectedBranch.address_line1 || selectedBranch.address}
              {selectedBranch.city ? `, ${selectedBranch.city}` : ""}
            </span>
          </p>
        </div>
      ) : null}

      {helpPhone ? (
        <div className={cn(RD_CARD, "flex items-center gap-3 p-4")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF1E8] text-[#FF6D00]">
            <Headphones className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1F1A17]">Need help?</p>
            <a href={`tel:${helpPhone.replace(/\s/g, "")}`} className="text-sm text-[#FF6D00] hover:underline">
              Call us at {helpPhone}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
