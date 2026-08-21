import { describe, expect, it } from "vitest";

import {
  adminUserAvatarPalette,
  adminUserHasDisplayName,
  adminUserInitials,
  formatAdminUserDisplayName,
} from "./adminUserListDisplay";

describe("formatAdminUserDisplayName", () => {
  it("returns trimmed name when present", () => {
    expect(formatAdminUserDisplayName("  Alice  ", "alice@test.com", "alice")).toBe("Alice");
  });

  it("falls back to email prefix when name is blank", () => {
    expect(formatAdminUserDisplayName("", "dbg@ex.com", "dbg-owner")).toBe("dbg");
  });

  it("falls back to username then unnamed label", () => {
    expect(formatAdminUserDisplayName("", "", "dbg-owner")).toBe("dbg-owner");
    expect(formatAdminUserDisplayName("", "", "")).toBe("Unnamed user");
  });
});

describe("adminUserInitials", () => {
  it("returns initials for multi-word names", () => {
    expect(adminUserInitials("Jane Doe")).toBe("JD");
  });

  it("returns empty string when name is blank", () => {
    expect(adminUserInitials("")).toBe("");
    expect(adminUserInitials("   ")).toBe("");
  });
});

describe("adminUserAvatarPalette", () => {
  it("is stable for the same user id", () => {
    expect(adminUserAvatarPalette(42)).toEqual(adminUserAvatarPalette(42));
  });

  it("detects when a display name exists", () => {
    expect(adminUserHasDisplayName("Bob")).toBe(true);
    expect(adminUserHasDisplayName("")).toBe(false);
  });
});

describe("USER_ROLE_BADGE_CLASS", () => {
  it("prevents role label wrapping and uses content-based width", async () => {
    const { USER_ROLE_BADGE_CLASS } = await import("./adminUserListDisplay");
    expect(USER_ROLE_BADGE_CLASS).toContain("whitespace-nowrap");
    expect(USER_ROLE_BADGE_CLASS).toContain("w-fit");
    expect(USER_ROLE_BADGE_CLASS).not.toContain("min-w-");
  });
});
