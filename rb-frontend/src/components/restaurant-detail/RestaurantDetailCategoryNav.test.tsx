import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RestaurantDetailCategoryNav } from "./RestaurantDetailCategoryNav";

describe("RestaurantDetailCategoryNav", () => {
  it("keeps the sidebar shell when a diet filter leaves no categories", () => {
    render(
      <RestaurantDetailCategoryNav
        variant="sidebar"
        tabs={[]}
        activeTabId=""
        onSelect={() => undefined}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Menu categories" })).toBeInTheDocument();
    expect(screen.getByText("Categories")).toBeInTheDocument();
    expect(screen.getByText("No categories match this diet filter.")).toBeInTheDocument();
  });

  it("hides the mobile bar when there are no categories", () => {
    const { container } = render(
      <RestaurantDetailCategoryNav
        variant="bar"
        tabs={[]}
        activeTabId=""
        onSelect={() => undefined}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
