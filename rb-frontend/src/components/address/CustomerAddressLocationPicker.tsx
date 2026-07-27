import { useCallback, useMemo, useState } from 'react';
import { Loader2, MapPin, Navigation } from 'lucide-react';

import LocationSearch from '@/components/restaurant-register/LocationSearch';
import { Button } from '@/components/ui/button';
import { getBranchCities } from '@/lib/branchCitiesCache';
import { CITIES_BY_STATE } from '@/constants/indianGeo';
import {
  normalizeGeocodedLocation,
  reverseGeocode,
} from '@/lib/reverseGeocode';

const DEFAULT_LAT = 23.0225;
const DEFAULT_LNG = 72.5714;
const PAN_STEP = 0.0015;
const REVERSE_TIMEOUT_MS = 8000;
const KNOWN_INDIA_CITIES = Object.values(CITIES_BY_STATE).flat();
const MANUAL_FALLBACK_MSG =
  "Couldn't look up that location — try typing your address manually below";

export type CustomerAddressLocationPatch = {
  latitude: number;
  longitude: number;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  /** Optional locality hint — parent should only fill building if still empty. */
  buildingHint?: string;
  areaLabel?: string;
  areaSubtext?: string;
};

type CustomerAddressLocationPickerProps = {
  latitude: number | null;
  longitude: number | null;
  onLocationResolved: (patch: CustomerAddressLocationPatch) => void;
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

function roundCoordinate(value: number, decimals = 7): number {
  return Number(value.toFixed(decimals));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        window.clearTimeout(id);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(id);
        reject(err);
      },
    );
  });
}

