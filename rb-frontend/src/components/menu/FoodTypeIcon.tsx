import type { FoodType } from "@/types/menu";
import { cn } from "@/lib/utils";

export const FOOD_TYPE_LABELS: Record<FoodType, string> = {
  veg: "Veg",
  non_veg: "Non-Veg",
  egg: "Egg",
  jain: "Jain",
  vegan: "Vegan",
};

type FoodTypeIconProps = {
  type: FoodType;
  size?: "xs" | "sm" | "md";
  className?: string;
  title?: string;
};

const SIZE_PX = { xs: 14, sm: 18, md: 22 } as const;

/** FSSAI-style dietary markers (veg / non-veg / egg) plus distinct Jain & Vegan badges. */
export function FoodTypeIcon({ type, size = "sm", className, title }: FoodTypeIconProps) {
  const dim = SIZE_PX[size];
  const label = title ?? FOOD_TYPE_LABELS[type];

  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 16 16"
      className={cn("shrink-0", className)}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {type === "veg" ? (
        <>
          <rect x="1" y="1" width="14" height="14" fill="#fff" stroke="#16a34a" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="4" fill="#16a34a" />
        </>
      ) : null}
      {type === "non_veg" ? (
        <>
          <rect x="1" y="1" width="14" height="14" fill="#fff" stroke="#b91c1c" strokeWidth="1.5" />
          <polygon points="8,4 12,12 4,12" fill="#b91c1c" />
        </>
      ) : null}
      {type === "egg" ? (
        <>
          <rect x="1" y="1" width="14" height="14" fill="#fff" stroke="#d97706" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="4" fill="#f59e0b" />
        </>
      ) : null}
      {type === "jain" ? (
        <>
          <rect x="1" y="1" width="14" height="14" fill="#ecfccb" stroke="#65a30d" strokeWidth="1.5" />
          <text
            x="8"
            y="11"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill="#4d7c0f"
            fontFamily="system-ui, sans-serif"
          >
            J
          </text>
        </>
      ) : null}
      {type === "vegan" ? (
        <>
          <rect x="1" y="1" width="14" height="14" fill="#f0fdf4" stroke="#15803d" strokeWidth="1.5" />
          <path
            d="M8 3.5 C6.5 6 5 7.5 5 9.5 C5 11 6 12 8 12.5 C10 12 11 11 11 9.5 C11 7.5 9.5 6 8 3.5 Z"
            fill="#15803d"
          />
          <path d="M8 3.5 L8 12" stroke="#86efac" strokeWidth="0.75" />
        </>
      ) : null}
    </svg>
  );
}

export const FOOD_TYPE_OPTIONS: { value: FoodType; label: string }[] = (
  Object.keys(FOOD_TYPE_LABELS) as FoodType[]
).map((value) => ({ value, label: FOOD_TYPE_LABELS[value] }));
