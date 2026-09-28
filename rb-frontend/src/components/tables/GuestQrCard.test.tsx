import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { GuestQrCard } from "./GuestQrCard";
import * as printQrPdf from "@/lib/printQrPdf";

describe("GuestQrCard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Digital Menu QR card with clear heading and badge", () => {
    render(
      <GuestQrCard
        kind="menu"
        qrUrl="https://reservebites.com/restaurant/demo?branch=1"
        branchName="Demo Branch"
      />,
    );

    expect(screen.getByText("Digital Menu QR Code")).toBeInTheDocument();
    expect(screen.getByText("View Only · No Ordering")).toBeInTheDocument();
    expect(
      screen.getByText(/Scanning opens the digital menu to explore dishes/i),
    ).toBeInTheDocument();
    expect(screen.getByText("https://reservebites.com/restaurant/demo?branch=1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy link/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download png/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /print pdf/i })).toBeInTheDocument();
  });

  it("renders Walk-in Queue QR card with clear heading and badge", () => {
    render(
      <GuestQrCard
        kind="walkin"
        qrUrl="https://reservebites.com/walkin/uuid-123"
        branchName="Demo Branch"
      />,
    );

    expect(screen.getByText("Walk-in Queue QR Code")).toBeInTheDocument();
    expect(screen.getByText("Entrance Waiting List")).toBeInTheDocument();
    expect(
      screen.getByText(/Scanning allows walk-in guests to enter their party size/i),
    ).toBeInTheDocument();
  });

  it("triggers printQrAsPdf when Print PDF button is clicked", async () => {
    const printSpy = vi.spyOn(printQrPdf, "printQrAsPdf").mockResolvedValue(true);

    render(
      <GuestQrCard
        kind="menu"
        qrUrl="https://reservebites.com/restaurant/demo?branch=1"
        branchName="Demo Branch"
      />,
    );

    const printButton = screen.getByRole("button", { name: /print pdf/i });
    fireEvent.click(printButton);

    await waitFor(() => {
      expect(printSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "https://reservebites.com/restaurant/demo?branch=1",
          heading: "Digital Menu",
          branchName: "Demo Branch",
        }),
      );
    });
  });

  it("triggers downloadQrPng when Download PNG button is clicked", async () => {
    const downloadSpy = vi.spyOn(printQrPdf, "downloadQrPng").mockResolvedValue(undefined);

    render(
      <GuestQrCard
        kind="menu"
        qrUrl="https://reservebites.com/restaurant/demo?branch=1"
        branchName="Demo Branch"
      />,
    );

    const downloadButton = screen.getByRole("button", { name: /download png/i });
    fireEvent.click(downloadButton);

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(
        "https://reservebites.com/restaurant/demo?branch=1",
        "digital-menu-qr-demo-branch.png",
      );
    });
  });
});
