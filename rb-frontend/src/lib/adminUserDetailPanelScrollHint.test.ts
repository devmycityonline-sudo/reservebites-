import { describe, expect, it } from "vitest";

import {
  SCROLL_HINT_BOB_DISTANCE_PX,
  SCROLL_HINT_BOB_DURATION_S,
  elementHasScrollOverflow,
} from "@/lib/adminUserDetailPanelScrollHint";

function createScrollElement(scrollHeight: number, clientHeight: number) {
  const element = document.createElement("div");
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    get: () => clientHeight,
  });
  return element;
}

describe("adminUserDetailPanelScrollHint", () => {
  it("detects scroll overflow only when content exceeds the container", () => {
    expect(elementHasScrollOverflow(createScrollElement(400, 200))).toBe(true);
    expect(elementHasScrollOverflow(createScrollElement(200, 200))).toBe(false);
    expect(elementHasScrollOverflow(createScrollElement(201, 200))).toBe(false);
  });

  it("exports subtle bob animation constants", () => {
    expect(SCROLL_HINT_BOB_DURATION_S).toBe(1.35);
    expect(SCROLL_HINT_BOB_DISTANCE_PX).toBe(5);
  });
});
