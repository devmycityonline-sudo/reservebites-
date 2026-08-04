import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Bike, Car, ShoppingBag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useLocation } from "react-router-dom";

import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS, orderModeFromPath, type CanonicalOrderMode } from "@/lib/orderMode";
import { cn } from "@/lib/utils";

type ServicePill = {
  mode: CanonicalOrderMode;
  title: string;
  short: string;
  Icon: LucideIcon;
  route: string;
};

const pills: ServicePill[] = [
  {
    mode: "delivery",
    title: "Delivery",
    short: "To your door",
    Icon: Bike,
    route: ORDER_MODE_HUB_PATHS.delivery,
  },
  {
    mode: "dine_in",
    title: "Dine In",
    short: "Book a table",
    Icon: UtensilsCrossed,
    route: ORDER_MODE_HUB_PATHS.dine_in,
  },
  {
    mode: "drive_through",
    title: "Drive Thru",
    short: "From your car",
    Icon: Car,
    route: ORDER_MODE_HUB_PATHS.drive_through,
  },
  {
    mode: "takeaway",
    title: "Takeaway",
    short: "Pick up",
    Icon: ShoppingBag,
    route: ORDER_MODE_HUB_PATHS.takeaway,
  },
];

/**
 * Compact segmented order-mode control with a sliding active pill.
 */
const ServiceCards = () => {
  const { requestNavigateToMode } = useModeSwitchGuard();
  const { pathname } = useLocation();
  const pathMode = orderModeFromPath(pathname);
  const [pendingMode, setPendingMode] = useState<CanonicalOrderMode | null>(null);
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const activeMode = pendingMode ?? pathMode;

  useEffect(() => {
    setPendingMode(null);
  }, [pathMode]);

  useEffect(() => {
    const measure = () => {
      if (!activeMode) {
        setIndicator({ left: 0, width: 0, ready: false });
        return;
      }
      const btn = btnRefs.current[activeMode];
      const parent = listRef.current;
      if (!btn || !parent) return;
      const parentRect = parent.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setIndicator({
        left: btnRect.left - parentRect.left + parent.scrollLeft,
        width: btnRect.width,
        ready: true,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (listRef.current) ro?.observe(listRef.current);
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [activeMode]);

  return (
    <section className="relative z-[1] mt-rb-3 px-rb-4 md:mt-rb-4 md:px-6 lg:px-8 xl:px-10" aria-label="Order modes">
      <div
        ref={listRef}
        className={cn(
          "relative grid grid-cols-4 gap-0.5 rounded-2xl border border-black/[0.06] bg-white p-1 shadow-md shadow-black/[0.06]",
          "sm:gap-1 sm:p-1.5",
        )}
        role="tablist"
        aria-label="Choose how you want to order"
      >
        {indicator.ready ? (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute top-1 bottom-1 z-0 rounded-xl bg-brand-soft sm:top-1.5 sm:bottom-1.5"
            initial={false}
            animate={{ left: indicator.left, width: indicator.width }}
            transition={
              reduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
          />
        ) : null}

        {pills.map(({ mode, title, short, Icon, route }) => {
          const pressed = activeMode === mode;
          return (
            <button
              key={mode}
              ref={(node) => {
                btnRefs.current[mode] = node;
              }}
              type="button"
              role="tab"
              aria-selected={pressed}
              aria-pressed={pressed}
              aria-current={pressed ? "true" : undefined}
              onClick={() => {
                setPendingMode(mode);
                requestNavigateToMode(route);
              }}
              className={cn(
                "group/pill relative z-[1] flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center sm:flex-row sm:gap-2.5 sm:px-3 sm:py-2.5 sm:text-left",
                "home-ease transition-colors duration-200 rb-focus-ring",
                "motion-safe:active:scale-[0.98]",
                pressed ? "text-brand-deep" : "text-gray-600 hover:text-gray-900",
              )}
            >
              <span
                className={cn(
                  "home-pill-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9",
                  pressed
                    ? "bg-brand-orange/20 text-brand-deep"
                    : "bg-brand-orange/10 text-brand-orange group-hover/pill:bg-brand-soft group-hover/pill:text-brand-deep",
                )}
              >
                <Icon className="h-4 w-4 text-brand-orange" aria-hidden />
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block truncate text-[11px] font-bold leading-tight sm:text-sm",
                    pressed ? "text-brand-deep" : "text-gray-800",
                  )}
                >
                  {title}
                </span>
                <span
                  className={cn(
                    "mt-0.5 hidden truncate text-[10px] leading-tight sm:block",
                    pressed ? "text-brand-deep/65" : "text-muted-foreground",
                  )}
                >
                  {short}
                </span>
              </span>
              {pressed ? (
                <span
                  aria-hidden
                  className="absolute bottom-1 left-1/2 h-0.5 w-5 -translate-x-1/2 rounded-full bg-brand-orange sm:hidden"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default ServiceCards;
