import { format } from "date-fns";
import type { LucideIcon } from "lucide-react";
import { BellRing, ChefHat, Clock, Package } from "lucide-react";

import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";
import { getTakeawayCustomerLabel } from "@/lib/takeawayQueue";

export type KdsQueueKey = "new" | "preparing" | "ready" | "completed";
export type KdsViewMode = "kanban" | "table" | "rail";
export type OwnerLiveViewMode = "cards" | KdsViewMode;
export type TableStatusFilter = "all" | KdsQueueKey | "cancelled";

export const KDS_VIEW_STORAGE_KEY = "rb-kds-view-mode";
export const OWNER_LIVE_VIEW_STORAGE_KEY = "rb-owner-live-view-mode";

export function readOwnerLiveViewMode(): OwnerLiveViewMode {
  try {
    const value = localStorage.getItem(OWNER_LIVE_VIEW_STORAGE_KEY);
    if (value === "cards" || value === "kanban" || value === "table" || value === "rail") return value;
  } catch {
    // ignore
  }
  return "cards";
}

export function orderMatchesSearch(order: TakeawayOrder, term: string): boolean {
  const q = term.toLowerCase().trim();
  if (!q) return true;
  const itemHit = order.items?.some(
    (item) =>
      item.menu_item_name?.toLowerCase().includes(q) ||
      item.variant_name?.toLowerCase().includes(q),
  );
  return (
    order.order_number.toLowerCase().includes(q) ||
    getTakeawayCustomerLabel(order).toLowerCase().includes(q) ||
    (order.customer_phone ?? "").includes(q) ||
    (order.table_number ?? "").toLowerCase().includes(q) ||
    String(order.token_number ?? "").includes(q) ||
    Boolean(itemHit)
  );
}

export const kdsQueues: {
  key: KdsQueueKey;
  label: string;
  icon: LucideIcon;
  accent: string;
  border: string;
  badge: string;
}[] = [
  {
    key: "new",
    label: "New",
    icon: BellRing,
    accent: "text-blue-600",
    border: "border-l-blue-500",
    badge: "bg-blue-100 text-blue-700",
  },
  {
    key: "preparing",
    label: "Preparing",
    icon: ChefHat,
    accent: "text-amber-600",
    border: "border-l-amber-500",
    badge: "bg-amber-100 text-amber-700",
  },
  {
    key: "ready",
    label: "Ready",
    icon: Package,
    accent: "text-green-600",
    border: "border-l-green-500",
    badge: "bg-green-100 text-green-700",
  },
  {
    key: "completed",
    label: "Completed",
    icon: Clock,
    accent: "text-slate-600",
    border: "border-l-slate-400",
    badge: "bg-slate-100 text-slate-700",
  },
];

const nextAction: Partial<Record<TakeawayOrderStatus, { status: TakeawayOrderStatus; label: string }>> = {
  pending: { status: "confirmed", label: "Accept Order" },
  confirmed: { status: "preparing", label: "Mark Preparing" },
  accepted: { status: "preparing", label: "Mark Preparing" },
  preparing: { status: "ready", label: "Mark Ready" },
};

export const isCancelledOrder = (order: TakeawayOrder) =>
  order.status === "cancelled" || order.status === "rejected";

export const serviceTypeLabel = (serviceType?: string) => {
  if (serviceType === "drive_through") return "Drive-through";
  if (serviceType === "takeaway") return "Takeaway";
  if (serviceType === "delivery") return "Delivery";
  if (serviceType === "dine_in") return "Dine-in";
  return "Order";
};

export const serviceTypeBadgeClass = (serviceType?: string) => {
  if (serviceType === "drive_through") return "border-violet-200 bg-violet-50 text-violet-700";
  if (serviceType === "delivery") return "border-teal-200 bg-teal-50 text-teal-700";
  if (serviceType === "dine_in") return "border-blue-200 bg-blue-50 text-blue-700";
  if (serviceType === "takeaway") return "border-sky-200 bg-sky-50 text-sky-700";
  return "border-slate-200 bg-slate-50 text-slate-700";
};

/** Shared copy for delivery Ready — agent/auto-dispatch owns the next step. */
export const WAITING_FOR_DELIVERY_AGENT_LABEL = "Waiting for delivery agent";

export const isDeliveryWaitingForAgent = (
  order: Pick<TakeawayOrder, "service_type" | "status">,
): boolean =>
  order.service_type === "delivery" &&
  (order.status === "ready" || order.status === "ready_for_pickup");

