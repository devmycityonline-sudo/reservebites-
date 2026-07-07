import type { QueryClient } from "@tanstack/react-query";

export const MENU_AVAILABILITY_WS_EVENTS = new Set([
  "menu_item_eighty_six",
  "menu_item_restocked",
]);

export function invalidateBranchMenuQueries(
  queryClient: QueryClient,
  branchId: number | null | undefined,
) {
  if (!branchId) return;
  void queryClient.invalidateQueries({ queryKey: ["staff-menu-items", branchId] });
  void queryClient.invalidateQueries({ queryKey: ["kds-unavailable-menu", branchId] });
  void queryClient.invalidateQueries({ queryKey: ["pos-menu-items-all", branchId] });
  void queryClient.invalidateQueries({ queryKey: ["pos-items", branchId] });
}
