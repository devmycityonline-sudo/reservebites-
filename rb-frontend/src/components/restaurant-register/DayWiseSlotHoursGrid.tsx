import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import FormField from '@/components/restaurant-register/FormField';
import {
  DAYS,
  canAddFlexibleSlot,
  findDayFlexibleSlotConflict,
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

type DayWiseSlotHoursGridProps = {
  value: FlexibleOperatingHours;
  onChange: (value: FlexibleOperatingHours) => void;
  error?: string;
};

const DayWiseSlotHoursGrid = ({ value, onChange, error }: DayWiseSlotHoursGridProps) => {
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});

  const clearSlotError = (slotId: string) => {
    setSlotErrors((prev) => {
      if (!prev[slotId]) return prev;
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  const updateDay = (key: DayKey, patch: Partial<FlexibleOperatingHours[DayKey]>) => {
    onChange({
      ...value,
      [key]: { ...value[key], ...patch },
    });
  };

  const updateSlot = (dayKey: DayKey, slotId: string, patch: Partial<FlexibleTimeSlot>) => {
    const day = value[dayKey];
    const nextSlots = day.slots.map((slot) => (slot.id === slotId ? { ...slot, ...patch } : slot));
    const updated = nextSlots.find((slot) => slot.id === slotId);
    if (updated && patch.close !== undefined) {
      if (updated.close && updated.open && updated.close <= updated.open) {
        setSlotErrors((prev) => ({
          ...prev,
          [slotId]: 'Closing time must be after opening time',
        }));
      } else {
        clearSlotError(slotId);
      }
    } else if (updated && patch.open !== undefined) {
      if (updated.close && updated.open && updated.close <= updated.open) {
        setSlotErrors((prev) => ({
          ...prev,
          [slotId]: 'Closing time must be after opening time',
        }));
      } else {
        clearSlotError(slotId);
      }
    }
    updateDay(dayKey, { slots: nextSlots });
  };

  const addSlot = (dayKey: DayKey) => {
    const day = value[dayKey];
    const candidate = { open: '12:00', close: '17:00' };
    const conflict = canAddFlexibleSlot(day.slots, candidate);
    if (conflict) {
      toast.error(conflict.message);
      return;
    }
    updateDay(dayKey, {
      is_open: true,
      slots: [...day.slots, { id: newSlotId(), ...candidate }],
    });
  };

  const removeSlot = (dayKey: DayKey, slotId: string) => {
    const day = value[dayKey];
    const nextSlots = day.slots.filter((slot) => slot.id !== slotId);
    clearSlotError(slotId);
    updateDay(dayKey, {
      slots: nextSlots,
      is_open: nextSlots.length > 0,
    });
  };

  const applyDayToAll = (sourceKey: DayKey) => {
    const source = value[sourceKey];
    const sourceConflict = findDayFlexibleSlotConflict(source);
    if (sourceConflict) {
      toast.warning(
        `Cannot apply ${FULL_DAY_LABELS[sourceKey]} to all days — fix overlapping or invalid slots first.`,
      );
      return;
    }

    const next = { ...value };
    const skipped: string[] = [];
    (Object.keys(next) as DayKey[]).forEach((day) => {
      if (day === sourceKey) {
        next[day] = cloneDayHours(source);
        return;
      }
      // Replacing the day with source slots — only apply when the copy itself is conflict-free
      // (already checked) and would not introduce a conflict relative to itself.
      const cloned = cloneDayHours(source);
      const conflict = findDayFlexibleSlotConflict(cloned);
      if (conflict) {
        skipped.push(FULL_DAY_LABELS[day]);
        return;
      }
      next[day] = cloned;
    });
    onChange(next);
    if (skipped.length) {
      toast.warning(`Skipped ${skipped.join(', ')} — copied slots conflicted.`);
    }
  };

  return (
    <FormField label="Weekly schedule" error={error}>
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white divide-y divide-gray-100">
        {DAYS.map(({ key }) => {
          const day = value[key];
          const closed = !day.is_open;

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
                  onClick={() => {
                    if (!day.is_open) {
                      updateDay(key, {
                        is_open: true,
                        slots: value[key].slots.length
                          ? value[key].slots
                          : [{ id: newSlotId(), open: '10:00', close: '22:00' }],
                      });
                    } else {
                      updateDay(key, { is_open: false });
                    }
                  }}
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
                    {day.slots.map((slot, slotIndex) => {
                      const slotId = `${key}-slot-${slot.id}`;
                      const slotError = slotErrors[slot.id];
                      return (
                        <div key={slot.id} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="flex flex-col">
                              <span className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                                Opens at
                              </span>
                              <input
                                id={`${slotId}-open`}
                                type="time"
                                value={slot.open}
                                onChange={(e) => updateSlot(key, slot.id, { open: e.target.value })}
                                className="w-32 rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/15 disabled:bg-gray-100 disabled:text-gray-500"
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
                                onChange={(e) => updateSlot(key, slot.id, { close: e.target.value })}
                                className="w-32 rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/15 disabled:bg-gray-100 disabled:text-gray-500"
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
