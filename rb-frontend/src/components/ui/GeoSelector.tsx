import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { INDIAN_STATES } from "@/constants/indianStates";
import {
  getAreasForCities,
  getCitiesForStates,
  mergeUniqueSorted,
} from "@/constants/indianGeo";
import { geoApi } from "@/services/geoService";
import { cn } from "@/lib/utils";

export type GeoSelectorProps = {
  selectedStates: string[];
  selectedCities: string[];
  selectedAreas: string[];
  onChange: (states: string[], cities: string[], areas: string[]) => void;
};

type GeoMultiSelectFieldProps = {
  label: string;
  placeholder: string;
  selected: string[];
  onSelectedChange: (items: string[]) => void;
  options: string[];
  loading?: boolean;
  disabled?: boolean;
  required?: boolean;
  allowCustom?: boolean;
  emptyMessage?: string;
};

function GeoMultiSelectField({
  label,
  placeholder,
  selected,
  onSelectedChange,
  options,
  loading = false,
  disabled = false,
  required = false,
  allowCustom = true,
  emptyMessage = "No options found.",
}: GeoMultiSelectFieldProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const trimmedQuery = query.trim();
  const filteredOptions = options.filter(
    (option) =>
      !selected.includes(option) &&
      (!trimmedQuery || option.toLowerCase().includes(trimmedQuery.toLowerCase())),
  );

  const canAddCustom =
    allowCustom &&
    trimmedQuery.length > 0 &&
    !selected.some((item) => item.toLowerCase() === trimmedQuery.toLowerCase()) &&
    !options.some((item) => item.toLowerCase() === trimmedQuery.toLowerCase());

  const addSelection = (value: string) => {
    const normalized = value.trim();
    if (!normalized || selected.includes(normalized)) return;
    onSelectedChange([...selected, normalized]);
    setQuery("");
  };

  const removeSelection = (value: string) => {
    onSelectedChange(selected.filter((item) => item !== value));
  };

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="space-y-2">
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
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canAddCustom) {
              e.preventDefault();
              addSelection(trimmedQuery);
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

      {open && !disabled && (
        <div
          data-geo-dropdown
          className="max-h-52 overflow-y-auto rounded-md border bg-white shadow-md"
        >
          <ul className="p-1">
            {loading ? (
              <li className="flex items-center justify-center gap-2 px-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </li>
            ) : (
              <>
                {canAddCustom && (
                  <li>
                    <button
                      type="button"
                      className="flex w-full rounded-sm px-2 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addSelection(trimmedQuery)}
                    >
                      Add &quot;{trimmedQuery}&quot;
                    </button>
                  </li>
                )}
                {filteredOptions.length === 0 && !canAddCustom ? (
                  <li className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</li>
                ) : (
                  filteredOptions.map((option) => (
                    <li key={option}>
                      <button
                        type="button"
                        className="flex w-full rounded-sm px-2 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => addSelection(option)}
                      >
                        {option}
                      </button>
                    </li>
                  ))
                )}
              </>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function GeoSelector({
  selectedStates,
  selectedCities,
  selectedAreas,
  onChange,
}: GeoSelectorProps) {
  const [cityOptions, setCityOptions] = useState<string[]>(() =>
    getCitiesForStates(selectedStates),
  );
  const [areaOptions, setAreaOptions] = useState<string[]>(() =>
    getAreasForCities(selectedCities),
  );
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingAreas, setLoadingAreas] = useState(false);

  useEffect(() => {
    const staticCities = getCitiesForStates(selectedStates);
    setCityOptions(mergeUniqueSorted(staticCities, selectedCities));

    if (selectedStates.length === 0) {
      return;
    }

    let cancelled = false;
    setLoadingCities(true);
    void geoApi
      .cities({ states: selectedStates })
      .then(({ data }) => {
        if (cancelled) return;
        setCityOptions(mergeUniqueSorted(staticCities, [...data, ...selectedCities]));
      })
      .catch(() => {
        if (!cancelled) setCityOptions(mergeUniqueSorted(staticCities, selectedCities));
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedStates, selectedCities]);

  useEffect(() => {
    const staticAreas = getAreasForCities(selectedCities);
    setAreaOptions(mergeUniqueSorted(staticAreas, selectedAreas));

    if (selectedStates.length === 0 || selectedCities.length === 0) {
      if (selectedCities.length === 0) setAreaOptions([]);
      return;
    }

    let cancelled = false;
    setLoadingAreas(true);
    void geoApi
      .areas({ states: selectedStates, cities: selectedCities })
      .then(({ data }) => {
        if (cancelled) return;
        setAreaOptions(mergeUniqueSorted(staticAreas, [...data, ...selectedAreas]));
      })
      .catch(() => {
        if (!cancelled) setAreaOptions(mergeUniqueSorted(staticAreas, selectedAreas));
      })
      .finally(() => {
        if (!cancelled) setLoadingAreas(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedStates, selectedCities, selectedAreas]);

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
      <GeoMultiSelectField
        label="States"
        placeholder="Click to browse or type to filter states..."
        selected={selectedStates}
        onSelectedChange={handleStatesChange}
        options={[...INDIAN_STATES]}
        required
        allowCustom={false}
        emptyMessage="No matching states."
      />
      <GeoMultiSelectField
        label="Cities"
        placeholder={
          selectedStates.length === 0
            ? "Select states first"
            : "Click to browse or type to filter cities..."
        }
        selected={selectedCities}
        onSelectedChange={handleCitiesChange}
        options={cityOptions}
        loading={loadingCities}
        disabled={selectedStates.length === 0}
        required
        allowCustom
        emptyMessage="No cities for selected state(s) — type a name and press Enter to add."
      />
      <GeoMultiSelectField
        label="Areas"
        placeholder={
          selectedCities.length === 0
            ? "Select cities first"
            : "Click to browse or type areas (optional)..."
        }
        selected={selectedAreas}
        onSelectedChange={(areas) => onChange(selectedStates, selectedCities, areas)}
        options={areaOptions}
        loading={loadingAreas}
        disabled={selectedCities.length === 0}
        allowCustom
        emptyMessage="No areas for selected city — type a name and press Enter to add."
      />
    </div>
  );
}
