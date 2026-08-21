import type { AdminRestaurantListItem } from "@/services/adminRestaurantService";

export type BulkRestaurantSelection = {
  activeIds: number[];
  suspendedIds: number[];
  isMixed: boolean;
};

export function partitionSelectedRestaurantsForBulkActions(
  restaurants: AdminRestaurantListItem[],
  selectedIds: number[],
): BulkRestaurantSelection {
  const selected = restaurants.filter((row) => selectedIds.includes(row.id));
  const activeIds = selected.filter((row) => row.status === "active").map((row) => row.id);
  const suspendedIds = selected.filter((row) => row.status === "suspended").map((row) => row.id);

  return {
    activeIds,
    suspendedIds,
    isMixed: activeIds.length > 0 && suspendedIds.length > 0,
  };
}

export function bulkRestaurantActionLabel(
  action: "activate" | "suspend",
  count: number,
  isMixed: boolean,
): string {
  const verb = action === "activate" ? "Activate" : "Suspend";
  if (isMixed && count > 0) {
    return `${verb} (${count})`;
  }
  return verb;
}
