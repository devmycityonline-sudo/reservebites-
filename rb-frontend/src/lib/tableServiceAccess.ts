/** Minimal table shape for waiter service-access checks. */
export type ServiceAccessTable = {
  waiter_id: number | null;
  merge_group_id: string | null;
};

/**
 * Whether a waiter may update status/guests on `table`.
 * Floor managers: any table. Waiters: assigned row, or ANY member of the same
 * active merge group (ANY-member rule). Non-merged tables stay per-assignment.
 */
export function canServiceAssignedTable(
  table: ServiceAccessTable,
  myStaffId: number | null,
  allTables: ServiceAccessTable[],
  isFloorManager: boolean,
): boolean {
  if (isFloorManager) return true;
  if (myStaffId == null) return false;
  if (table.waiter_id === myStaffId) return true;
  if (!table.merge_group_id) return false;
  return allTables.some(
    (member) =>
      member.merge_group_id === table.merge_group_id && member.waiter_id === myStaffId,
  );
}
