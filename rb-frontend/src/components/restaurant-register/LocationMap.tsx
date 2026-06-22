import { useCallback } from 'react';
import { LocateFixed } from 'lucide-react';

type LocationMapProps = {
  lat: number;
  lng: number;
  onLocationChange: (lat: number, lng: number, areaName?: string, areaSubtext?: string) => void;
  className?: string;
};

const reverseGeocode = async (lat: number, lng: number) => {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { 'Accept-Language': 'en' } },
    );
    const data = (await res.json()) as {
      address?: { suburb?: string; neighbourhood?: string; city?: string; state_district?: string };
      display_name?: string;
    };
    const area =
      data.address?.suburb ||
      data.address?.neighbourhood ||
      data.address?.state_district ||
      data.address?.city ||
      '';
    const sub = data.display_name?.split(',').slice(0, 3).join(', ') || '';
    return { areaName: area, areaSubtext: sub };
  } catch {
    return { areaName: '', areaSubtext: '' };
  }
};

const LocationMap = ({ lat, lng, onLocationChange, className }: LocationMapProps) => {
  const delta = 0.012;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lng}`;

  const update = useCallback(
    async (newLat: number, newLng: number) => {
      const geo = await reverseGeocode(newLat, newLng);
      onLocationChange(newLat, newLng, geo.areaName, geo.areaSubtext);
    },
    [onLocationChange],
  );

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      update(pos.coords.latitude, pos.coords.longitude);
    });
  };

  return (
    <div className={`relative overflow-hidden rounded-lg border border-orange-100 ${className ?? ''}`}>
      <iframe
        title="Restaurant location map"
        src={embedUrl}
        className="h-[220px] w-full border-0 sm:h-[300px]"
        loading="lazy"
      />
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-[calc(50%+20px)] rounded bg-white/95 px-2 py-1 text-[10px] font-medium shadow">
        Your order will be picked up from here
      </div>
      <button
        type="button"
        onClick={useCurrentLocation}
        className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-primary shadow-md"
      >
        <LocateFixed className="h-3.5 w-3.5" />
        Use current location
      </button>
      <p className="border-t border-orange-50 bg-orange-50/50 px-3 py-2 text-center text-[11px] text-muted-foreground">
        Adjust latitude/longitude below to move the pin on the map
      </p>
    </div>
  );
};

export default LocationMap;
