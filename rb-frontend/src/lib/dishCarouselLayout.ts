export const DISH_CARD_GAP_PX = 16;

export function getVisibleDishCount(viewportWidth: number): number {
  if (viewportWidth >= 1024) return 5;
  if (viewportWidth >= 768) return 3;
  return 2;
}

export function getDishCardGap(viewportWidth: number): number {
  if (viewportWidth >= 1024) return 16;
  if (viewportWidth >= 768) return 12;
  return 8;
}

/** Floor card width so N cards + gaps never exceed the scroll viewport (avoids edge clipping). */
export function getDishCardWidth(containerWidth: number, viewportWidth: number): number | null {
  if (containerWidth <= 0) return null;

  const visibleCount = getVisibleDishCount(viewportWidth);
  const gap = getDishCardGap(viewportWidth);
  const gapTotal = (visibleCount - 1) * gap;
  const cardWidth = Math.floor((containerWidth - gapTotal) / visibleCount);

  return cardWidth > 0 ? cardWidth : null;
}

export function getDishPageWidth(cardWidth: number, visibleCount: number, gap: number): number {
  return visibleCount * cardWidth + (visibleCount - 1) * gap;
}

export function getDishCarouselPageScrollLeft(
  scrollLeft: number,
  direction: -1 | 1,
  pageWidth: number,
  maxScrollLeft: number,
): number {
  const next = scrollLeft + direction * pageWidth;
  return Math.min(maxScrollLeft, Math.max(0, next));
}
