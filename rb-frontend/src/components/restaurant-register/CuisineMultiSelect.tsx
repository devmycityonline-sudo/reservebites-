import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';

import FormField from '@/components/restaurant-register/FormField';
import { PARTNER_CUISINES } from '@/constants/restaurantPartnerImages';
import { MAX_CUISINE_SELECTIONS } from '@/types/restaurantRegister';
import { cn } from '@/lib/utils';

const PRESET_CUISINES = PARTNER_CUISINES.filter((c) => c !== 'Other');
const MAX_CUSTOM_CUISINE_LENGTH = 40;

const normalizeCuisineLabel = (raw: string) =>
  raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

type CuisineMultiSelectProps = {
  value: string[];
  primaryCuisine: string;
  onChange: (cuisines: string[]) => void;
  onPrimaryCuisineChange: (cuisine: string) => void;
  error?: string;
  primaryError?: string;
};

const CuisineMultiSelect = ({
  value,
  primaryCuisine,
  onChange,
  onPrimaryCuisineChange,
  error,
  primaryError,
}: CuisineMultiSelectProps) => {
  const [search, setSearch] = useState('');
  const [customInput, setCustomInput] = useState('');
  const [limitError, setLimitError] = useState('');
  const [customError, setCustomError] = useState('');

  const customCuisines = value.filter((cuisine) => !PRESET_CUISINES.includes(cuisine));

  const filtered = PRESET_CUISINES.filter((c) => c.toLowerCase().includes(search.toLowerCase()));

  const isDuplicateCuisine = (name: string) => {
    const normalized = name.toLowerCase();
    return (
      value.some((c) => c.toLowerCase() === normalized) ||
      PRESET_CUISINES.some((c) => c.toLowerCase() === normalized)
    );
  };

  const limitReachedMessage = `You've reached the ${MAX_CUISINE_SELECTIONS} cuisine limit. Remove one to add another.`;

  const addCuisine = (cuisine: string) => {
    if (value.includes(cuisine)) {
      return;
    }
    if (value.length >= MAX_CUISINE_SELECTIONS) {
      setCustomError('');
      setLimitError(limitReachedMessage);
      return;
    }
    setLimitError('');
    setCustomError('');
    const next = [...value, cuisine];
    onChange(next);
    if (!primaryCuisine) {
      onPrimaryCuisineChange(cuisine);
    }
  };

  const toggle = (cuisine: string) => {
    if (value.includes(cuisine)) {
      const next = value.filter((c) => c !== cuisine);
      onChange(next);
      if (primaryCuisine === cuisine) {
        onPrimaryCuisineChange(next[0] ?? '');
      }
      setLimitError('');
      return;
    }
    addCuisine(cuisine);
  };

  const addCustomCuisine = () => {
    if (value.length >= MAX_CUISINE_SELECTIONS) {
      setCustomError('');
      setLimitError(limitReachedMessage);
      return;
    }
    const label = normalizeCuisineLabel(customInput);
    if (label.length < 2) {
      setCustomError('Enter at least 2 characters');
      return;
    }
    if (label.length > MAX_CUSTOM_CUISINE_LENGTH) {
      setCustomError(`Cuisine name must be ${MAX_CUSTOM_CUISINE_LENGTH} characters or less`);
      return;
    }
    if (isDuplicateCuisine(label)) {
      setCustomError('This cuisine is already selected');
      return;
    }
    addCuisine(label);
    setCustomInput('');
    setCustomError('');
  };

  const removeCustomCuisine = (cuisine: string) => {
    const next = value.filter((c) => c !== cuisine);
    onChange(next);
    if (primaryCuisine === cuisine) {
      onPrimaryCuisineChange(next[0] ?? '');
    }
    setLimitError('');
  };

  const displayError = error || limitError || customError;

  return (
    <div>
      <FormField
        label="Cuisine type"
        htmlFor="cuisine-search"
        error={displayError}
        hint={`Select up to ${MAX_CUISINE_SELECTIONS} cuisines, or add your own`}
        required
      >
        <input
          id="cuisine-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search cuisines"
          className="mb-3 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
        />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {filtered.map((cuisine) => {
            const selected = value.includes(cuisine);
            // Keep clickable at the cap so we can show limitError (disabled buttons swallow clicks).
            const atLimit = !selected && value.length >= MAX_CUISINE_SELECTIONS;
            return (
              <button
                key={cuisine}
                type="button"
                onClick={() => toggle(cuisine)}
                title={
                  atLimit
                    ? `Limit reached (${MAX_CUISINE_SELECTIONS}/${MAX_CUISINE_SELECTIONS}) — remove a cuisine to add this one`
                    : undefined
                }
                aria-disabled={atLimit || undefined}
                className={cn(
                  'flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition-all',
                  selected
                    ? 'border-primary bg-primary text-white shadow-md shadow-primary/20'
                    : 'border-gray-200 bg-white hover:border-orange-200 hover:bg-orange-50/50',
                  atLimit && 'cursor-not-allowed opacity-50 hover:border-gray-200 hover:bg-white',
                )}
              >
                <span>{cuisine}</span>
                {selected ? <Check className="h-4 w-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>

        {customCuisines.length > 0 ? (
          <div className="mt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Your custom cuisines</p>
            <div className="flex flex-wrap gap-2">
              {customCuisines.map((cuisine) => (
                <span
                  key={cuisine}
                  className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-sm text-orange-900"
                >
                  {cuisine}
                  <button
                    type="button"
                    onClick={() => removeCustomCuisine(cuisine)}
                    className="rounded-full p-0.5 text-orange-700 hover:bg-orange-100"
                    aria-label={`Remove ${cuisine}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-4 rounded-xl border border-dashed border-orange-200 bg-orange-50/40 p-3">
          <p className="mb-2 text-xs font-medium text-gray-700">Add a custom cuisine</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={customInput}
              onChange={(e) => {
                setCustomInput(e.target.value);
                if (customError) setCustomError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomCuisine();
                }
              }}
              placeholder="e.g. Mughlai, Gujarati Thali"
              maxLength={MAX_CUSTOM_CUISINE_LENGTH}
              className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            <button
              type="button"
              onClick={addCustomCuisine}
              disabled={!customInput.trim()}
              title={
                value.length >= MAX_CUISINE_SELECTIONS
                  ? `Limit reached (${MAX_CUISINE_SELECTIONS}/${MAX_CUISINE_SELECTIONS}) — remove a cuisine to add another`
                  : undefined
              }
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50',
                value.length >= MAX_CUISINE_SELECTIONS &&
                  customInput.trim() &&
                  'cursor-not-allowed opacity-50 hover:bg-primary',
              )}
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        {value.length ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {value.length} of {MAX_CUISINE_SELECTIONS} cuisines selected
          </p>
        ) : null}
      </FormField>

      {value.length > 0 ? (
        <FormField
          label="Primary cuisine"
          htmlFor="primary-cuisine"
          error={primaryError}
          hint="Shown as your main cuisine in listings and search"
          required
          className="mt-4"
        >
          <select
            id="primary-cuisine"
            value={primaryCuisine}
            onChange={(e) => onPrimaryCuisineChange(e.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          >
            <option value="">Select primary cuisine</option>
            {value.map((cuisine) => (
              <option key={cuisine} value={cuisine}>
                {cuisine}
              </option>
            ))}
          </select>
        </FormField>
      ) : null}
    </div>
  );
};

export default CuisineMultiSelect;
