import type { TakeawayOrder } from "@/types/order";

export function formatOrderItemsSummary(
  items: { quantity: number; menu_item_name: string; variant_name?: string }[],
  maxItems = 3,
): string {
  if (!items.length) return "No items";
  const parts = items.slice(0, maxItems).map((item) => {
    const name = item.variant_name
      ? `${item.menu_item_name} (${item.variant_name})`
      : item.menu_item_name;
    return `${item.quantity}× ${name}`;
  });
  if (items.length > maxItems) {
    parts.push(`+${items.length - maxItems} more`);
  }
  return parts.join(", ");
}

export function formatOrderItemsList(
  order: Pick<TakeawayOrder, "items">,
): { label: string; qty: number; total: string; note?: string }[] {
  return order.items.map((item) => ({
    qty: item.quantity,
    label: item.variant_name
      ? `${item.menu_item_name} · ${item.variant_name}`
      : item.menu_item_name,
    total: item.item_total,
    note: item.special_instructions?.trim() || undefined,
  }));
}
