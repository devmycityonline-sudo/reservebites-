import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const openLogin = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/context/AuthModalContext", () => ({
  useAuthModal: () => ({ openLogin }),
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    hasCustomerSession: vi.fn(),
  };
});

import CustomerRequireAuth from "@/components/auth/CustomerRequireAuth";
import { useAuth } from "@/context/AuthContext";
import { hasCustomerSession } from "@/lib/auth";

describe("CustomerRequireAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prompts unauthenticated users and opens login", () => {
    vi.mocked(hasCustomerSession).mockReturnValue(false);
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      activeRole: null,
      login: vi.fn(),
      logout: vi.fn(),
      logoutRoleStayOnPage: vi.fn(),
      logoutAll: vi.fn(),
      setUser: vi.fn(),
    } as ReturnType<typeof useAuth>);

    render(
      <CustomerRequireAuth>
        <div>Onboarding content</div>
      </CustomerRequireAuth>,
    );

    expect(screen.getByText("Sign in to continue")).toBeInTheDocument();
    expect(screen.queryByText("Onboarding content")).not.toBeInTheDocument();
    expect(openLogin).toHaveBeenCalled();
  });

  it("renders children when authenticated", () => {
    vi.mocked(hasCustomerSession).mockReturnValue(true);
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: null,
      activeRole: "customer",
      login: vi.fn(),
      logout: vi.fn(),
      logoutRoleStayOnPage: vi.fn(),
      logoutAll: vi.fn(),
      setUser: vi.fn(),
    } as ReturnType<typeof useAuth>);

    render(
      <CustomerRequireAuth>
        <div>Onboarding content</div>
      </CustomerRequireAuth>,
    );

    expect(screen.getByText("Onboarding content")).toBeInTheDocument();
  });
});
