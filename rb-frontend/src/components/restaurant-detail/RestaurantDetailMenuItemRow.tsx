import { motion } from "framer-motion";
import { Flame, Minus, Plus } from "lucide-react";

import { FoodTypeIcon } from "@/components/menu/FoodTypeIcon";
import { formatComboIncludes } from "@/lib/menuItemCart";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { cn } from "@/lib/utils";
import type { APIMenuItem } from "@/types/customer";

import { menuItemDescriptionLine } from "./restaurantDetailUtils";

type RestaurantDetailMenuItemRowProps = {
  item: APIMenuItem;
  quantity: number;
  displayPrice: string;
  orderingDisabled?: boolean;
  browseOnly?: boolean;
  highlighted?: boolean;
  onAdd: () => void;
  onDecrease: () => void;
  onOpen?: () => void;
  itemRef?: (el: HTMLElement | null) => void;
};

export function RestaurantDetailMenuItemRow({
  item,
  quantity,
  displayPrice,
  orderingDisabled = false,
  browseOnly = false,
  highlighted = false,
  onAdd,
  onDecrease,
  onOpen,
  itemRef,
}: RestaurantDetailMenuItemRowProps) {
  const description = menuItemDescriptionLine(item, formatComboIncludes);
  const muted = orderingDisabled && !browseOnly;
  const interactive = !orderingDisabled || browseOnly;

  return (
    <motion.article
      ref={itemRef}
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      role={interactive && onOpen ? "button" : undefined}
      tabIndex={interactive && onOpen ? 0 : undefined}
      onClick={() => {
        if (interactive && onOpen) onOpen();
      }}
      onKeyDown={(event) => {
        if (!interactive || !onOpen) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "flex items-stretch gap-3 rounded-2xl border bg-white p-3 transition-all sm:gap-4 sm:p-3.5",
        muted
          ? "border-gray-200 bg-gray-100/80"
          : "border-gray-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.05)]",
        highlighted && "border-[#FF5722] bg-[#FFF8F5] ring-1 ring-[#FF5722]/20",
        interactive && onOpen && "cursor-pointer hover:border-[#FFCCBC] hover:shadow-[0_6px_20px_rgba(255,87,34,0.1)]",
      )}
    >
      <div className="relative h-[4.75rem] w-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-gray-100 sm:h-[5.25rem] sm:w-[5.25rem]">
        <img
          src={getMenuItemImage(item.image)}
          alt={item.name}
          className={cn("h-full w-full object-cover", muted && "opacity-60 grayscale")}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <div className="flex items-center gap-2">
          <FoodTypeIcon type={item.food_type} size="xs" />
          {item.is_featured ? (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#FF5722]">
              <Flame className="h-3 w-3" />
              Bestseller
            </span>
          ) : null}
        </div>
        <h4
          className={cn(
            "mt-1 text-base font-semibold leading-snug",
            muted ? "text-gray-600" : "text-[#1F1A17]",
          )}
        >
          {item.name}
        </h4>
        {description ? (
          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#8A817A]">{description}</p>
        ) : null}
        <p
          className={cn(
            "mt-1.5 text-base font-bold tabular-nums",
            muted ? "text-gray-600" : "text-[#1F1A17]",
          )}
        >
          {displayPrice}
        </p>
      </div>

      {!browseOnly ? (
        <div className="flex shrink-0 items-center self-center" onClick={(e) => e.stopPropagation()}>
          {quantity > 0 ? (
            <div
              className={cn(
                "flex items-center gap-1 rounded-full border px-1.5 py-0.5",
                muted ? "border-gray-300 bg-gray-200" : "border-[#FF5722] bg-white",
              )}
            >
              <button
                type="button"
                className="inline-flex h-9 w-8 items-center justify-center"
                aria-label={`Decrease ${item.name}`}
                onClick={onDecrease}
              >
                <Minus className={cn("h-4 w-4", muted ? "text-gray-600" : "text-[#FF5722]")} />
              </button>
              <span
                className={cn(
                  "min-w-[1.25rem] text-center text-sm font-bold tabular-nums",
                  muted ? "text-gray-600" : "text-[#FF5722]",
                )}
              >
                {quantity}
              </span>
              <button
                type="button"
                disabled={orderingDisabled}
                className="inline-flex h-9 w-8 items-center justify-center disabled:opacity-50"
                aria-label={`Increase ${item.name}`}
                onClick={onAdd}
              >
                <Plus className={cn("h-4 w-4", muted ? "text-gray-500" : "text-[#FF5722]")} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={orderingDisabled}
              onClick={onAdd}
              className={cn(
                "inline-flex h-9 min-w-[4.75rem] items-center justify-center gap-0.5 rounded-full border px-3 text-sm font-bold transition-colors",
                orderingDisabled
                  ? "cursor-not-allowed border-gray-300 bg-gray-200 text-gray-500"
                  : "border-[#FF5722] bg-white text-[#FF5722] hover:bg-[#FFF8F5] active:scale-[0.98]",
              )}
            >
              Add +
            </button>
          )}
        </div>
      ) : null}
    </motion.article>
  );
}

type RestaurantDetailMenuSectionProps = {
  title: string;
  subtitle?: string;
  sectionRef?: (el: HTMLElement | null) => void;
  children: React.ReactNode;
  className?: string;
};

export function RestaurantDetailMenuSection({
  title,
  subtitle,
  sectionRef,
  children,
  className,
}: RestaurantDetailMenuSectionProps) {
  return (
    <section ref={sectionRef} className={cn("space-y-3", className)}>
      <div className="px-0.5">
        <h3 className="text-xl font-bold tracking-tight text-[#1F1A17]">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-sm text-[#8A817A]">{subtitle}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
