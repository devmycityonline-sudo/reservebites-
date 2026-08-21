import { useEffect, useState, type RefObject } from "react";

import { elementHasScrollOverflow } from "@/lib/adminUserDetailPanelScrollHint";

export function useAdminUserDetailScrollHint(
  scrollContainerRef: RefObject<HTMLDivElement | null>,
  userId: number,
) {
  const [dismissed, setDismissed] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    setDismissed(false);
    setHasOverflow(false);
  }, [userId]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const measureOverflow = () => {
      setHasOverflow(elementHasScrollOverflow(container));
    };

    measureOverflow();

    const resizeObserver = new ResizeObserver(measureOverflow);
    resizeObserver.observe(container);

    return () => resizeObserver.disconnect();
  }, [scrollContainerRef, userId]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || dismissed || !hasOverflow) return;

    const dismissHint = () => setDismissed(true);

    const onScroll = () => {
      if (container.scrollTop > 0) dismissHint();
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    container.addEventListener("wheel", dismissHint, { passive: true });
    container.addEventListener("touchstart", dismissHint, { passive: true });

    return () => {
      container.removeEventListener("scroll", onScroll);
      container.removeEventListener("wheel", dismissHint);
      container.removeEventListener("touchstart", dismissHint);
    };
  }, [scrollContainerRef, dismissed, hasOverflow, userId]);

  return {
    showScrollHint: hasOverflow && !dismissed,
    hasOverflow,
    dismissed,
  };
}
