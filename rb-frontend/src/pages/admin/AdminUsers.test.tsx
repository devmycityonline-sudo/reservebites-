import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: React.ComponentProps<"div">) => <div {...props}>{children}</div>,
  },
}));

vi.mock("@/components/panel/AdminPanelLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/services/adminPlatformService", () => ({
  adminPlatformApi: {
    users: vi.fn(),
    userDetail: vi.fn(),
    updateUser: vi.fn(),
    bulkUpdateUsers: vi.fn(),
    orderDetail: vi.fn(),
  },
}));

vi.mock("@/services/loyaltyApi", () => ({
  loyaltyApi: {
    adminCustomerDetail: vi.fn(),
    adminCreateAdjustment: vi.fn(),
  },
}));

import AdminUsers from "@/pages/admin/AdminUsers";
import { useAuth } from "@/context/AuthContext";
import { adminPlatformApi } from "@/services/adminPlatformService";

const blankNameUser = {
  id: 20,
  name: "",
  email: "dbg@ex.com",
  phone: "",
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
  total_orders: 0,
  status: "active" as const,
};

describe("AdminUsers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 1, role: "super_admin", full_name: "Admin" },
    } as ReturnType<typeof useAuth>);
    vi.mocked(adminPlatformApi.users).mockResolvedValue({
      data: {
        results: [blankNameUser],
        page: 1,
        page_size: 25,
        total: 1,
        total_pages: 1,
        sole_super_admin_id: 1,
      },
    } as Awaited<ReturnType<typeof adminPlatformApi.users>>);
  });

  it("renders on initial load without crashing when confirmAction is null", async () => {
    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Users")).toBeInTheDocument();
    });

    expect(screen.getByText("dbg")).toBeInTheDocument();
    expect(screen.getByText("Manage platform users and roles")).toBeInTheDocument();
  });

  it("renders blank-name users with email-prefix fallback instead of empty cells", async () => {
    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("dbg")).toBeInTheDocument();
    });

    expect(screen.getByText("dbg@ex.com")).toBeInTheDocument();
    const roleBadge = screen.getByRole("cell", { name: /Restaurant Owner/i });
    expect(roleBadge.querySelector("span")).toHaveClass("whitespace-nowrap");
  });

  it("opens a structured detail panel when View is clicked", async () => {
    vi.mocked(adminPlatformApi.userDetail).mockResolvedValue({
      data: {
        ...blankNameUser,
        phone: "9999999999",
        recent_orders: [],
      },
    } as Awaited<ReturnType<typeof adminPlatformApi.userDetail>>);

    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "View" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    });

    expect(screen.getAllByText("Restaurant Owner").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Live platform data.")).toBeInTheDocument();
    expect(document.querySelector(".backdrop-blur-sm")).toBeNull();
  });

  it("updates panel content when View is clicked on another user", async () => {
    vi.mocked(adminPlatformApi.users).mockResolvedValue({
      data: {
        results: [
          blankNameUser,
          { ...blankNameUser, id: 21, email: "other@ex.com", username: "other-user", name: "Other User" },
        ],
        page: 1,
        page_size: 25,
        total: 2,
        total_pages: 1,
        sole_super_admin_id: 1,
      },
    } as Awaited<ReturnType<typeof adminPlatformApi.users>>);

    vi.mocked(adminPlatformApi.userDetail)
      .mockResolvedValueOnce({
        data: { ...blankNameUser, phone: "1111111111", recent_orders: [] },
      } as Awaited<ReturnType<typeof adminPlatformApi.userDetail>>)
      .mockResolvedValueOnce({
        data: {
          ...blankNameUser,
          id: 21,
          name: "Other User",
          email: "other@ex.com",
          username: "other-user",
          phone: "2222222222",
          recent_orders: [],
        },
      } as Awaited<ReturnType<typeof adminPlatformApi.userDetail>>);

    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(2);
    });

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]!);
    await waitFor(() => {
      expect(screen.getByText("1111111111")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]!);
    await waitFor(() => {
      expect(adminPlatformApi.userDetail).toHaveBeenCalledTimes(2);
      expect(screen.getByText("2222222222")).toBeInTheDocument();
    });
  });
});
