import { describe, expect, it } from "vitest";

import { shouldRouteToOnboarding } from "@/lib/authPostLoginRouting";

describe("shouldRouteToOnboarding", () => {
  it("routes when is_new_user is true", () => {
    expect(shouldRouteToOnboarding(true)).toBe(true);
  });

  it("does not route when is_new_user is false", () => {
    expect(shouldRouteToOnboarding(false)).toBe(false);
  });

  it("does not route when is_new_user is undefined", () => {
    expect(shouldRouteToOnboarding(undefined)).toBe(false);
  });

  it("existing user on signup tab is not routed when backend says is_new_user false", () => {
    expect(shouldRouteToOnboarding(false)).toBe(false);
  });
});
