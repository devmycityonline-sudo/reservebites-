import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAdminUserDetailScrollHint } from "@/hooks/useAdminUserDetailScrollHint";

function createScrollContainer(scrollHeight: number, clientHeight: number) {
  const element = document.createElement("div");
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    get: () => clientHeight,
  });
  let scrollTop = 0;
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value;
    },
  });
  document.body.appendChild(element);
  return element;
}


describe("useAdminUserDetailScrollHint", () => {
  beforeEach(() => {
    class ResizeObserverMock {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    }
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the hint only when content overflows", () => {
    const container = createScrollContainer(600, 200);
    const { result } = renderHook(() =>
      useAdminUserDetailScrollHint({ current: container }, 10),
    );

    expect(result.current.hasOverflow).toBe(true);
    expect(result.current.showScrollHint).toBe(true);
  });

  it("hides the hint when content does not overflow", () => {
    const container = createScrollContainer(180, 200);
    const { result } = renderHook(() =>
      useAdminUserDetailScrollHint({ current: container }, 10),
    );

    expect(result.current.hasOverflow).toBe(false);
    expect(result.current.showScrollHint).toBe(false);
  });

  it("dismisses the hint when the admin scrolls and keeps it hidden", () => {
    const container = createScrollContainer(600, 200);
    const { result } = renderHook(() =>
      useAdminUserDetailScrollHint({ current: container }, 10),
    );

    act(() => {
      container.scrollTop = 12;
      container.dispatchEvent(new Event("scroll", { bubbles: true }));
    });

    expect(result.current.dismissed).toBe(true);
    expect(result.current.showScrollHint).toBe(false);

    act(() => {
      container.scrollTop = 0;
      container.dispatchEvent(new Event("scroll", { bubbles: true }));
    });

    expect(result.current.showScrollHint).toBe(false);
  });

  it("dismisses the hint on wheel before scroll position changes", () => {
    const container = createScrollContainer(600, 200);
    const { result } = renderHook(() =>
      useAdminUserDetailScrollHint({ current: container }, 10),
    );

    act(() => {
      container.dispatchEvent(new Event("wheel", { bubbles: true }));
    });

    expect(result.current.showScrollHint).toBe(false);
  });

  it("resets the hint when a different user is loaded", () => {
    const container = createScrollContainer(600, 200);
    const { result, rerender } = renderHook(
      ({ userId }: { userId: number }) =>
        useAdminUserDetailScrollHint({ current: container }, userId),
      { initialProps: { userId: 10 } },
    );

    act(() => {
      container.dispatchEvent(new Event("wheel", { bubbles: true }));
    });
    expect(result.current.showScrollHint).toBe(false);

    rerender({ userId: 99 });
    expect(result.current.dismissed).toBe(false);
    expect(result.current.showScrollHint).toBe(true);
  });
});
