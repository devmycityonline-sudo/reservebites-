import { useCallback } from 'react';
import { LocateFixed } from 'lucide-react';

import InteractiveMapPicker from '@/components/shared/InteractiveMapPicker';
import { reverseGeocode } from '@/lib/reverseGeocode';

type LocationMapProps = {
  lat: number;
  lng: number;
  onLocationChange: (
    lat: number,
    lng: number,
    areaName?: string,
    areaSubtext?: string,
    extras?: { city?: string; pincode?: string; state?: string },
  ) => void;
  className?: string;
};

const LocationMap = ({ lat, lng, onLocationChange, className }: LocationMapProps) => {
  const update = useCallback(
    async (newLat: number, newLng: number) => {
      try {
        const geo = await reverseGeocode(newLat, newLng);
        const areaName = geo.area;
        const areaSubtext = [geo.area, geo.city, geo.state, geo.pincode].filter(Boolean).join(', ');
        onLocationChange(newLat, newLng, areaName, areaSubtext, {
          city: geo.city,
          pincode: geo.pincode,
          state: geo.state,
        });
      } catch {
        onLocationChange(newLat, newLng);
      }
    },
    [onLocationChange],
  );

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      void update(pos.coords.latitude, pos.coords.longitude);
    });
  };

  return (
    <div className={`relative overflow-hidden rounded-lg border border-orange-100 ${className ?? ''}`}>
      <div className="relative h-[220px] sm:h-[300px]">
        <InteractiveMapPicker
          lat={lat}
          lng={lng}
          onLocationSelect={(newLat, newLng) => {
            void update(newLat, newLng);
          }}
          ariaLabel="Restaurant location map"
        >
          <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded bg-white/95 px-2 py-1 text-[10px] font-medium shadow">
            Drag map to pan · click or drag pin · address autofills
          </div>
          <button
            type="button"
            onClick={useCurrentLocation}
            className="absolute bottom-3 left-1/2 z-[700] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-primary shadow-md"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Use current location
          </button>
        </InteractiveMapPicker>
      </div>
      <p className="border-t border-orange-50 bg-orange-50/50 px-3 py-2 text-center text-[11px] text-muted-foreground">
        Click the map or use GPS — area details autofill from Ola Maps
      </p>
    </div>
  );
};

export default LocationMap;
