import React, { useEffect, useRef } from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
  threshold?: number; // px distance from edge to start auto-scroll
  speed?: number; // px per frame approximation
};

export const AutoScrollContainer: React.FC<Props> = ({ children, className, threshold = 80, speed = 12 }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current == null) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      rafRef.current = null;
      const p = pointerRef.current;
      if (!p) return;
      const rect = el.getBoundingClientRect();
      // horizontal
      if (p.x - rect.left < threshold) {
        el.scrollLeft -= speed;
      } else if (rect.right - p.x < threshold) {
        el.scrollLeft += speed;
      }
      // vertical
      if (p.y - rect.top < threshold) {
        el.scrollTop -= speed;
      } else if (rect.bottom - p.y < threshold) {
        el.scrollTop += speed;
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [threshold, speed]);

  return (
    <div ref={ref} className={className} style={{ overflow: "auto" }}>
      {children}
    </div>
  );
};

export default AutoScrollContainer;
