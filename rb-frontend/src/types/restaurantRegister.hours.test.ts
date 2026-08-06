import { describe, expect, it } from 'vitest';

import {
  DAYS,
  MIN_FLEXIBLE_SLOT_DURATION_MINUTES,
  canAddFlexibleSlot,
  collapseFlexibleToLegacyHours,
  dayHasOpenFlexibleSlot,
  defaultFlexibleOperatingHours,
  findDayFlexibleSlotConflict,
  findWeekFlexibleSlotConflict,
  flexibleSlotsOverlap,
  getAllFlexibleSlotErrors,
  getDayFlexibleSlotErrors,
  getWeekFlexibleSlotErrors,
  hoursNeedFlexibleBackend,
  isExactFlexibleSlotDuplicate,
  previousDayOvernightSpillEndMinutes,
  slotDurationMinutes,
  suggestNextFlexibleSlot,
  toBackendFlexibleOperatingHours,
  validateFlexibleOperatingHours,
  validateFlexibleSlotTimes,
  type DayFlexibleHours,
  type FlexibleOperatingHours,
  type FlexibleTimeSlot,
} from '@/types/restaurantRegister';

const slot = (
  open: string,
  close: string,
  id = `s-${open}-${close}`,
  closesNextDay = false,
): FlexibleTimeSlot => ({
  id,
  open,
  close,
  closesNextDay,
});

const openDay = (slots: FlexibleTimeSlot[], isOpen24Hours = false): DayFlexibleHours => ({
  is_open: true,
  isOpen24Hours,
  slots: isOpen24Hours ? [] : slots,
});

const closedDay = (slots: FlexibleTimeSlot[] = []): DayFlexibleHours => ({
  is_open: false,
  isOpen24Hours: false,
  slots,
});

describe('overnight validateFlexibleSlotTimes', () => {
  it('rejects close before open without closesNextDay', () => {
    const err = validateFlexibleSlotTimes(slot('22:00', '09:00'));
    expect(err?.type).toBe('order');
    expect(err?.message).toMatch(/Closes after midnight/i);
  });

  it('allows close before open when closesNextDay is true', () => {
    expect(validateFlexibleSlotTimes(slot('18:00', '02:00', 'a', true))).toBeNull();
  });

  it(`enforces min ${MIN_FLEXIBLE_SLOT_DURATION_MINUTES} minutes across midnight`, () => {
    expect(slotDurationMinutes(slot('23:50', '00:05', 'a', true))).toBe(15);
    expect(validateFlexibleSlotTimes(slot('23:50', '00:05', 'a', true))).toBeNull();
    expect(validateFlexibleSlotTimes(slot('23:55', '00:05', 'a', true))?.type).toBe('duration');
  });

  it('rejects overnight duration >= 24 hours', () => {
    expect(validateFlexibleSlotTimes(slot('00:00', '00:00', 'a', true))?.type).toBe('duration');
  });
});

describe('cross-day overlap', () => {
  it('detects Friday overnight vs Saturday morning overlap', () => {
    // fri=4, sat=5 in DAYS order
    const fri = slot('18:00', '02:00', 'fri', true);
    const sat = slot('01:00', '10:00', 'sat', false);
    expect(flexibleSlotsOverlap(fri, sat, 4, 5)).toBe(true);
  });

  it('does not false-conflict apply-all overnight copies on adjacent days', () => {
    const hours = defaultFlexibleOperatingHours();
    for (const day of DAYS) {
      hours[day.key] = openDay([slot('18:00', '02:00', `${day.key}-o`, true)]);
    }
    // Adjacent overnight copies: Fri 18→02 and Sat 18→02 do not overlap
    expect(findWeekFlexibleSlotConflict(hours)).toBeNull();
    expect(validateFlexibleOperatingHours(hours)).toBeNull();
  });

  it('flags Friday overnight overlapping Saturday early slot at week level', () => {
    const hours = defaultFlexibleOperatingHours();
    for (const day of DAYS) {
      hours[day.key] = closedDay();
    }
    hours.fri = openDay([slot('18:00', '02:00', 'fri', true)]);
    hours.sat = openDay([slot('01:00', '10:00', 'sat', false)]);
    expect(findWeekFlexibleSlotConflict(hours)).toMatch(/overlap/i);
    expect(validateFlexibleOperatingHours(hours)).toMatch(/overlap/i);
    const slotErrs = getWeekFlexibleSlotErrors(hours);
    expect(slotErrs.fri).toMatch(/Saturday/i);
    expect(slotErrs.fri).toMatch(/01:00–10:00/);
    expect(slotErrs.sat).toMatch(/Friday/i);
    expect(slotErrs.sat).toMatch(/overnight/i);
    expect(getAllFlexibleSlotErrors(hours).fri).toBeTruthy();
    expect(getAllFlexibleSlotErrors(hours).sat).toBeTruthy();
  });

  it('clears both inline week errors once the overnight conflict is resolved', () => {
    const hours = defaultFlexibleOperatingHours();
    for (const day of DAYS) hours[day.key] = closedDay();
    hours.mon = openDay([slot('22:00', '14:00', 'mon', true)]);
    hours.tue = openDay([slot('10:00', '14:00', 'tue', false)]);
    expect(getAllFlexibleSlotErrors(hours).mon).toMatch(/Tuesday/i);
    expect(getAllFlexibleSlotErrors(hours).tue).toMatch(/Monday/i);

    hours.tue = openDay([slot('15:00', '22:00', 'tue', false)]);
    expect(getAllFlexibleSlotErrors(hours).mon).toBeUndefined();
    expect(getAllFlexibleSlotErrors(hours).tue).toBeUndefined();
    expect(validateFlexibleOperatingHours(hours)).toBeNull();
  });
});

