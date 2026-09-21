import { describe, expect, it, vi, beforeEach } from "vitest";
import { buildGuestQrPrintHtml, downloadQrPng, printQrAsPdf } from "@/lib/printQrPdf";

describe("printQrPdf", () => {
  it("buildGuestQrPrintHtml includes heading, badge, branch name, hint, and subhint", () => {
    const html = buildGuestQrPrintHtml(
      {
        url: "https://reservebites.com/restaurant/pizza-hub?branch=10",
        heading: "Digital Menu QR Code",
        badge: "View Only · No Ordering",
        branchName: "Downtown Branch",
        hint: "Scan with your camera to view our digital menu",
        subhint: "Browse categories, ingredients, and prices",
      },
      "data:image/png;base64,mockQrData",
    );

    expect(html).toContain("Digital Menu QR Code");
    expect(html).toContain("View Only · No Ordering");
    expect(html).toContain("Downtown Branch");
    expect(html).toContain("Scan with your camera to view our digital menu");
    expect(html).toContain("Browse categories, ingredients, and prices");
    expect(html).toContain("data:image/png;base64,mockQrData");
    expect(html).toContain("https://reservebites.com/restaurant/pizza-hub?branch=10");
  });

  it("buildGuestQrPrintHtml escapes HTML special characters properly", () => {
    const html = buildGuestQrPrintHtml(
      {
        url: "https://reservebites.com/restaurant/test?a=1&b=2",
        heading: "Spicy & Sweet <Grill>",
        branchName: "Branch \"A\"",
        hint: "Scan & enjoy",
      },
      "data:image/png;base64,mock",
    );

    expect(html).toContain("Spicy &amp; Sweet &lt;Grill&gt;");
    expect(html).toContain("Branch &quot;A&quot;");
    expect(html).toContain("Scan &amp; enjoy");
  });

  it("printQrAsPdf opens a print window and writes the html", async () => {
    const mockWindow = {
      document: {
        write: vi.fn(),
        open: vi.fn(),
        close: vi.fn(),
      },
      addEventListener: vi.fn((event, cb: () => void) => {
        if (event === "load") cb();
      }),
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
    };

    vi.spyOn(window, "open").mockReturnValue(mockWindow as unknown as Window);

    const result = await printQrAsPdf({
      url: "https://reservebites.com/restaurant/1",
      heading: "Menu",
      branchName: "Main",
      hint: "Scan to view",
    });

    expect(result).toBe(true);
    expect(window.open).toHaveBeenCalledWith("", "_blank", expect.stringContaining("width="));
    expect(mockWindow.document.write).toHaveBeenCalled();
  });

  it("downloadQrPng creates an anchor element and downloads PNG", async () => {
    const clickMock = vi.fn();
    const createElementSpy = vi.spyOn(document, "createElement").mockReturnValue({
      set download(val: string) {},
      set href(val: string) {},
      click: clickMock,
    } as unknown as HTMLAnchorElement);

    await downloadQrPng("https://reservebites.com/restaurant/1", "menu-qr.png");

    expect(clickMock).toHaveBeenCalled();
    createElementSpy.mockRestore();
  });
});
