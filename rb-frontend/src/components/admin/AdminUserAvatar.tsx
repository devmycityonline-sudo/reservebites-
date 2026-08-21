import { UserRound } from "lucide-react";

import {
  adminUserAvatarPalette,
  adminUserHasDisplayName,
  adminUserInitials,
} from "@/lib/adminUserListDisplay";

type AdminUserAvatarProps = {
  userId: number;
  name?: string | null;
  className?: string;
};

export default function AdminUserAvatar({ userId, name, className = "" }: AdminUserAvatarProps) {
  const palette = adminUserAvatarPalette(userId);
  const hasName = adminUserHasDisplayName(name);
  const initials = adminUserInitials(name);

  return (
    <div
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${palette.bg} ${hasName ? palette.text : "text-gray-500"} ${className}`}
      aria-hidden={!hasName}
    >
      {hasName && initials ? (
        initials
      ) : (
        <UserRound className="h-4 w-4 text-gray-500" aria-label="Unnamed user" />
      )}
    </div>
  );
}
