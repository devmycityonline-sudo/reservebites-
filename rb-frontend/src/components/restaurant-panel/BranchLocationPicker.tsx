import { useCallback, useMemo } from 'react';
import { LocateFixed, MapPin, Navigation } from 'lucide-react';

import LocationSearch from '@/components/restaurant-register/LocationSearch';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';

const DEFAULT_LAT = 23.0225;
const DEFAULT_LNG = 72.5714;
const PAN_STEP = 0.0015;

export type BranchLocationValue = {
  latitude: number | null;
  longitude: number | null;
  delivery_radius_km: number | null;
  google_maps_link: string;
  city?: string;
  pincode?: string;
  address_line1?: string;
};

type BranchLocationPickerProps = {
  value: BranchLocationValue;
  onChange: (patch: Partial<BranchLocationValue> & { areaLabel?: string; areaSubtext?: string }) => void;
  areaLabel?: string;
  areaSubtext?: string;
};

function resolveCoords(lat: number | null, lng: number | null) {
  return {
    lat: lat ?? DEFAULT_LAT,
    lng: lng ?? DEFAULT_LNG,
    hasPin: lat != null && lng != null,
  };
}

function embedMapUrl(lat: number, lng: number) {
  const delta = 0.012;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lng}`;
}

const BranchLocationPicker = ({ value, onChange, areaLabel, areaSubtext }: BranchLocationPickerProps) => {
  const { lat, lng, hasPin } = useMemo(
    () => resolveCoords(value.latitude, value.longitude),
    [value.latitude, value.longitude],
  );

  const setCoords = useCallback(
    (newLat: number, newLng: number, extras?: Partial<BranchLocationValue> & { areaLabel?: string; areaSubtext?: string }) => {
      onChange({
        latitude: newLat,
        longitude: newLng,
        google_maps_link: `https://www.google.com/maps?q=${newLat},${newLng}`,
        ...extras,
      });
    },
    [onChange],
  );

  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const delta = 0.012;
    const newLng = lng + (x - 0.5) * 2 * delta;
    const newLat = lat - (y - 0.5) * 2 * delta;
    setCoords(newLat, newLng);
  };

  const pan = (dLat: number, dLng: number) => {
    setCoords(lat + dLat, lng + dLng);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords(pos.coords.latitude, pos.coords.longitude);
    });
  };

  const radius = value.delivery_radius_km ?? 5;

  return (
    <div className="space-y-4">
      <LocationSearch
        onSelect={(newLat, newLng, name, subtext, locality, city, pincode) =>
          setCoords(newLat, newLng, {
            areaLabel: name,
            areaSubtext: subtext,
            address_line1: locality || name,
            city: city || value.city,
            pincode: pincode || value.pincode,
          })
        }
      />

      <div className="overflow-hidden rounded-2xl border border-orange-100 bg-slate-50 shadow-sm">
        <div className="relative h-[220px] sm:h-[280px]">
          <iframe
            key={`${lat.toFixed(5)}-${lng.toFixed(5)}`}
            title="Branch location map"
            src={embedMapUrl(lat, lng)}
            className="absolute inset-0 h-full w-full border-0"
            loading="lazy"
          />
          <div
            role="button"
            tabIndex={0}
            onClick={handleMapClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleMapClick(e as unknown as React.MouseEvent<HTMLDivElement>);
            }}
            className="absolute inset-0 z-[1] cursor-crosshair"
            aria-label="Click on the map to set branch location"
          />
          <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-black/15 via-transparent to-transparent" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-[3] -translate-x-1/2 -translate-y-full">
            <MapPin className="h-9 w-9 fill-orange-500 text-orange-600 drop-shadow-lg" />
          </div>
          <p className="pointer-events-none absolute bottom-3 left-3 z-[3] rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-slate-700 shadow">
            Click map to move pin
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-orange-50 bg-white px-3 py-2.5">
          <div className="flex gap-1">
            <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => pan(PAN_STEP, 0)} aria-label="Pan north">
              <Navigation className="h-3.5 w-3.5 -rotate-45" />
            </Button>
            <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => pan(0, -PAN_STEP)} aria-label="Pan west">
              <Navigation className="h-3.5 w-3.5 rotate-[135deg]" />
            </Button>
            <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => pan(0, PAN_STEP)} aria-label="Pan east">
              <Navigation className="h-3.5 w-3.5 -rotate-[135deg]" />
            </Button>
            <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => pan(-PAN_STEP, 0)} aria-label="Pan south">
              <Navigation className="h-3.5 w-3.5 rotate-45" />
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full border-orange-200 text-orange-700 hover:bg-orange-50"
            onClick={useCurrentLocation}
          >
            <LocateFixed className="mr-1.5 h-3.5 w-3.5" />
            Use my location
          </Button>
        </div>
      </div>

      {hasPin && (areaLabel || areaSubtext) ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
          <p className="text-sm font-semibold text-slate-900">{areaLabel}</p>
          {areaSubtext ? <p className="mt-0.5 text-xs text-slate-500">{areaSubtext}</p> : null}
        </div>
      ) : hasPin ? (
        <p className="text-xs text-slate-500">
          Pin set at {lat.toFixed(5)}, {lng.toFixed(5)}
        </p>
      ) : (
        <p className="text-xs text-amber-700">Search or click the map to set your branch location.</p>
      )}

      <div className="rounded-xl border border-orange-100 bg-orange-50/30 px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <Label className="text-sm font-semibold text-slate-900">Delivery radius</Label>
            <p className="mt-0.5 text-xs text-slate-500">How far you deliver from this branch</p>
          </div>
          <span className="rounded-lg bg-white px-3 py-1 text-sm font-bold text-orange-600 shadow-sm">
            {radius} km
          </span>
        </div>
        <Slider
          className="mt-4"
          min={1}
          max={25}
          step={1}
          value={[radius]}
          onValueChange={([v]) => onChange({ delivery_radius_km: v })}
        />
        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
          <span>1 km</span>
          <span>25 km</span>
        </div>
      </div>
    </div>
  );
};

export default BranchLocationPicker;
