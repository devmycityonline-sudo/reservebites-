const OWNER_PLACEHOLDER = "Unassigned";

export function formatAdminOwnerName(
  ownerName?: string | null,
  ownerEmail?: string | null,
): string {
  const trimmedName = ownerName?.trim();
  if (trimmedName) return trimmedName;

  const trimmedEmail = ownerEmail?.trim();
  if (trimmedEmail) return trimmedEmail;

  return OWNER_PLACEHOLDER;
}

export const RESTAURANT_STATUS_BADGE_CLASS =
  "inline-flex min-w-[5.75rem] justify-center rounded-full px-2 py-1 text-xs font-semibold capitalize";

export const RESTAURANT_ROW_ACTIONS_CLASS = "flex w-[10.25rem] shrink-0 items-center gap-1";

export const RESTAURANT_ROW_SECONDARY_ACTION_SLOT_CLASS = "w-[5.75rem] shrink-0";
