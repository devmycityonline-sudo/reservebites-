/** Owner-facing default when settings haven't loaded yet (matches Restaurant.max_seats_per_table). */
export const DEFAULT_MAX_SEATS_PER_TABLE = 12;

export type TableSeatCapacityErrors = {
  capacity?: string;
  minCapacity?: string;
};

/**
 * Client-side seat bounds for table create/edit.
 * Minimum 1 is a hard floor; maximum comes from the owner's restaurant setting.
 */
export function validateTableSeatCapacity(
  capacity: number,
  minCapacity: number,
  maxSeatsPerTable: number = DEFAULT_MAX_SEATS_PER_TABLE,
): TableSeatCapacityErrors {
  const maxSeats = Math.max(1, Math.floor(Number(maxSeatsPerTable) || DEFAULT_MAX_SEATS_PER_TABLE));
  const errors: TableSeatCapacityErrors = {};

  if (!Number.isFinite(capacity) || capacity < 1) {
    errors.capacity = 'Capacity must be at least 1 seat';
  } else if (capacity > maxSeats) {
    errors.capacity = `Capacity cannot exceed ${maxSeats} seats (your restaurant maximum)`;
  }

  if (!Number.isFinite(minCapacity) || minCapacity < 1) {
    errors.minCapacity = 'Minimum capacity must be at least 1 seat';
  } else if (minCapacity > maxSeats) {
    errors.minCapacity = `Minimum capacity cannot exceed ${maxSeats} seats (your restaurant maximum)`;
  } else if (Number.isFinite(capacity) && minCapacity > capacity) {
    errors.minCapacity = 'Minimum cannot exceed capacity';
  }

  return errors;
}
