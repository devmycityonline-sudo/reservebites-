import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';

import { olaAutocomplete, type OlaPlaceSuggestion } from '@/lib/olaMaps';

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

const LocationSearch = ({ onSelect }: Props) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OlaPlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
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
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();

    if (query.trim().length < 2) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const data = await olaAutocomplete(query, { signal: controller.signal, limit: 6 });
        if (controller.signal.aborted) return;
        setResults(data);
        setOpen(data.length > 0);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setResults([]);
        setOpen(false);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, [query]);

  const handleSelect = (result: OlaPlaceSuggestion) => {
    setQuery(result.mainText);
    setOpen(false);
    setResults([]);
    onSelect(
      result.lat,
      result.lng,
      result.area || result.mainText,
      result.secondaryText || result.description,
      result.mainText,
      result.city,
      result.pincode,
    );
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
          autoComplete="off"
        />
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </div>

      {open && results.length > 0 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-xl border border-orange-100 bg-white shadow-lg">
          {results.map((result) => (
            <button
              key={result.placeId}
              type="button"
              onClick={() => handleSelect(result)}
              className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-orange-50"
            >
              <span className="text-sm font-medium text-slate-900">{result.mainText || 'Location'}</span>
              {result.secondaryText ? (
                <span className="text-xs text-muted-foreground">{result.secondaryText}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default LocationSearch;
