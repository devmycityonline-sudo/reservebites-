import { useEffect, useState } from "react";

/**
 * Column counts matching `RESTAURANT_CARD_GRID_CLASS`:
 * grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5
 */
function getRestaurantGridColumns(): number {
  if (typeof window === "undefined") return 1;
  if (window.matchMedia("(min-width: 1280px)").matches) return 5;
  if (window.matchMedia("(min-width: 1024px)").matches) return 4;
  if (window.matchMedia("(min-width: 768px)").matches) return 3;
  if (window.matchMedia("(min-width: 640px)").matches) return 2;
  return 1;
}

/** Cards per "page": columns × rows (default 2 rows on every breakpoint). */
export function useRestaurantGridPageSize(rows = 2): number {
  const [pageSize, setPageSize] = useState(() => getRestaurantGridColumns() * rows);

  useEffect(() => {
    const update = () => setPageSize(getRestaurantGridColumns() * rows);
    update();

    const queries = [
      window.matchMedia("(min-width: 640px)"),
      window.matchMedia("(min-width: 768px)"),
      window.matchMedia("(min-width: 1024px)"),
      window.matchMedia("(min-width: 1280px)"),
    ];
    queries.forEach((mql) => mql.addEventListener("change", update));
    return () => queries.forEach((mql) => mql.removeEventListener("change", update));
  }, [rows]);

  return pageSize;
}
