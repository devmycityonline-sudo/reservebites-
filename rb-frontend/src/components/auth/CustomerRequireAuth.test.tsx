import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const openLogin = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/context/AuthModalContext", () => ({
  useAuthModal: () => ({ openLogin }),
}));

import CustomerRequireAuth from "@/components/auth/CustomerRequireAuth";
import { useAuth } from "@/context/AuthContext";

describe("CustomerRequireAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prompts unauthenticated users and opens login", () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
      setUser: vi.fn(),
    });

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
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
      setUser: vi.fn(),
    });

    render(
      <CustomerRequireAuth>
        <div>Onboarding content</div>
      </CustomerRequireAuth>,
    );

    expect(screen.getByText("Onboarding content")).toBeInTheDocument();
  });
});
