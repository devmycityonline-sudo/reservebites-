/** True when the element has content below the visible fold. */
export function elementHasScrollOverflow(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight + 1;
}

/** Bob cycle for the floating scroll-hint indicator (seconds). */
export const SCROLL_HINT_BOB_DURATION_S = 1.35;

/** Vertical bob distance for the scroll-hint icon (px). */
export const SCROLL_HINT_BOB_DISTANCE_PX = 5;