describe('duplicates include closesNextDay', () => {
  it('treats same times with different overnight flags as non-duplicates', () => {
    expect(
      isExactFlexibleSlotDuplicate(
        slot('10:00', '14:00', 'a', false),
        slot('10:00', '14:00', 'b', true),
      ),
    ).toBe(false);
  });
});

describe('Open 24 hours', () => {
  it('bypasses slot time validation', () => {
    const day = openDay([], true);
    expect(findDayFlexibleSlotConflict(day)).toBeNull();
    expect(getDayFlexibleSlotErrors(day)).toEqual({});
    expect(dayHasOpenFlexibleSlot(day)).toBe(true);
  });

  it('week validator accepts a 24h day', () => {
    const hours = defaultFlexibleOperatingHours();
    hours.mon = openDay([], true);
    expect(validateFlexibleOperatingHours(hours)).toBeNull();
  });
});

describe('suggest / previous spill', () => {
  it('reports overnight spill end minutes from previous day', () => {
    expect(
      previousDayOvernightSpillEndMinutes(openDay([slot('18:00', '02:00', 'a', true)])),
    ).toBe(2 * 60);
  });

  it('does not suggest overnight candidates', () => {
    const candidate = suggestNextFlexibleSlot([slot('10:00', '22:00', 'a')]);
    expect(candidate?.closesNextDay).toBeFalsy();
  });

  it('blocks adding into previous-day spill window', () => {
    const conflict = canAddFlexibleSlot([], { open: '01:00', close: '03:00' }, {
      occupiedFromPreviousDayUntilMinutes: 120,
    });
    expect(conflict?.type).toBe('overlap');
  });
});

describe('serialize / collapse', () => {
  it('serializes closes_next_day and is_24_hours', () => {
    const hours = defaultFlexibleOperatingHours();
    hours.fri = openDay([slot('18:00', '02:00', 'f', true)]);
    hours.sat = openDay([], true);
    const backend = toBackendFlexibleOperatingHours(hours);
    expect(backend.friday.slots[0].closes_next_day).toBe(true);
    expect(backend.saturday.is_24_hours).toBe(true);
    expect(backend.saturday.slots).toEqual([]);
  });

  it('refuses to collapse overnight or 24h days into legacy', () => {
    const hours = defaultFlexibleOperatingHours();
    hours.fri = openDay([slot('18:00', '02:00', 'f', true)]);
    hours.sat = openDay([], true);
    const legacy = collapseFlexibleToLegacyHours(hours);
    expect(legacy.fri.is_open).toBe(false);
    expect(legacy.sat.is_open).toBe(false);
    expect(hoursNeedFlexibleBackend(hours)).toBe(true);
  });
});

describe('closed days still ignored', () => {
  it('ignores invalid leftover times on closed days', () => {
    const hours: FlexibleOperatingHours = defaultFlexibleOperatingHours();
    hours.tue = closedDay([slot('22:00', '09:00', 'bad')]);
    expect(validateFlexibleOperatingHours(hours)).toBeNull();
  });
});
