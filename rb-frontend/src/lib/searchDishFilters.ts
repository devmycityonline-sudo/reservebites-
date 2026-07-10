import type { FoodType, MenuItemSearchResult } from '@/types/customer';

export type DishFoodFilter = 'all' | 'veg' | 'non_veg';
export type DishSortOption = 'relevance' | 'price_asc' | 'price_desc' | 'rating_desc';

export function isVegFoodType(foodType: FoodType): boolean {
  return foodType === 'veg' || foodType === 'jain' || foodType === 'vegan';
}

export function applyDishResultFilters(
  dishes: MenuItemSearchResult[],
  {
    foodFilter,
    sort,
  }: {
    foodFilter: DishFoodFilter;
    sort: DishSortOption;
  },
): MenuItemSearchResult[] {
  let next = [...dishes];

  if (foodFilter === 'veg') {
    next = next.filter((dish) => isVegFoodType(dish.food_type));
  } else if (foodFilter === 'non_veg') {
    next = next.filter((dish) => !isVegFoodType(dish.food_type));
  }

  if (sort === 'price_asc') {
    next.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sort === 'price_desc') {
    next.sort((a, b) => Number(b.price) - Number(a.price));
  } else if (sort === 'rating_desc') {
    next.sort((a, b) => {
      const ratingA = a.restaurant_avg_rating ?? -1;
      const ratingB = b.restaurant_avg_rating ?? -1;
      if (ratingB !== ratingA) return ratingB - ratingA;
      return (b.restaurant_review_count ?? 0) - (a.restaurant_review_count ?? 0);
    });
  }

  return next;
}
