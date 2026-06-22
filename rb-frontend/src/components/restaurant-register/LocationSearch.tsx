import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';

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
};

const getAreaName = (address: Result['address'], fallback: string) =>
  address.suburb || address.neighbourhood || address.state_district || address.city || address.town || fallback;

const LocationSearch = ({ onSelect }: Props) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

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
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&addressdetails=1&countrycodes=in&limit=6`,
          { headers: { 'Accept-Language': 'en', Accept: 'application/json' } },
        );
        if (!response.ok) {
          setResults([]);
          return;
        }

        const data = (await response.json()) as Result[];
        setResults(data);
        setOpen(data.length > 0);
      } catch {
        setResults([]);
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query]);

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
    onSelect(lat, lng, areaName, areaSubtext, locality, city, pincode);
  };

  return (
    <div ref={wrapperRef} className="relative mb-4">
      <div className="flex items-center gap-2 rounded-xl border border-orange-100 bg-white px-3 py-2.5 shadow-sm transition-shadow focus-within:border-primary focus-within:shadow-md focus-within:shadow-primary/10">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          placeholder="Search for area, street name"
          className="w-full bg-transparent text-sm outline-none"
        />
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </div>

      {open && results.length > 0 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-xl border border-orange-100 bg-white shadow-lg">
          {results.map((result) => (
            <button
              key={result.place_id}
              type="button"
              onClick={() => handleSelect(result)}
              className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-orange-50"
            >
              <span className="text-sm font-medium text-slate-900">
                {result.display_name.split(',')[0] || 'Location'}
              </span>
              <span className="text-xs text-muted-foreground">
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