import { describe, expect, it, vi } from "vitest";

import { shouldRouteToOnboarding } from "@/lib/authPostLoginRouting";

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
  return "/";
}

describe("AuthModal post-login routing", () => {
  it("routes new users to onboarding based on verify is_new_user only", () => {
    expect(resolvePostLoginRoute({ isNewUser: true, activeTab: "login" })).toBe("/onboarding");
  });

  it("does not route existing users to onboarding even on signup tab", () => {
    expect(resolvePostLoginRoute({ isNewUser: false, activeTab: "signup" })).toBe("/");
  });

  it("does not route when is_new_user is missing", () => {
    expect(resolvePostLoginRoute({ activeTab: "signup" })).toBe("/");
  });
});

describe("GoogleCallback post-login routing", () => {
  it("routes using simplified shouldRouteToOnboarding(is_new_user)", () => {
    expect(shouldRouteToOnboarding(true)).toBe(true);
    expect(shouldRouteToOnboarding(false)).toBe(false);
  });
});
