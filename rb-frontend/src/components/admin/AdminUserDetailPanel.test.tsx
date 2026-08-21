import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import AdminUserDetailPanel from "@/components/admin/AdminUserDetailPanel";
import type { AdminUserDetail } from "@/services/adminPlatformService";

const useAdminUserDetailScrollHintMock = vi.fn(() => ({
  showScrollHint: false,
  hasOverflow: false,
  dismissed: false,
}));

vi.mock("@/hooks/useAdminUserDetailScrollHint", () => ({
  useAdminUserDetailScrollHint: (...args: unknown[]) => useAdminUserDetailScrollHintMock(...args),
}));

vi.mock("@/components/admin/AdminUserDetailScrollHint", () => ({
  default: ({ visible }: { visible: boolean }) =>
    visible ? <div data-testid="scroll-hint-indicator">Scroll hint</div> : null,
}));

const sampleUser: AdminUserDetail = {
  id: 20,
  name: "",
  email: "dbg@ex.com",
  phone: "9876543210",
  username: "dbg-owner",
  role: "owner",
  role_raw: "restaurant_owner",
  role_label: "Restaurant Owner",
  auth_provider: "username_password",
  auth_provider_label: "Username Password",
  panel: "Restaurant",
  affiliation: "Debug Rest",
  delivery_status: "",
  joined: "2026-01-15T00:00:00Z",
  total_orders: 3,
  status: "active",
  recent_orders: [
    {
      id: 101,
      order_number: "RB-101",
      restaurant_name: "Debug Rest",
      status: "completed",
      total_amount: "450.00",
      created_at: "2026-02-01T00:00:00Z",
    },
  ],
};

describe("AdminUserDetailPanel", () => {
  it("renders avatar, display name fallback, and role/status badges", () => {
    render(
      <AdminUserDetailPanel
        user={sampleUser}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    expect(screen.getByText("dbg")).toBeInTheDocument();
    expect(screen.getAllByText("Restaurant Owner").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("active")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByText("Live platform data.")).toBeInTheDocument();
    expect(screen.getByText("9876543210")).toBeInTheDocument();
  });

  it("applies smooth hover transitions on interactive panel controls", () => {
    render(
      <AdminUserDetailPanel
        user={sampleUser}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: "Close user details" })).toHaveClass(
      "transition-colors",
      "duration-150",
    );
    expect(screen.getByRole("button", { name: /#RB-101/i })).toHaveClass(
      "transition-colors",
      "duration-150",
      "hover:bg-orange-50",
    );
  });

  it("shows the scroll hint indicator when overflow is detected", () => {
    useAdminUserDetailScrollHintMock.mockReturnValue({
      showScrollHint: true,
      hasOverflow: true,
      dismissed: false,
    });

    render(
      <AdminUserDetailPanel
        user={sampleUser}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    expect(screen.getByTestId("scroll-hint-indicator")).toBeInTheDocument();
  });

  it("hides the scroll hint indicator for short panels", () => {
    useAdminUserDetailScrollHintMock.mockReturnValue({
      showScrollHint: false,
      hasOverflow: false,
      dismissed: false,
    });

    render(
      <AdminUserDetailPanel
        user={sampleUser}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    expect(screen.queryByTestId("scroll-hint-indicator")).not.toBeInTheDocument();
  });

  it("passes user id to the scroll hint hook so switching users resets the hint", () => {
    useAdminUserDetailScrollHintMock.mockClear();

    const { rerender } = render(
      <AdminUserDetailPanel
        user={sampleUser}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    rerender(
      <AdminUserDetailPanel
        user={{ ...sampleUser, id: 99, username: "other-user" }}
        isSuperAdmin={false}
        onClose={() => undefined}
        onOpenOrder={() => undefined}
        loyaltyAdjustments={[]}
        loyaltyHistoryLoading={false}
        adjustAmount=""
        adjustReason=""
        adjusting={false}
        onAdjustAmountChange={() => undefined}
        onAdjustReasonChange={() => undefined}
        onSubmitLoyaltyAdjustment={() => undefined}
      />,
    );

    expect(useAdminUserDetailScrollHintMock).toHaveBeenCalledTimes(2);
    expect(useAdminUserDetailScrollHintMock.mock.calls[0][1]).toBe(20);
    expect(useAdminUserDetailScrollHintMock.mock.calls[1][1]).toBe(99);
  });
});
