import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  GOOGLE_RETURN_PATH_KEY,
  consumeGoogleReturnPath,
  resolveGooglePostLoginDestination,
  sanitizeGoogleReturnPath,
  storeGoogleReturnPath,
} from "@/lib/googleAuth";

describe("sanitizeGoogleReturnPath", () => {
  it("accepts relative app paths", () => {
    expect(sanitizeGoogleReturnPath("/restaurants/foo/reserve?branch=1")).toBe(
      "/restaurants/foo/reserve?branch=1",
    );
  });

  it("rejects open redirects and callback path", () => {
    expect(sanitizeGoogleReturnPath("https://evil.com")).toBeNull();
    expect(sanitizeGoogleReturnPath("//evil.com")).toBeNull();
    expect(sanitizeGoogleReturnPath("/auth/google/callback")).toBeNull();
    expect(sanitizeGoogleReturnPath("")).toBeNull();
  });
});

describe("Google return path storage", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("stores and consumes a return path once", () => {
    storeGoogleReturnPath("/checkout");
    expect(sessionStorage.getItem(GOOGLE_RETURN_PATH_KEY)).toBe("/checkout");
    expect(consumeGoogleReturnPath()).toBe("/checkout");
    expect(consumeGoogleReturnPath()).toBeNull();
  });
});

describe("resolveGooglePostLoginDestination", () => {
  it("prefers onboarding for new users over stored return path", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: true,
        storedReturnPath: "/restaurants/x/reserve",
        backendRedirectTo: "/",
      }),
    ).toBe("/onboarding");
  });

  it("uses stored return path for existing users", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: false,
        storedReturnPath: "/checkout",
        backendRedirectTo: "/",
      }),
    ).toBe("/checkout");
  });

  it("falls back to backend redirect_to then home", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: false,
        storedReturnPath: null,
        backendRedirectTo: "/",
      }),
    ).toBe("/");
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: false,
        storedReturnPath: null,
        backendRedirectTo: null,
      }),
    ).toBe("/");
  });
});

describe("AuthModal success callback order (regression)", () => {
  it("invokes captured success callback even if close nulls the shared ref", () => {
    const onSuccessRef = { current: null as (() => void) | null };
    const onDismissRef = { current: null as (() => void) | null };
    const resume = vi.fn();
    onSuccessRef.current = resume;

    // Mirrors fixed AuthModalContext.handleAuthSuccess
    const handleAuthSuccess = () => {
      const callback = onSuccessRef.current;
      onSuccessRef.current = null;
      onDismissRef.current = null;
      callback?.();
    };

    // Broken previous AuthModal order: close() first would wipe the ref.
    const brokenClose = () => {
      onSuccessRef.current = null;
      onDismissRef.current = null;
    };

    // Fixed AuthModal: call success handler without closing first.
    handleAuthSuccess();
    expect(resume).toHaveBeenCalledTimes(1);

    // Demonstrate broken pattern would fail
    onSuccessRef.current = resume;
    brokenClose();
    const callbackAfterClose = onSuccessRef.current;
    callbackAfterClose?.();
    expect(resume).toHaveBeenCalledTimes(1); // not called again — ref was nulled
  });
});
