import { useCallback } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';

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
  const delta = 0.012;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lng}`;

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

  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const newLng = lng + (x - 0.5) * 2 * delta;
    const newLat = lat - (y - 0.5) * 2 * delta;
    void update(newLat, newLng);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      void update(pos.coords.latitude, pos.coords.longitude);
    });
  };

  return (
    <div className={`relative overflow-hidden rounded-lg border border-orange-100 ${className ?? ''}`}>
      <div className="relative h-[220px] sm:h-[300px]">
        <iframe
          key={`${lat.toFixed(5)}-${lng.toFixed(5)}`}
          title="Restaurant location map"
          src={embedUrl}
          className="absolute inset-0 h-full w-full border-0"
          loading="lazy"
        />
        <div
          role="button"
          tabIndex={0}
          onClick={handleMapClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              handleMapClick(e as unknown as React.MouseEvent<HTMLDivElement>);
            }
          }}
          className="absolute inset-0 z-[1] cursor-crosshair"
          aria-label="Click on the map to set location"
        />
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[2] -translate-x-1/2 -translate-y-full">
          <MapPin className="h-9 w-9 fill-orange-500 text-orange-600 drop-shadow-lg" />
        </div>
        <div className="pointer-events-none absolute left-1/2 top-3 z-[2] -translate-x-1/2 rounded bg-white/95 px-2 py-1 text-[10px] font-medium shadow">
          Click map to move pin · address autofills
        </div>
        <button
          type="button"
          onClick={useCurrentLocation}
          className="absolute bottom-3 left-1/2 z-[3] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-primary shadow-md"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          Use current location
        </button>
      </div>
      <p className="border-t border-orange-50 bg-orange-50/50 px-3 py-2 text-center text-[11px] text-muted-foreground">
        Click the map or use GPS — area details autofill from Ola Maps
      </p>
    </div>
  );
};

export default LocationMap;
