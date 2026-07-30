import { describe, expect, it } from "vitest";

import {
  kitchenTableDishAction,
  orderHasPendingKitchenItems,
  orderShowsPendingAmendBadge,
  WAITING_FOR_DELIVERY_AGENT_LABEL,
  worstKitchenStatus,
  type ClubbedKdsDish,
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

const readyDish = (overrides: Partial<ClubbedKdsDish> = {}): ClubbedKdsDish => ({
  key: "1:none",
  menuItemId: 1,
  variantId: null,
  name: "Pack of 4",
  quantity: 1,
  kitchenStatus: "ready",
  specialInstructions: [],
  representativeItemId: 1,
  ...overrides,
});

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

describe("kitchenTableDishAction", () => {
  it("blocks Mark Served for delivery dishes at kitchen ready", () => {
    const action = kitchenTableDishAction(readyDish(), [
      baseOrder({ service_type: "delivery", status: "ready" }),
    ]);
    expect(action).toEqual({ kind: "waiting_agent" });
    expect(WAITING_FOR_DELIVERY_AGENT_LABEL).toBe("Waiting for delivery agent");
  });

  it("keeps Mark Served for dine-in dishes at kitchen ready", () => {
    const action = kitchenTableDishAction(readyDish(), [
      baseOrder({ service_type: "dine_in", status: "ready" }),
    ]);
    expect(action).toEqual({ kind: "advance", label: "Mark Served" });
  });

  it("still advances delivery dishes that are not yet kitchen ready", () => {
    const action = kitchenTableDishAction(readyDish({ kitchenStatus: "preparing" }), [
      baseOrder({ service_type: "delivery", status: "preparing" }),
    ]);
    expect(action).toEqual({ kind: "advance", label: "Mark Ready" });
  });
});
