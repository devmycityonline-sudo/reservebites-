import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const setManualCity = vi.fn();
const navigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: () => ({ setManualCity }),
}));

vi.mock("@/lib/profileApi", () => ({
  profileApi: {
    update: vi.fn(),
  },
}));

import Onboarding from "@/pages/Onboarding";
import { profileApi } from "@/lib/profileApi";

describe("Onboarding finish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls profileApi.update with city and cuisines on finish", async () => {
    vi.mocked(profileApi.update).mockResolvedValue({
      user: {} as never,
      loyalty: { points: 0, tier: "bronze", tier_label: "Bronze Member" },
      addresses: [],
      preferred_city: "Ahmedabad",
      cuisine_preferences: ["North Indian", "Chinese", "Italian"],
    });

    render(<Onboarding />);

    fireEvent.click(screen.getByRole("button", { name: /Ahmedabad/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    fireEvent.click(screen.getByText("North Indian"));
    fireEvent.click(screen.getByText("Chinese"));
    fireEvent.click(screen.getByText("Italian"));
    fireEvent.click(screen.getByRole("button", { name: /Get Started/i }));

    await waitFor(() => {
      expect(profileApi.update).toHaveBeenCalledWith({
        preferred_city: "Ahmedabad",
        cuisine_preferences: ["North Indian", "Chinese", "Italian"],
      });
    });
    expect(setManualCity).toHaveBeenCalledWith("Ahmedabad");
  });

  it("shows error and does not sync location when save fails", async () => {
    vi.mocked(profileApi.update).mockRejectedValue(new Error("network"));

    render(<Onboarding />);

    fireEvent.click(screen.getByRole("button", { name: /Mumbai/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    fireEvent.click(screen.getByText("North Indian"));
    fireEvent.click(screen.getByText("Chinese"));
    fireEvent.click(screen.getByText("Italian"));
    fireEvent.click(screen.getByRole("button", { name: /Get Started/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(setManualCity).not.toHaveBeenCalled();
  });
});
