import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RestaurantReviewsSection from "@/components/restaurants/RestaurantReviewsSection";
import { publicApi } from "@/services/customerApi";

vi.mock("@/services/customerApi", () => ({
  publicApi: {
    getPublicRestaurantReviews: vi.fn(),
  },
}));

const getPublicRestaurantReviewsMock = vi.mocked(publicApi.getPublicRestaurantReviews);

describe("RestaurantReviewsSection", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing while loading when hideWhenEmpty is enabled", () => {
    getPublicRestaurantReviewsMock.mockReturnValue(new Promise(() => undefined));

    const { container } = render(
      <RestaurantReviewsSection restaurantId={11} reviewCount={2} hideWhenEmpty />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("Customer reviews")).not.toBeInTheDocument();
  });

  it("renders nothing after loading when there are zero reviews and hideWhenEmpty is enabled", async () => {
    getPublicRestaurantReviewsMock.mockResolvedValue({
      results: [],
      review_count: 0,
      avg_rating: null,
      page: 1,
      page_size: 5,
      total: 0,
      total_pages: 0,
    });

    const { container } = render(
      <RestaurantReviewsSection restaurantId={11} reviewCount={2} hideWhenEmpty />,
    );

    await waitFor(() => {
      expect(container).toBeEmptyDOMElement();
    });
    expect(screen.queryByText(/No reviews yet/i)).not.toBeInTheDocument();
  });

  it("still shows the empty-state message when hideWhenEmpty is disabled", async () => {
    getPublicRestaurantReviewsMock.mockResolvedValue({
      results: [],
      review_count: 0,
      avg_rating: null,
      page: 1,
      page_size: 5,
      total: 0,
      total_pages: 0,
    });

    render(<RestaurantReviewsSection restaurantId={11} reviewCount={0} />);

    expect(await screen.findByText(/No reviews yet/i)).toBeInTheDocument();
  });

  it("renders reviews normally when hideWhenEmpty is enabled and reviews exist", async () => {
    getPublicRestaurantReviewsMock.mockResolvedValue({
      results: [
        {
          id: 1,
          customer_name: "Alex",
          rating: 5,
          comment: "Great food",
          created_at: "2026-01-01T00:00:00Z",
          owner_reply: null,
          owner_replied_at: null,
        },
      ],
      review_count: 1,
      avg_rating: 5,
      page: 1,
      page_size: 5,
      total: 1,
      total_pages: 1,
    });

    render(
      <RestaurantReviewsSection restaurantId={11} reviewCount={1} avgRating={5} hideWhenEmpty />,
    );

    expect(await screen.findByRole("heading", { name: "Customer reviews" })).toBeInTheDocument();
    expect(screen.getByText("Great food")).toBeInTheDocument();
  });
});
