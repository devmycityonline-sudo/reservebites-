import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  RestaurantMenuEmptyState,
  RestaurantMenuListSkeleton,
} from "@/components/menu/RestaurantMenuEmptyState";

describe("RestaurantMenuEmptyState", () => {
  it("renders the no-items message without a reset button", () => {
    render(<RestaurantMenuEmptyState flatMenuCount={0} foodFilter="all" />);

    expect(screen.getByRole("status")).toHaveTextContent("No menu items yet");
    expect(screen.getByText(/check back soon/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show all items" })).not.toBeInTheDocument();
  });

  it("renders a reset button when a diet filter hides all items", () => {
    const onResetFilter = vi.fn();
    render(
      <RestaurantMenuEmptyState
        flatMenuCount={8}
        foodFilter="veg"
        onResetFilter={onResetFilter}
      />,
    );

    expect(screen.getByText("No veg items in this menu")).toBeInTheDocument();
    screen.getByRole("button", { name: "Show all items" }).click();
    expect(onResetFilter).toHaveBeenCalledTimes(1);
  });
});

describe("RestaurantMenuListSkeleton", () => {
  it("shows a loading label and skeleton rows", () => {
    render(<RestaurantMenuListSkeleton rows={2} />);

    expect(screen.getByLabelText("Loading menu")).toBeInTheDocument();
    expect(screen.getByText("Loading menu…")).toBeInTheDocument();
  });
});
