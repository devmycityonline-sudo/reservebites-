import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { GuestQrCodesSection } from "./GuestQrCodesSection";

describe("GuestQrCodesSection", () => {
  it("renders nothing when neither walkinUrl nor menuUrl is provided", () => {
    const { container } = render(
      <GuestQrCodesSection branchName="Downtown" walkinUrl={null} menuUrl={null} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders both Digital Menu QR and Walk-in QR cards when both URLs are provided", () => {
    render(
      <GuestQrCodesSection
        branchName="Downtown"
        menuUrl="https://reservebites.com/restaurant/demo?branch=10"
        walkinUrl="https://reservebites.com/walkin/token-abc"
      />,
    );

    expect(screen.getByText("Restaurant & Guest QR Codes")).toBeInTheDocument();
    expect(screen.getByText("Digital Menu QR Code")).toBeInTheDocument();
    expect(screen.getByText("Walk-in Queue QR Code")).toBeInTheDocument();
    expect(
      screen.getByText(/Use the dedicated table QRs on the floor plan below/i),
    ).toBeInTheDocument();
  });

  it("renders only Digital Menu QR when only menuUrl is present", () => {
    render(
      <GuestQrCodesSection
        branchName="Downtown"
        menuUrl="https://reservebites.com/restaurant/demo?branch=10"
        walkinUrl={null}
      />,
    );

    expect(screen.getByText("Digital Menu QR Code")).toBeInTheDocument();
    expect(screen.queryByText("Walk-in Queue QR Code")).not.toBeInTheDocument();
  });
});
