import { type RefObject, useEffect } from "react";

/**
 * After scroll settles, gently center the nearest [data-magnetic] child.
 * Uses scrollLeft only (no layout thrash). Respects reduced-motion.
 * Skips while [data-programmatic-scroll] is set (arrow / code-driven scrolls).
 */
export function useMagneticScrollSnap(
  ref: RefObject<HTMLElement | null>,
  deps: unknown[] = [],
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let settleTimer = 0;
    let snapping = false;

    const isProgrammatic = () => el.dataset.programmaticScroll === "1";

    const settle = () => {
      if (snapping || isProgrammatic()) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>("[data-magnetic]"));
      if (items.length === 0) return;

      const elRect = el.getBoundingClientRect();
      const viewCenter = elRect.left + elRect.width / 2;
      let best: HTMLElement | null = null;
      let bestDist = Infinity;
      let bestCenter = viewCenter;

      for (const item of items) {
        const r = item.getBoundingClientRect();
        const center = r.left + r.width / 2;
        const dist = Math.abs(center - viewCenter);
        if (dist < bestDist) {
          bestDist = dist;
          best = item;
          bestCenter = center;
        }
      }

      if (!best || bestDist < 6) return;
      // Magnetic pull only when reasonably near a card
      if (bestDist > el.clientWidth * 0.42) return;

      const delta = bestCenter - viewCenter;
      if (Math.abs(delta) < 2) return;

      const next = el.scrollLeft + delta;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clamped = Math.max(0, Math.min(next, maxScroll));

      snapping = true;
      el.scrollTo({ left: clamped, behavior: reduceMotion ? "auto" : "smooth" });
      window.setTimeout(() => {
        snapping = false;
      }, reduceMotion ? 0 : 280);
    };

    const onScroll = () => {
      if (isProgrammatic()) return;
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 90);
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle as EventListener);
    return () => {
      window.clearTimeout(settleTimer);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", settle as EventListener);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls freshness via deps
  }, [ref, ...deps]);
}
