import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AdminUserDetailScrollHint, {
  SCROLL_HINT_BOB_DURATION_S,
  SCROLL_HINT_BOB_DISTANCE_PX,
} from "@/components/admin/AdminUserDetailScrollHint";

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: ({
      children,
      animate,
      transition,
      ...props
    }: React.ComponentProps<"div"> & {
      animate?: { y?: number | number[] };
      transition?: { duration?: number; repeat?: number; ease?: string };
    }) => (
      <div
        {...props}
        data-animate-y={Array.isArray(animate?.y) ? animate.y.join(",") : animate?.y}
        data-transition-duration={transition?.duration}
        data-transition-repeat={transition?.repeat}
        data-transition-ease={transition?.ease}
      >
        {children}
      </div>
    ),
  },
  useReducedMotion: () => false,
}));

describe("AdminUserDetailScrollHint", () => {
  it("renders a subtle chevron pill when visible", () => {
    const { container } = render(<AdminUserDetailScrollHint visible />);

    expect(container.querySelector(".rounded-full")).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("does not render when hidden", () => {
    render(<AdminUserDetailScrollHint visible={false} />);
    expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
    expect(document.querySelector(".rounded-full")).not.toBeInTheDocument();
  });

  it("uses a smooth bobbing animation at a professional pace", () => {
    render(<AdminUserDetailScrollHint visible />);

    const bobTarget = document.querySelector("[data-animate-y]");
    expect(bobTarget).toHaveAttribute("data-animate-y", `0,${SCROLL_HINT_BOB_DISTANCE_PX},0`);
    expect(bobTarget).toHaveAttribute("data-transition-duration", String(SCROLL_HINT_BOB_DURATION_S));
    expect(bobTarget).toHaveAttribute("data-transition-repeat", "Infinity");
    expect(bobTarget).toHaveAttribute("data-transition-ease", "easeInOut");
  });
});
