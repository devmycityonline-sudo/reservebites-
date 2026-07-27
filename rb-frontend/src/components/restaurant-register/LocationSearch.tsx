import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';

import { cn } from '@/lib/utils';

type Result = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address: {
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    state_district?: string;
    postcode?: string;
  };
};

type Props = {
  onSelect: (
    lat: number,
    lng: number,
    areaName: string,
    areaSubtext: string,
    locality: string,
    city: string,
    pincode: string,
  ) => void;
  /** When true, show inline empty/error hints under the input (customer flows). */
  showFeedback?: boolean;
  /** Abort search after this many ms. Default 8000. */
  timeoutMs?: number;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
};

const getAreaName = (address: Result['address'], fallback: string) =>
  address.suburb || address.neighbourhood || address.state_district || address.city || address.town || fallback;

const LocationSearch = ({
  onSelect,
  showFeedback = false,
  timeoutMs = 8000,
  className,
  inputClassName,
  placeholder = 'Search for area, street name',
}: Props) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (query.trim().length < 3) {
      setResults([]);
      setOpen(false);
      setFeedback(null);
      setLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setFeedback(null);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&addressdetails=1&countrycodes=in&limit=6`,
          {
            headers: { 'Accept-Language': 'en', Accept: 'application/json' },
            signal: controller.signal,
          },
        );
        if (requestId !== requestIdRef.current) return;
        if (!response.ok) {
          setResults([]);
          setOpen(false);
          if (showFeedback) {
            setFeedback("Couldn't find that location — try typing your address manually below");
          }
          return;
        }

        const data = (await response.json()) as Result[];
        if (requestId !== requestIdRef.current) return;
        setResults(data);
        setOpen(data.length > 0);
        if (showFeedback && data.length === 0) {
          setFeedback("Couldn't find that location — try typing your address manually below");
        }
      } catch {
        if (requestId !== requestIdRef.current) return;
        setResults([]);
        setOpen(false);
        if (showFeedback) {
          setFeedback("Couldn't find that location — try typing your address manually below");
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }, 400);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, showFeedback, timeoutMs]);

  const handleSelect = (result: Result) => {
    const lat = Number.parseFloat(result.lat);
    const lng = Number.parseFloat(result.lon);
    const areaName = getAreaName(result.address, result.display_name.split(',')[0] || '');
    const areaSubtext = result.display_name.split(',').slice(0, 3).join(', ');
    const locality = result.display_name.split(',')[0] || areaName;
    const city = result.address.city || result.address.town || result.address.state_district || '';
    const pincode = result.address.postcode || '';

    setQuery(result.display_name.split(',')[0] || areaName);
    setOpen(false);
    setResults([]);
    setFeedback(null);
    onSelect(lat, lng, areaName, areaSubtext, locality, city, pincode);
  };

  return (
    <div ref={wrapperRef} className={cn('relative mb-4', className)}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl border border-orange-100 bg-white px-3 py-2.5 shadow-sm transition-shadow focus-within:border-primary focus-within:shadow-md focus-within:shadow-primary/10',
          inputClassName,
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          placeholder={placeholder}
          className="min-w-0 w-full bg-transparent text-sm outline-none"
          autoComplete="off"
          enterKeyHint="search"
        />
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#f05a28]" aria-label="Searching" />
        ) : null}
      </div>

      {showFeedback && loading ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">Searching places…</p>
      ) : null}

      {showFeedback && feedback && !loading ? (
        <p className="mt-1.5 text-[11px] text-amber-700" role="status">
          {feedback}
        </p>
      ) : null}

      {open && results.length > 0 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-56 overflow-y-auto overflow-x-hidden rounded-xl border border-orange-100 bg-white shadow-lg">
          {results.map((result) => (
            <button
              key={result.place_id}
              type="button"
              onClick={() => handleSelect(result)}
              className="flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-orange-50 sm:px-4 sm:py-3"
            >
              <span className="truncate text-sm font-medium text-slate-900">
                {result.display_name.split(',')[0] || 'Location'}
              </span>
              <span className="line-clamp-2 text-xs text-muted-foreground">
                {result.display_name.split(',').slice(1, 3).join(', ')}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default LocationSearch;
