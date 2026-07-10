/** Branch helpers for customer/order vs inventory flows. */

export function isOrderEligibleBranch(branch: {
  is_active?: boolean;
  is_warehouse?: boolean;
}): boolean {
  return Boolean(branch.is_active && !branch.is_warehouse);
}

export function pickOrderEligibleBranch<T extends { is_primary?: boolean; is_active?: boolean; is_warehouse?: boolean }>(
  branches: T[],
): T | null {
  const primary = branches.find((branch) => branch.is_primary && isOrderEligibleBranch(branch));
  if (primary) return primary;
  return branches.find((branch) => isOrderEligibleBranch(branch)) ?? null;
}
