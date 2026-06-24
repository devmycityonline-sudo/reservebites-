import type { DeliveryOrder } from "@/types/customer";

const STORAGE_KEY = "rb_agent_declined_orders";

export type DeclinedOrderEntry = {
  order: DeliveryOrder;
  declinedAt: string;
};

export function loadDeclinedOrders(): DeclinedOrderEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DeclinedOrderEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDeclinedOrder(order: DeliveryOrder): DeclinedOrderEntry[] {
  const entry: DeclinedOrderEntry = { order, declinedAt: new Date().toISOString() };
  const existing = loadDeclinedOrders().filter((e) => e.order.order_number !== order.order_number);
  const next = [entry, ...existing].slice(0, 50);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}

export function clearDeclinedHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
