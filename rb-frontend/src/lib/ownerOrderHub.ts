import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

export type ServiceChannel = "delivery" | "takeaway" | "drive_through" | "dine_in";

export type OrderTabKey = "new" | "preparing" | "ready" | "completed";

export const SERVICE_CHANNELS: { key: ServiceChannel; label: string }[] = [
  { key: "delivery", label: "Delivery" },
  { key: "takeaway", label: "Takeaway" },
  { key: "drive_through", label: "Drive-through" },
  { key: "dine_in", label: "Dine-in" },
];

export function orderMatchesTab(order: TakeawayOrder, tab: OrderTabKey, channel: ServiceChannel): boolean {
  const status = order.status;
  const queueStatus = order.queue_status || "";

  if (channel === "takeaway" || channel === "dine_in") {
    if (tab === "new") return status === "pending";
    if (tab === "preparing") return ["accepted", "confirmed", "preparing"].includes(status);
    if (tab === "ready") return ["ready", "ready_for_pickup"].includes(status);
    if (tab === "completed") {
      return ["picked_up", "completed", "cancelled", "rejected", "delivered"].includes(status);
    }
  }

  if (channel === "drive_through") {
    if (tab === "new") return status === "pending";
    if (tab === "preparing") {
      return ["confirmed", "accepted", "preparing"].includes(status) || queueStatus === "preparing";
    }
    if (tab === "ready") {
      return ["ready", "ready_for_pickup"].includes(status) || ["ready", "at_window"].includes(queueStatus);
    }
    if (tab === "completed") {
      return ["picked_up", "completed", "cancelled", "rejected"].includes(status) || queueStatus === "collected";
    }
  }

  return false;
}

export const deliveryNextAction: Partial<
  Record<TakeawayOrderStatus, { status: TakeawayOrderStatus; label: string }>
> = {
  pending: { status: "confirmed", label: "Accept Order" },
  confirmed: { status: "preparing", label: "Start Preparing" },
  accepted: { status: "preparing", label: "Start Preparing" },
  preparing: { status: "ready", label: "Mark Ready" },
  // Ready has no restaurant CTA: auto-dispatch / delivery-agent accept moves
  // READY → PICKED_UP; agent app then handles out_for_delivery → delivered.
};

export const dineInNextAction: Partial<
  Record<TakeawayOrderStatus, { status: TakeawayOrderStatus; label: string }>
> = {
  pending: { status: "accepted", label: "Accept" },
  accepted: { status: "preparing", label: "Start Prep" },
  confirmed: { status: "preparing", label: "Start Prep" },
  preparing: { status: "ready", label: "Mark Ready" },
  ready: { status: "completed", label: "Mark Served" },
  ready_for_pickup: { status: "completed", label: "Mark Served" },
};

export function driveThroughAction(order: TakeawayOrder): { action: string; label: string } | null {
  const queueStatus = order.queue_status || "waiting";
  if (order.status === "pending") return { action: "accept", label: "Accept" };
  if (order.status === "confirmed" || order.status === "accepted") {
    return { action: "preparing", label: "Start Preparing" };
  }
  if (order.status === "preparing" || queueStatus === "preparing") {
    return { action: "ready", label: "Mark Ready" };
  }
  if (queueStatus === "ready") return { action: "at_window", label: "Call to Window" };
  if (queueStatus === "at_window") return { action: "collected", label: "Mark Collected" };
  return null;
}
