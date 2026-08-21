import { describe, expect, it } from "vitest";

import { shouldRouteToOnboarding } from "@/lib/authPostLoginRouting";
import { resolveGooglePostLoginDestination } from "@/lib/googleAuth";

type PostLoginRouteInput = {
  isNewUser?: boolean;
  activeTab: "login" | "signup";
  hasResumeCallback?: boolean;
};

/** Mirrors AuthModal handleAuthSuccess onboarding branch (routing only). */
function resolvePostLoginRoute({ isNewUser, activeTab, hasResumeCallback }: PostLoginRouteInput) {
  void activeTab;
  if (hasResumeCallback) return "resume";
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

  it("resume callback takes precedence over onboarding for new users at checkout", () => {
    expect(
      resolvePostLoginRoute({ isNewUser: true, activeTab: "signup", hasResumeCallback: true }),
    ).toBe("resume");
  });
});

describe("GoogleCallback post-login routing", () => {
  it("returns guest to checkout when signing up mid-order", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: true,
        storedReturnPath: "/checkout",
      }),
    ).toBe("/checkout");
  });

  it("still routes new users to onboarding when no checkout resume path", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: true,
        storedReturnPath: "/restaurants",
      }),
    ).toBe("/onboarding");
  });

  it("returns existing users to stored return path", () => {
    expect(
      resolveGooglePostLoginDestination({
        isNewUser: false,
        storedReturnPath: "/checkout",
      }),
    ).toBe("/checkout");
  });
});
