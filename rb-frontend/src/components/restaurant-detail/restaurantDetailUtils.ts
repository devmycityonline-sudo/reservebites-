import {
  Beef,
  Cake,
  Coffee,
  Flame,
  Gift,
  Pizza,
  Salad,
  Soup,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from "lucide-react";

import { formatMenuTitleCase } from "@/lib/menuDisplay";
import type { APIMenuItem } from "@/types/customer";

const CATEGORY_ICON_RULES: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /pizza/i, icon: Pizza },
  { match: /biryani|rice|pulao/i, icon: Soup },
  { match: /beverage|drink|juice|coffee|tea|lassi|mojito|shake|cola/i, icon: Coffee },
  { match: /starter|appetizer|snack|roll|tikka|kebab/i, icon: Salad },
  { match: /dessert|sweet|cake|ice.?cream|brownie|jamun|rasmalai/i, icon: Cake },
  { match: /combo|meal|thali|bundle/i, icon: Gift },
  { match: /pasta|noodle|chinese|hakka/i, icon: UtensilsCrossed },
  { match: /bar|wine|beer|cocktail/i, icon: Wine },
  { match: /burger|grill|steak|mutton|chicken|non.?veg/i, icon: Beef },
];

export function getCategoryNavIcon(name: string): LucideIcon {
  const label = name.trim();
  for (const rule of CATEGORY_ICON_RULES) {
    if (rule.match.test(label)) return rule.icon;
  }
  return UtensilsCrossed;
}

export function getRecommendedMenuItems(items: APIMenuItem[], limit = 8): APIMenuItem[] {
  const featured = items.filter((item) => item.is_featured);
  if (featured.length > 0) return featured.slice(0, limit);
  return items.slice(0, Math.min(limit, 6));
}

export function formatRestaurantMetaLine(parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(" · ");
}

export function formatTodayHoursLabel(
  hours: Record<string, { is_open: boolean; open: string; close: string }> | undefined,
): string | null {
  if (!hours) return null;
  const dayKey = new Date()
    .toLocaleDateString("en-US", { weekday: "long" })
    .toLowerCase();
  const today = hours[dayKey];
  if (!today) return null;
  if (!today.is_open) return "Closed today";
  if (today.open && today.close) return `Open today ${today.open}–${today.close}`;
  return "Open today";
}

export function formatCategoryNavLabel(name: string): string {
  return formatMenuTitleCase(name);
}

export function menuItemDescriptionLine(item: APIMenuItem, formatComboIncludes: (c: APIMenuItem["combo_components"]) => string): string {
  const description = item.description?.trim();
  if (description) return description;
  if (item.item_type === "combo" && item.combo_components?.length) {
    return `Includes: ${formatComboIncludes(item.combo_components)}`;
  }
  if (
    item.item_type !== "combo" &&
    (item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0))
  ) {
    return "Customizable · variants & add-ons";
  }
  return "";
}

export const RecommendedNavIcon = Flame;
