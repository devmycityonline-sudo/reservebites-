/** Customer-facing labels for dish sort chips on search results. */
export const DISH_SORT_CHIP_LABELS = {
  price_asc: 'Price · Low to High',
  price_desc: 'Price · High to Low',
} as const;

export type DishPriceSortOption = keyof typeof DISH_SORT_CHIP_LABELS;
