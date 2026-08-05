import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MAX_SEATS_PER_TABLE,
  validateTableSeatCapacity,
} from './tableCapacityValidation';

describe('validateTableSeatCapacity', () => {
  it('uses a sensible default max when none is provided', () => {
    expect(DEFAULT_MAX_SEATS_PER_TABLE).toBe(12);
    const errors = validateTableSeatCapacity(13, 1);
    expect(errors.capacity).toMatch(/cannot exceed 12/);
  });

  it('rejects zero and negative seats', () => {
    expect(validateTableSeatCapacity(0, 1).capacity).toBeTruthy();
    expect(validateTableSeatCapacity(-2, 1).capacity).toBeTruthy();
    expect(validateTableSeatCapacity(4, 0).minCapacity).toBeTruthy();
  });

  it('rejects above the owner-configured max', () => {
    const errors = validateTableSeatCapacity(20, 2, 12);
    expect(errors.capacity).toMatch(/cannot exceed 12/);
  });

  it('allows capacity at or below the max', () => {
    expect(validateTableSeatCapacity(12, 1, 12)).toEqual({});
    expect(validateTableSeatCapacity(4, 2, 12)).toEqual({});
  });

  it('rejects min above capacity', () => {
    expect(validateTableSeatCapacity(4, 6, 12).minCapacity).toMatch(/cannot exceed capacity/i);
  });
});
