import { describe, expect, it } from "vitest";

import { bulkUserActionLabel, partitionSelectedUsersForBulkActions } from "./adminUserBulk";
import type { AdminUserListItem } from "@/services/adminPlatformService";

const sampleUser = (overrides: Partial<AdminUserListItem>): AdminUserListItem => ({
  id: 1,
  name: "Alice",
  email: "alice@test.com",
  phone: "",
  username: "alice@test.com",
  role: "customer",
  role_raw: "customer",
  role_label: "Customer",
  auth_provider: "email_otp",
  auth_provider_label: "Email OTP",
  panel: null,
  affiliation: "",
  delivery_status: "",
  joined: "2026-01-01T00:00:00Z",
  total_orders: 0,
  status: "active",
  ...overrides,
});

describe("partitionSelectedUsersForBulkActions", () => {
  it("splits selected users by status", () => {
    const users = [
      sampleUser({ id: 1, status: "active" }),
      sampleUser({ id: 2, status: "blocked" }),
      sampleUser({ id: 3, status: "active" }),
    ];

    const result = partitionSelectedUsersForBulkActions(users, [1, 2, 3]);
    expect(result.activeIds).toEqual([1, 3]);
    expect(result.blockedIds).toEqual([2]);
    expect(result.isMixed).toBe(true);
  });
});

describe("bulkUserActionLabel", () => {
  it("adds count for mixed selections", () => {
    expect(bulkUserActionLabel("activate", 2, true)).toBe("Activate (2)");
    expect(bulkUserActionLabel("deactivate", 3, false)).toBe("Deactivate");
  });
});
