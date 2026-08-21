import { getRestaurantMenuEmptyStateCopy } from "@/lib/restaurantMenuEmptyState";
import type { DishFoodFilter } from "@/lib/searchDishFilters";

export type RestaurantMenuEmptyStateCopy = {
  title: string;
  subtitle: string;
  showResetFilter: boolean;
};

export function getRestaurantMenuEmptyStateCopy(
  flatMenuCount: number,
  foodFilter: DishFoodFilter,
): RestaurantMenuEmptyStateCopy {
  if (flatMenuCount === 0) {
    return {
      title: "No menu items yet",
      subtitle: "This branch hasn't added dishes yet — check back soon.",
      showResetFilter: false,
    };
  }

  return {
    title: `No ${foodFilter === "veg" ? "veg" : "non-veg"} items in this menu`,
    subtitle: "Try switching the diet filter to see more dishes.",
    showResetFilter: foodFilter !== "all",
  };
}

export type RestaurantCartEmptyState =
  | { status: "loading" }
  | { status: "no_menu"; message: string }
  | { status: "empty_cart"; message: string };

/** Cart sidebar empty copy — uses the same flatMenuCount signal as the main menu area. */
export function getRestaurantCartEmptyState(
  flatMenuCount: number,
  menuLoading: boolean,
): RestaurantCartEmptyState {
  if (menuLoading) {
    return { status: "loading" };
  }

  if (flatMenuCount === 0) {
    return {
      status: "no_menu",
      message: getRestaurantMenuEmptyStateCopy(0, "all").subtitle,
    };
  }

  return {
    status: "empty_cart",
    message: "Add items from the menu to get started.",
  };
}
