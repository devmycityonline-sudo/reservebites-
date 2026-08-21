const UNNAMED_USER_LABEL = "Unnamed user";

const AVATAR_PALETTES = [
  { bg: "bg-orange-100", text: "text-orange-700" },
  { bg: "bg-blue-100", text: "text-blue-700" },
  { bg: "bg-violet-100", text: "text-violet-700" },
  { bg: "bg-emerald-100", text: "text-emerald-700" },
  { bg: "bg-rose-100", text: "text-rose-700" },
  { bg: "bg-amber-100", text: "text-amber-800" },
  { bg: "bg-cyan-100", text: "text-cyan-800" },
  { bg: "bg-fuchsia-100", text: "text-fuchsia-700" },
] as const;

export function formatAdminUserDisplayName(
  name?: string | null,
  email?: string | null,
  username?: string | null,
): string {
  const trimmedName = name?.trim();
  if (trimmedName) return trimmedName;

  const trimmedEmail = email?.trim();
  if (trimmedEmail) {
    const prefix = trimmedEmail.split("@")[0]?.trim();
    if (prefix) return prefix;
  }

  const trimmedUsername = username?.trim();
  if (trimmedUsername) return trimmedUsername;

  return UNNAMED_USER_LABEL;
}

export function adminUserHasDisplayName(name?: string | null): boolean {
  return Boolean(name?.trim());
}

export function adminUserInitials(name?: string | null): string {
  const trimmed = name?.trim();
  if (!trimmed) return "";

  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function adminUserAvatarPalette(userId: number) {
  const index = Math.abs(userId) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[index]!;
}

export const USER_ROLE_BADGE_CLASS =
  "inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none";

export const USER_STATUS_BADGE_CLASS =
  "inline-flex min-w-[5.75rem] justify-center rounded-full px-2 py-1 text-xs font-semibold capitalize";

export const USER_ROW_ACTIONS_CLASS = "flex w-[10.25rem] shrink-0 items-center gap-1";

export const USER_ROW_STATUS_CELL_CLASS = "w-[6.5rem] shrink-0 px-3 py-2.5";

export const USER_ROW_ACTIONS_CELL_CLASS = "w-[11rem] shrink-0 px-3 py-2.5";

export const roleBadgeClass: Record<string, string> = {
  super_admin: "bg-red-100 text-red-700",
  area_admin: "bg-rose-100 text-rose-700",
  restaurant_owner: "bg-orange-100 text-orange-700",
  restaurant_staff: "bg-purple-100 text-purple-700",
  kitchen_staff: "bg-violet-100 text-violet-700",
  delivery_agent: "bg-green-100 text-green-700",
  customer: "bg-blue-100 text-blue-700",
  owner: "bg-orange-100 text-orange-700",
  delivery: "bg-green-100 text-green-700",
  staff: "bg-purple-100 text-purple-700",
  admin: "bg-red-100 text-red-700",
};
