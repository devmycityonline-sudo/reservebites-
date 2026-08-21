import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LocationConfirmBanner } from "@/components/location/LocationConfirmBanner";
import type { LocationData } from "@/lib/locationTypes";

const openLocationPickerMock = vi.fn();

vi.mock("@/components/location/LocationContext", () => ({
  useLocation2: () => ({
    location: {
      lat: 23,
      lng: 72,
      area: "Satellite",
      city: "Ahmedabad",
      confirmed: false,
    } satisfies LocationData,
    status: "granted",
    openLocationPicker: openLocationPickerMock,
  }),
}));

describe("LocationConfirmBanner", () => {
  it("renders the unconfirmed-location prompt on the homepage", () => {
    sessionStorage.clear();
    render(<LocationConfirmBanner />);

    expect(screen.getByRole("status")).toHaveTextContent(/Delivering to Satellite, Ahmedabad/i);
    expect(screen.getByRole("button", { name: "Change location" })).toBeInTheDocument();
  });
});
