import { describe, expect, it } from "vitest";

import { formatInrPrice, formatMoneyAmount } from "./formatMoney";

describe("formatMoneyAmount", () => {
  it("rounds to two decimal places", () => {
    expect(formatMoneyAmount("840.0000")).toBe("840.00");
    expect(formatMoneyAmount("380.00")).toBe("380.00");
    expect(formatMoneyAmount(270)).toBe("270.00");
  });
});

describe("formatInrPrice", () => {
  it("prefixes INR with formatted amount", () => {
    expect(formatInrPrice("840.0000")).toBe("INR 840.00");
  });
});
