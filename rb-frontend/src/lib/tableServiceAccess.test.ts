import { describe, expect, it } from 'vitest';
import { canServiceAssignedTable } from './tableServiceAccess';

describe('canServiceAssignedTable', () => {
  const primary = { waiter_id: 10, merge_group_id: 'g1' };
  const secondary = { waiter_id: 20, merge_group_id: 'g1' };
  const outsider = { waiter_id: 30, merge_group_id: null };
  const group = [primary, secondary];

  it('allows floor managers on any table', () => {
    expect(canServiceAssignedTable(outsider, null, [outsider], true)).toBe(true);
  });

  it('allows direct assignment on non-merged tables only', () => {
    expect(canServiceAssignedTable(outsider, 30, [outsider], false)).toBe(true);
    expect(canServiceAssignedTable(outsider, 10, [outsider], false)).toBe(false);
  });

  it('allows ANY merge-group member to service the whole group', () => {
    expect(canServiceAssignedTable(secondary, 10, group, false)).toBe(true);
    expect(canServiceAssignedTable(primary, 20, group, false)).toBe(true);
  });

  it('denies waiters outside the merge group', () => {
    expect(canServiceAssignedTable(primary, 99, group, false)).toBe(false);
  });

  it('reverts to per-table after split (no merge_group_id)', () => {
    const a = { waiter_id: 10, merge_group_id: null };
    const b = { waiter_id: 20, merge_group_id: null };
    expect(canServiceAssignedTable(b, 10, [a, b], false)).toBe(false);
    expect(canServiceAssignedTable(a, 10, [a, b], false)).toBe(true);
  });
});
