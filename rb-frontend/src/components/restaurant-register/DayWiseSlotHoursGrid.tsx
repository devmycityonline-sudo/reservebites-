import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';

import FormField from '@/components/restaurant-register/FormField';
import {
  DAYS,
  canAddFlexibleSlot,
  findDayFlexibleSlotConflict,
  formatOvernightHelper,
  getAllFlexibleSlotErrors,
  getWeekFlexibleDayErrors,
  previousDayOvernightSpillEndMinutes,
  sortFlexibleSlotsChronologically,
  suggestNextFlexibleSlot,
  type DayKey,
  type DayFlexibleHours,
  type FlexibleOperatingHours,
  type FlexibleTimeSlot,
} from '@/types/restaurantRegister';

const FULL_DAY_LABELS: Record<DayKey, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

const newSlotId = () => `slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const cloneDayHours = (day: DayFlexibleHours): DayFlexibleHours =>
  JSON.parse(JSON.stringify(day)) as DayFlexibleHours;

const timeInputClass = (hasError: boolean) =>
  `w-32 rounded-lg border px-2 py-1.5 text-sm outline-none focus:ring-1 disabled:bg-gray-100 disabled:text-gray-500 ${
    hasError
      ? 'border-red-500 focus:border-red-500 focus:ring-red-200'
      : 'border-gray-200 focus:border-primary focus:ring-primary/15'
  }`;

type DayWiseSlotHoursGridProps = {
  value: FlexibleOperatingHours;
  onChange: (value: FlexibleOperatingHours) => void;
  error?: string;
  /** Show required asterisk on the schedule label. */
  required?: boolean;
};

const DayWiseSlotHoursGrid = ({ value, onChange, error, required }: DayWiseSlotHoursGridProps) => {
  // Derived from full week so both sides of a cross-day overnight conflict stay in sync.
  const slotErrors = useMemo(() => getAllFlexibleSlotErrors(value), [value]);
  const dayErrors = useMemo(() => getWeekFlexibleDayErrors(value), [value]);

  const previousDayKey = (key: DayKey): DayKey => {
    const idx = DAYS.findIndex((d) => d.key === key);
    return DAYS[(idx + 6) % DAYS.length].key;
  };

  const spillOptionsFor = (dayKey: DayKey) => ({
    occupiedFromPreviousDayUntilMinutes: previousDayOvernightSpillEndMinutes(
      value[previousDayKey(dayKey)],
    ),
  });

  const updateDay = (key: DayKey, patch: Partial<FlexibleOperatingHours[DayKey]>) => {
    onChange({
      ...value,
      [key]: { ...value[key], ...patch },
    });
  };

  const updateSlot = (dayKey: DayKey, slotId: string, patch: Partial<FlexibleTimeSlot>) => {
    const day = value[dayKey];
    const nextSlots = day.slots.map((slot) => (slot.id === slotId ? { ...slot, ...patch } : slot));
    updateDay(dayKey, { slots: nextSlots });
  };

  const addSlot = (dayKey: DayKey) => {
    const day = value[dayKey];
    if (day.isOpen24Hours) return;
    const options = spillOptionsFor(dayKey);
    const candidate = suggestNextFlexibleSlot(day.slots, options);
    if (!candidate) {
      toast.error('No free time left on this day for another slot');
      return;
    }
    const conflict = canAddFlexibleSlot(day.slots, candidate, options);
    if (conflict) {
      toast.error(conflict.message);
      return;
    }
    const nextSlots = sortFlexibleSlotsChronologically([
      ...day.slots,
      { id: newSlotId(), closesNextDay: false, ...candidate },
    ]);
    updateDay(dayKey, { is_open: true, slots: nextSlots });
  };

  const removeSlot = (dayKey: DayKey, slotId: string) => {
    const day = value[dayKey];
    const nextSlots = day.slots.filter((slot) => slot.id !== slotId);
    updateDay(dayKey, {
      slots: nextSlots,
      is_open: day.isOpen24Hours || nextSlots.length > 0,
    });
  };

  const applyDayToAll = (sourceKey: DayKey) => {
    const source = value[sourceKey];
    if (!source.is_open || (!source.isOpen24Hours && source.slots.length === 0)) {
      toast.warning(
        `Cannot apply ${FULL_DAY_LABELS[sourceKey]} to all days — turn it on with a valid schedule first.`,
      );
      return;
    }
    const sourceConflict = findDayFlexibleSlotConflict(source);
    if (sourceConflict) {
      toast.warning(
        `Cannot apply ${FULL_DAY_LABELS[sourceKey]} to all days — fix invalid slots first.`,
      );
      return;
    }

    const next = { ...value };
    (Object.keys(next) as DayKey[]).forEach((day) => {
      next[day] = cloneDayHours(source);
    });
    onChange(next);
  };

  const toggleDay = (key: DayKey) => {
    const day = value[key];
    if (!day.is_open) {
      const slots = day.slots.length
        ? day.slots
        : [{ id: newSlotId(), open: '10:00', close: '22:00', closesNextDay: false }];
      updateDay(key, {
        is_open: true,
        isOpen24Hours: Boolean(day.isOpen24Hours),
        slots: day.isOpen24Hours ? [] : slots,
      });
      return;
    }
    updateDay(key, { is_open: false });
  };

  const toggle24Hours = (key: DayKey) => {
    const day = value[key];
    const turningOn = !day.isOpen24Hours;
    if (turningOn) {
      updateDay(key, {
        is_open: true,
        isOpen24Hours: true,
        slots: day.slots.length
          ? day.slots
          : [{ id: newSlotId(), open: '10:00', close: '22:00', closesNextDay: false }],
      });
      return;
    }
    const slots = day.slots.length
      ? day.slots
      : [{ id: newSlotId(), open: '10:00', close: '22:00', closesNextDay: false }];
    updateDay(key, { is_open: true, isOpen24Hours: false, slots });
  };

  return (
    <FormField label="Weekly schedule" error={error} required={required}>
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white divide-y divide-gray-100">
        {DAYS.map(({ key }) => {
          const day = value[key];
          const closed = !day.is_open;
          const is24 = Boolean(day.isOpen24Hours);
          const displaySlots = closed || is24 ? day.slots : sortFlexibleSlotsChronologically(day.slots);
          const dayError = dayErrors[key];

          return (
            <div
              key={key}
              className="group flex items-start gap-4 px-2 py-4 transition-colors rounded-lg hover:bg-orange-50/30"
            >
              <div className="flex w-36 shrink-0 items-center gap-3 pt-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={!closed}
                  aria-label={`${FULL_DAY_LABELS[key]} ${closed ? 'closed' : 'open'}`}
                  onClick={() => toggleDay(key)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                    !closed ? 'bg-primary' : 'bg-gray-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      !closed ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span
                  className={`text-sm font-medium ${closed ? 'text-gray-400' : 'text-gray-800'}`}
                >
                  {FULL_DAY_LABELS[key]}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                {closed ? (
                  <span className="text-sm italic text-gray-400">Closed</span>
                ) : (
                  <div className="space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={is24}
                        onChange={() => toggle24Hours(key)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-primary/30"
                      />
                      Open 24 hours
                    </label>

                    {is24 ? (
                      <>
                        <p className="text-sm text-gray-600">Open all day — no time slots needed.</p>
                        {dayError ? <p className="text-xs text-red-500">{dayError}</p> : null}
                        <button
                          type="button"
                          onClick={() => applyDayToAll(key)}
                          className="text-xs font-medium text-gray-400 hover:text-primary hover:underline"
                        >
                          Apply to all days
                        </button>
                      </>
                    ) : (
                      <>
                        {displaySlots.map((slot, slotIndex) => {
                          const slotId = `${key}-slot-${slot.id}`;
                          const slotError = slotErrors[slot.id];
                          const hasError = Boolean(slotError);
                          const overnightHint = formatOvernightHelper(key, slot);
                          return (
                            <div key={slot.id} className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="flex flex-col">
                                  <span className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                                    Opens at
                                  </span>
                                  <input
                                    id={`${slotId}-open`}
                                    type="time"
                                    value={slot.open}
                                    onChange={(e) =>
                                      updateSlot(key, slot.id, { open: e.target.value })
                                    }
                                    aria-invalid={hasError}
                                    className={timeInputClass(hasError)}
                                  />
                                </div>
                                <span className="mt-4 text-gray-300">→</span>
                                <div className="flex flex-col">
                                  <span className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                                    Closes at
                                  </span>
                                  <input
                                    id={`${slotId}-close`}
                                    type="time"
                                    value={slot.close}
                                    onChange={(e) =>
                                      updateSlot(key, slot.id, { close: e.target.value })
                                    }
                                    aria-invalid={hasError}
                                    className={timeInputClass(hasError)}
                                  />
                                </div>
                                {day.slots.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(key, slot.id)}
                                    className="mt-4 rounded-lg p-1.5 text-gray-300 transition-colors hover:bg-red-50 hover:text-red-400"
                                    aria-label={`Remove time slot ${slotIndex + 1}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                              </div>
                              <label className="inline-flex items-center gap-2 text-xs text-gray-600">
                                <input
                                  type="checkbox"
                                  checked={Boolean(slot.closesNextDay)}
                                  onChange={(e) =>
                                    updateSlot(key, slot.id, {
                                      closesNextDay: e.target.checked,
                                    })
                                  }
                                  className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-primary/30"
                                />
                                Closes after midnight
                              </label>
                              {overnightHint ? (
                                <p className="text-xs text-gray-500">{overnightHint}</p>
                              ) : null}
                              {slotError ? (
                                <p className="text-xs text-red-500">{slotError}</p>
                              ) : null}
                            </div>
                          );
                        })}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => addSlot(key)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add slot
                          </button>
                          <span className="text-gray-200">·</span>
                          <button
                            type="button"
                            onClick={() => applyDayToAll(key)}
                            className="text-xs font-medium text-gray-400 hover:text-primary hover:underline disabled:opacity-40"
                          >
                            Apply to all days
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </FormField>
  );
};

export default DayWiseSlotHoursGrid;