export const getOrderAction = (
  order: TakeawayOrder,
): { label: string; status: TakeawayOrderStatus } | "pending" | "waiting_agent" | null => {
  if (order.service_type === "drive_through") {
    const qs = order.queue_status || "waiting";
    if (order.status === "pending") return "pending";
    if (order.status === "confirmed" || order.status === "accepted") {
      return { label: "Mark Preparing", status: "preparing" };
    }
    if (order.status === "preparing" || qs === "preparing") {
      return { label: "Mark Ready", status: "ready" };
    }
    if (qs === "ready") return { label: "Call to Window", status: "ready_for_pickup" };
    if (qs === "at_window") return { label: "Mark Collected", status: "picked_up" };
    return null;
  }
  if (order.service_type === "dine_in") {
    if (order.status === "pending") return "pending";
    if (order.status === "accepted" || order.status === "confirmed") {
      return { label: "Mark Preparing", status: "preparing" };
    }
    if (order.status === "preparing") return { label: "Mark Ready", status: "ready" };
    if (order.status === "ready" || order.status === "ready_for_pickup") {
      return { label: "Mark Served", status: "completed" };
    }
    return null;
  }
  if (order.service_type === "delivery") {
    if (order.status === "pending") return "pending";
    if (order.status === "confirmed" || order.status === "accepted") {
      return { label: "Start Preparing", status: "preparing" };
    }
    if (order.status === "preparing") return { label: "Mark Ready", status: "ready" };
    if (isDeliveryWaitingForAgent(order)) {
      return "waiting_agent";
    }
    return null;
  }
  if (order.status === "pending") return "pending";
  const action = nextAction[order.status];
  if (!action) return null;
  return action;
};

export const getShortActionLabel = (
  action: ReturnType<typeof getOrderAction>,
): string => {
  if (action === "pending") return "Accept";
  if (action === "waiting_agent") return "Waiting";
  if (!action) return "—";
  if (action.label === "Mark Preparing" || action.label === "Start Preparing") return "Preparing";
  if (action.label === "Mark Ready") return "Ready";
  if (action.label === "Accept Order") return "Accept";
  if (action.label === "Mark Served") return "Served";
  return action.label;
};

export const getTableStatusBadge = (order: TakeawayOrder) => {
  if (isCancelledOrder(order)) {
    return { label: "Cancelled", className: "border-red-200 bg-red-50 text-red-700" };
  }
  if (order.status === "pending") {
    return { label: "New", className: "border-blue-200 bg-blue-50 text-blue-700" };
  }
  if (["confirmed", "accepted", "preparing"].includes(order.status)) {
    return { label: "Preparing", className: "border-amber-200 bg-amber-50 text-amber-700" };
  }
  if (["ready", "ready_for_pickup"].includes(order.status)) {
    return { label: "Ready", className: "border-green-200 bg-green-50 text-green-700" };
  }
  return { label: "Completed", className: "border-slate-200 bg-slate-100 text-slate-600" };
};

export const matchesTableFilter = (order: TakeawayOrder, filter: TableStatusFilter): boolean => {
  if (filter === "all") return true;
  if (filter === "cancelled") return isCancelledOrder(order);
  if (filter === "new") return order.status === "pending";
  if (filter === "preparing") {
    return ["confirmed", "accepted", "preparing"].includes(order.status);
  }
  if (filter === "ready") {
    return ["ready", "ready_for_pickup"].includes(order.status);
  }
  if (filter === "completed") {
    return !isCancelledOrder(order) && !["pending", "confirmed", "accepted", "preparing", "ready", "ready_for_pickup"].includes(order.status);
  }
  return true;
};

export const formatCurrency = (amount: string | number) =>
  `₹${parseFloat(String(amount)).toFixed(0)}`;

export const getTableBadgeLabel = (tableNumber?: string | null) => {
  if (!tableNumber) return null;
  return tableNumber.startsWith("T-") ? tableNumber : `T-${tableNumber}`;
};

export const getEstimatedReadyLabel = (order: TakeawayOrder) => {
  const readyAt = order.estimated_ready_at || order.estimated_ready_time;
  if (readyAt) return `Ready by ${format(new Date(readyAt), "h:mm a")}`;
  if (order.status === "pending") return "Set prep time when you accept";
  return null;
};

/** Pending/"New" orders older than this are flagged as needing attention. */
export const STALE_NEW_ORDER_HOURS = 2;

export function isStaleNewOrder(
  order: Pick<TakeawayOrder, "status" | "created_at">,
  now: Date = new Date(),
  thresholdHours: number = STALE_NEW_ORDER_HOURS,
): boolean {
  if (order.status !== "pending") return false;
  const created = new Date(order.created_at).getTime();
  if (!Number.isFinite(created)) return false;
  return now.getTime() - created >= thresholdHours * 60 * 60 * 1000;
}

export function serviceTypeStatusTone(
  serviceType?: string,
): "green" | "red" | "amber" | "blue" | "slate" {
  if (serviceType === "drive_through") return "slate";
  if (serviceType === "delivery") return "green";
  if (serviceType === "dine_in") return "blue";
  if (serviceType === "takeaway") return "blue";
  return "slate";
}

export function orderStatusTone(
  status: string,
): "green" | "red" | "amber" | "blue" | "slate" {
  if (status === "pending") return "amber";
  if (["confirmed", "accepted"].includes(status)) return "blue";
  if (status === "preparing") return "amber";
  if (["ready", "ready_for_pickup"].includes(status)) return "green";
  if (["cancelled", "rejected"].includes(status)) return "red";
  return "slate";
}
