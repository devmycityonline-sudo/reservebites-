import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGooglePlaces, type PlaceSearchType } from "@/hooks/useGooglePlaces";
import { cn } from "@/lib/utils";

export type GeoSelectorProps = {
  selectedStates: string[];
  selectedCities: string[];
  selectedAreas: string[];
  onChange: (states: string[], cities: string[], areas: string[]) => void;
};

type DropdownPosition = {
  top: number;
  left: number;
  width: number;
};

type GeoSearchFieldProps = {
  label: string;
  placeholder: string;
  type: PlaceSearchType;
  selected: string[];
  onSelectedChange: (items: string[]) => void;
  disabled?: boolean;
  required?: boolean;
  filterState?: string;
  filterCity?: string;
};

function GeoSearchField({
  label,
  placeholder,
  type,
  selected,
  onSelectedChange,
  disabled = false,
  required = false,
  filterState,
  filterCity,
}: GeoSearchFieldProps) {
  const { searchPlaces } = useGooglePlaces();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<DropdownPosition>({ top: 0, left: 0, width: 0 });

  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updatePosition = useCallback(() => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    setPosition({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  }, []);

  const addSelection = (value: string) => {
    if (!selected.includes(value)) {
      onSelectedChange([...selected, value]);
    }
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  const removeSelection = (value: string) => {
    onSelectedChange(selected.filter((item) => item !== value));
  };

  useEffect(() => {
    if (disabled) {
      setQuery("");
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      return;
    }

    setLoading(true);
    setOpen(true);

    debounceRef.current = setTimeout(async () => {
      const places = await searchPlaces(trimmed, type, filterState, filterCity);
      setResults(places.filter((place) => !selected.includes(place)));
      setLoading(false);
      updatePosition();
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [
    query,
    type,
    filterState,
    filterCity,
    disabled,
    searchPlaces,
    selected,
    updatePosition,
  ]);

  useEffect(() => {
    if (!open) return;

    updatePosition();

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (inputRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
        setResults([]);
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, updatePosition]);

  const showDropdown = open && !disabled && query.trim().length > 0;

  const dropdown = showDropdown
    ? createPortal(
        <div
          ref={panelRef}
          className="fixed z-[9999] overflow-hidden rounded-md border bg-white shadow-lg"
          style={{
            top: position.top,
            left: position.left,
            width: position.width,
          }}
        >
          <ul className="max-h-52 overflow-y-auto p-1">
            {loading ? (
              <li className="flex items-center justify-center gap-2 px-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </li>
            ) : results.length === 0 ? (
              <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                No results found.
              </li>
            ) : (
              results.map((result) => (
                <li key={result}>
                  <button
                    type="button"
                    className="flex w-full rounded-sm px-2 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                    onClick={() => addSelection(result)}
                  >
                    {result}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="space-y-2">
      <Label className="text-gray-700">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </Label>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((item) => (
            <Badge key={item} variant="secondary" className="gap-1 pr-1 font-normal">
              {item}
              <button
                type="button"
                className="rounded-full p-0.5 hover:bg-muted"
                onClick={() => removeSelection(item)}
                disabled={disabled}
                aria-label={`Remove ${item}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <div className="relative">
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setTimeout(updatePosition, 10);
          }}
          onFocus={() => {
            if (query.trim()) {
              setOpen(true);
              setTimeout(updatePosition, 10);
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          className={cn(loading && "pr-9")}
        />
        {loading && (
          <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>

      {dropdown}
    </div>
  );
}

export default function GeoSelector({
  selectedStates,
  selectedCities,
  selectedAreas,
  onChange,
}: GeoSelectorProps) {
  const handleStatesChange = (states: string[]) => {
    const stateRemoved = selectedStates.some((state) => !states.includes(state));
    if (stateRemoved) {
      onChange(states, [], []);
      return;
    }
    onChange(states, selectedCities, selectedAreas);
  };

  const handleCitiesChange = (cities: string[]) => {
    const cityRemoved = selectedCities.some((city) => !cities.includes(city));
    if (cityRemoved) {
      onChange(selectedStates, cities, []);
      return;
    }
    onChange(selectedStates, cities, selectedAreas);
  };

  return (
    <div className="space-y-4">
      <GeoSearchField
        label="States"
        placeholder="Type to search states..."
        type="state"
        selected={selectedStates}
        onSelectedChange={handleStatesChange}
        required
      />
      <GeoSearchField
        label="Cities"
        placeholder={selectedStates.length === 0 ? "Select states first" : "Type to search cities..."}
        type="city"
        selected={selectedCities}
        onSelectedChange={handleCitiesChange}
        disabled={selectedStates.length === 0}
        filterState={selectedStates[0]}
        required
      />
      <GeoSearchField
        label="Areas"
        placeholder={selectedCities.length === 0 ? "Select cities first" : "Type to search areas (optional)..."}
        type="area"
        selected={selectedAreas}
        onSelectedChange={(areas) => onChange(selectedStates, selectedCities, areas)}
        disabled={selectedCities.length === 0}
        filterState={selectedStates[0]}
        filterCity={selectedCities[0]}
      />
    </div>
  );
}
