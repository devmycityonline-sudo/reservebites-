import { describe, expect, it } from "vitest";

import { formatMenuTitleCase } from "@/lib/menuDisplay";

describe("formatMenuTitleCase", () => {
  it("title-cases lowercase category names", () => {
    expect(formatMenuTitleCase("combos")).toBe("Combos");
  });

  it("title-cases hyphenated names", () => {
    expect(formatMenuTitleCase("soft-drink")).toBe("Soft-Drink");
  });

  it("does not correct data typos", () => {
    expect(formatMenuTitleCase("Pizaa")).toBe("Pizaa");
  });
});
