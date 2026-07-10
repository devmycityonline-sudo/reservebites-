import { describe, expect, it } from "vitest";

import {
  orderHasPendingKitchenItems,
  orderShowsPendingAmendBadge,
  worstKitchenStatus,
} from "./staffKdsUtils";
import type { TakeawayOrder } from "@/types/order";

const baseOrder = (overrides: Partial<TakeawayOrder> = {}): TakeawayOrder =>
  ({
    id: 1,
    order_number: "RB-1",
    status: "ready",
    service_type: "dine_in",
    items: [],
    version: 1,
    created_at: new Date().toISOString(),
    ...overrides,
  }) as TakeawayOrder;

describe("orderHasPendingKitchenItems", () => {
  it("detects pending lines on a ready ticket", () => {
    const order = baseOrder({
      items: [
        {
          id: 1,
          menu_item_name: "Naan",
          quantity: 1,
          kitchen_status: "ready",
          item_status: "active",
        } as TakeawayOrder["items"][number],
        {
          id: 2,
          menu_item_name: "Curry",
          quantity: 1,
          kitchen_status: "pending",
          item_status: "active",
        } as TakeawayOrder["items"][number],
      ],
    });
    expect(orderHasPendingKitchenItems(order)).toBe(true);
    expect(orderShowsPendingAmendBadge(order)).toBe(true);
  });

  it("does not flag fully ready tickets", () => {
    const order = baseOrder({
      items: [
        {
          id: 1,
          menu_item_name: "Naan",
          quantity: 1,
          kitchen_status: "ready",
          item_status: "active",
        } as TakeawayOrder["items"][number],
      ],
    });
    expect(orderHasPendingKitchenItems(order)).toBe(false);
    expect(orderShowsPendingAmendBadge(order)).toBe(false);
  });
});

describe("worstKitchenStatus", () => {
  it("keeps pending when clubbing repeat dishes on a table", () => {
    expect(worstKitchenStatus(["served", "pending"])).toBe("pending");
  });
});
