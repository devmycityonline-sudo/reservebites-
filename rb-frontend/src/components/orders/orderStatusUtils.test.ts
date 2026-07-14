import { describe, expect, it } from "vitest";

import {
  canCustomerCancel,
  getCustomerCancelBlockedMessage,
  getOrderStatusHeadline,
} from "@/components/orders/orderStatusUtils";

describe("getOrderStatusHeadline", () => {
  it("uses delivery copy when a delivery order is ready", () => {
    expect(getOrderStatusHeadline("ready", "delivery")).toBe(
      "Your order is ready — a delivery partner will pick it up soon",
    );
    expect(getOrderStatusHeadline("ready_for_pickup", "delivery")).toBe(
      "Your order is ready — a delivery partner will pick it up soon",
    );
  });

  it("uses pickup copy when a takeaway order is ready", () => {
    expect(getOrderStatusHeadline("ready", "takeaway")).toBe("Order is ready for pickup");
    expect(getOrderStatusHeadline("ready_for_pickup", "takeaway")).toBe("Order is ready for pickup");
  });

  it("uses service-specific preparing copy", () => {
    expect(getOrderStatusHeadline("preparing", "delivery")).toBe(
      "Your food is being prepared for delivery",
    );
    expect(getOrderStatusHeadline("preparing", "takeaway")).toBe("Your food is being prepared");
    expect(getOrderStatusHeadline("preparing", "dine_in")).toBe("Your food is being prepared");
    expect(getOrderStatusHeadline("preparing", "drive_through")).toBe("Your order is being prepared");
  });

  it("uses service-specific ready copy for dine-in and drive-through", () => {
    expect(getOrderStatusHeadline("ready", "dine_in")).toBe("Your order is ready to be served");
    expect(getOrderStatusHeadline("ready", "drive_through")).toBe(
      "Your order is ready at the drive-through lane",
    );
  });
});

describe("customer cancel eligibility", () => {
  it("allows cancellation only while pending", () => {
    expect(canCustomerCancel("pending")).toBe(true);
    expect(canCustomerCancel("accepted")).toBe(false);
    expect(canCustomerCancel("preparing")).toBe(false);
  });

  it("returns stage-specific blocked messages", () => {
    expect(getCustomerCancelBlockedMessage("pending")).toBeNull();
    expect(getCustomerCancelBlockedMessage("preparing")).toMatch(/cannot be cancelled at this stage/i);
    expect(getCustomerCancelBlockedMessage("accepted")).toMatch(/already accepted/i);
  });
});