const CustomerAddressLocationPicker = ({
  latitude,
  longitude,
  onLocationResolved,
}: CustomerAddressLocationPickerProps) => {
  const { lat, lng, hasPin } = useMemo(
    () => resolveCoords(latitude, longitude),
    [latitude, longitude],
  );
  const [resolving, setResolving] = useState(false);
  const [areaLabel, setAreaLabel] = useState('');
  const [areaSubtext, setAreaSubtext] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const resolveAndEmit = useCallback(
    async (
      newLat: number,
      newLng: number,
      hints?: {
        areaName?: string;
        areaSubtext?: string;
        locality?: string;
        city?: string;
        pincode?: string;
      },
    ) => {
      setResolving(true);
      setStatusMessage('Looking up address…');
      try {
        const geocoded = await withTimeout(reverseGeocode(newLat, newLng), REVERSE_TIMEOUT_MS);
        const branchCities = await getBranchCities().catch(() => [] as string[]);
        const knownCities = [...new Set([...KNOWN_INDIA_CITIES, ...branchCities])];
        const normalized = normalizeGeocodedLocation(
          geocoded.area || hints?.areaName || '',
          geocoded.city || hints?.city || '',
          knownCities,
        );

        const label = normalized.area || hints?.areaName || '';
        const city = normalized.city || hints?.city || '';
        const vague =
          (!label || label === 'Your Area') &&
          (!city || city === 'Your City') &&
          !hints?.areaName &&
          !hints?.city;

        const sub =
          hints?.areaSubtext ||
          [city && city !== 'Your City' ? city : '', geocoded.state, geocoded.pincode || hints?.pincode]
            .filter(Boolean)
            .join(', ');

        const safeLabel = label && label !== 'Your Area' ? label : hints?.areaName || '';
        const safeCity = city && city !== 'Your City' ? city : hints?.city || '';

        setAreaLabel(safeLabel);
        setAreaSubtext(sub);

        onLocationResolved({
          latitude: roundCoordinate(newLat),
          longitude: roundCoordinate(newLng),
          area: safeLabel || undefined,
          city: safeCity || undefined,
          state: geocoded.state || undefined,
          pincode: (geocoded.pincode || hints?.pincode || '').replace(/\D/g, '').slice(0, 6) || undefined,
          buildingHint: hints?.locality || undefined,
          areaLabel: safeLabel,
          areaSubtext: sub,
        });

        if (vague) {
          setStatusMessage(MANUAL_FALLBACK_MSG);
        } else {
          setStatusMessage(null);
        }
      } catch {
        onLocationResolved({
          latitude: roundCoordinate(newLat),
          longitude: roundCoordinate(newLng),
          area: hints?.areaName,
          city: hints?.city,
          pincode: hints?.pincode?.replace(/\D/g, '').slice(0, 6),
          buildingHint: hints?.locality,
          areaLabel: hints?.areaName,
          areaSubtext: hints?.areaSubtext,
        });
        if (hints?.areaName) setAreaLabel(hints.areaName);
        if (hints?.areaSubtext) setAreaSubtext(hints.areaSubtext);
        setStatusMessage(MANUAL_FALLBACK_MSG);
      } finally {
        setResolving(false);
      }
    },
    [onLocationResolved],
  );

  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (resolving) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const delta = 0.012;
    const newLng = lng + (x - 0.5) * 2 * delta;
    const newLat = lat - (y - 0.5) * 2 * delta;
    void resolveAndEmit(newLat, newLng);
  };

  const pan = (dLat: number, dLng: number) => {
    if (resolving) return;
    void resolveAndEmit(lat + dLat, lng + dLng);
  };

  return (
    <div className="w-full min-w-0 space-y-3">
      <LocationSearch
        showFeedback
        timeoutMs={8000}
        className="mb-0"
        placeholder="Search area or street"
        onSelect={(newLat, newLng, name, subtext, locality, city, pincode) => {
          setStatusMessage(null);
          void resolveAndEmit(newLat, newLng, {
            areaName: name,
            areaSubtext: subtext,
            locality,
            city,
            pincode,
          });
        }}
      />

      <div className="overflow-hidden rounded-xl border border-orange-100 bg-slate-50 shadow-sm">
        {/* ~200px: usable on 320–375px without burying the form fields */}
        <div className="relative h-[200px] max-h-[42vh] w-full sm:h-[220px] sm:max-h-none">
          <iframe
            key={`${lat.toFixed(5)}-${lng.toFixed(5)}`}
            title="Delivery address map"
            src={embedMapUrl(lat, lng)}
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
            className="absolute inset-0 z-[1] cursor-crosshair touch-manipulation"
            aria-label="Tap the map to set delivery location"
            aria-disabled={resolving}
          />
          <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-black/10 via-transparent to-transparent" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-[3] -translate-x-1/2 -translate-y-full">
            <MapPin className="h-8 w-8 fill-orange-500 text-orange-600 drop-shadow-lg" />
          </div>
          {resolving ? (
            <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center gap-2 bg-white/60 px-3">
              <Loader2 className="h-6 w-6 animate-spin text-[#f05a28]" />
              <p className="text-center text-xs font-medium text-slate-700">Looking up address…</p>
            </div>
          ) : (
            <p className="pointer-events-none absolute bottom-2 left-2 z-[3] max-w-[calc(100%-1rem)] truncate rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow">
              Tap map to move pin
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 border-t border-orange-50 bg-white px-2 py-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg sm:h-8 sm:w-8"
            disabled={resolving}
            onClick={() => pan(PAN_STEP, 0)}
            aria-label="Pan north"
          >
            <Navigation className="h-3.5 w-3.5 -rotate-45" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg sm:h-8 sm:w-8"
            disabled={resolving}
            onClick={() => pan(0, -PAN_STEP)}
            aria-label="Pan west"
          >
            <Navigation className="h-3.5 w-3.5 rotate-[135deg]" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg sm:h-8 sm:w-8"
            disabled={resolving}
            onClick={() => pan(0, PAN_STEP)}
            aria-label="Pan east"
          >
            <Navigation className="h-3.5 w-3.5 -rotate-[135deg]" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg sm:h-8 sm:w-8"
            disabled={resolving}
            onClick={() => pan(-PAN_STEP, 0)}
            aria-label="Pan south"
          >
            <Navigation className="h-3.5 w-3.5 rotate-45" />
          </Button>
          <p className="ml-auto max-w-[9rem] truncate pr-1 text-[10px] text-slate-400 sm:max-w-none">
            Optional — or type below
          </p>
        </div>
      </div>

      {resolving ? (
        <p className="text-[11px] text-muted-foreground" role="status">
          Looking up address…
        </p>
      ) : statusMessage ? (
        <p className="text-[11px] text-amber-700" role="status">
          {statusMessage}
        </p>
      ) : hasPin && (areaLabel || areaSubtext) ? (
        <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2">
          <p className="text-sm font-semibold text-slate-900">{areaLabel || 'Pinned location'}</p>
          {areaSubtext ? <p className="mt-0.5 break-words text-xs text-slate-500">{areaSubtext}</p> : null}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          Search or tap the map to prefill area, city, and pincode. You can still edit every field below.
        </p>
      )}
    </div>
  );
};

export default CustomerAddressLocationPicker;
