import type { AdminUserListItem } from "@/services/adminPlatformService";

export type BulkUserSelection = {
  activeIds: number[];
  blockedIds: number[];
  isMixed: boolean;
};

export function partitionSelectedUsersForBulkActions(
  users: AdminUserListItem[],
  selectedIds: number[],
): BulkUserSelection {
  const selected = users.filter((row) => selectedIds.includes(row.id));
  const activeIds = selected.filter((row) => row.status === "active").map((row) => row.id);
  const blockedIds = selected.filter((row) => row.status === "blocked").map((row) => row.id);

  return {
    activeIds,
    blockedIds,
    isMixed: activeIds.length > 0 && blockedIds.length > 0,
  };
}

export function bulkUserActionLabel(
  action: "activate" | "deactivate",
  count: number,
  isMixed: boolean,
): string {
  const verb = action === "activate" ? "Activate" : "Deactivate";
  if (isMixed && count > 0) {
    return `${verb} (${count})`;
  }
  return verb;
}
