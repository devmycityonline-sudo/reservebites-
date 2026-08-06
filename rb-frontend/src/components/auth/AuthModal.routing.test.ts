import { describe, expect, it } from "vitest";

import { shouldRouteToOnboarding } from "@/lib/authPostLoginRouting";
import { resolveGooglePostLoginDestination } from "@/lib/googleAuth";

type PostLoginRouteInput = {
  isNewUser?: boolean;
  activeTab: "login" | "signup";
};

/** Mirrors AuthModal handleAuthSuccess onboarding branch (routing only). */
function resolvePostLoginRoute({ isNewUser, activeTab }: PostLoginRouteInput) {
  void activeTab;
  if (shouldRouteToOnboarding(isNewUser)) {
    return "/onboarding";
  }
  return "stay";
}

describe("AuthModal post-login routing", () => {
  it("routes new users to onboarding based on verify is_new_user only", () => {
    expect(resolvePostLoginRoute({ isNewUser: true, activeTab: "login" })).toBe("/onboarding");
  });

  it("does not route existing users to onboarding even on signup tab", () => {
    expect(resolvePostLoginRoute({ isNewUser: false, activeTab: "signup" })).toBe("stay");
  });

  it("does not route when is_new_user is missing", () => {
    expect(resolvePostLoginRoute({ activeTab: "signup" })).toBe("stay");
  });
});

describe("GoogleCallback post-login routing", () => {
  it("routes using shouldRouteToOnboarding(is_new_user) with return-path precedence", () => {
    expect(shouldRouteToOnboarding(true)).toBe(true);
    expect(shouldRouteToOnboarding(false)).toBe(false);
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: true,
        storedReturnPath: "/checkout",
      }),
    ).toBe("/onboarding");
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: false,
        storedReturnPath: "/checkout",
      }),
    ).toBe("/checkout");
  });
});
