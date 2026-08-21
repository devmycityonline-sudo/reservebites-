export const ADD_RESTAURANT_QUERY = "add";

export function isAddRestaurantSheetOpen(params: URLSearchParams): boolean {
  return params.get(ADD_RESTAURANT_QUERY) === "1";
}

export function openAddRestaurantSearchParams(prev: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(prev);
  next.set(ADD_RESTAURANT_QUERY, "1");
  return next;
}

export function closeAddRestaurantSearchParams(prev: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(prev);
  next.delete(ADD_RESTAURANT_QUERY);
  return next;
}
