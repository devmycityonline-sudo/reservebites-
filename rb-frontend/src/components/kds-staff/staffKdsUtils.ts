import type { LucideIcon } from "lucide-react";
import { ChefHat, Clock, Package, Timer } from "lucide-react";

import {
  isDeliveryWaitingForAgent,
  WAITING_FOR_DELIVERY_AGENT_LABEL,
} from "@/components/live-orders/liveOrderKdsUtils";
import type { KitchenItemStatus, KdsAgeingTier, KdsQueueOrder, TakeawayOrder, TakeawayOrderItem, TakeawayOrderStatus } from "@/types/order";

export { WAITING_FOR_DELIVERY_AGENT_LABEL, isDeliveryWaitingForAgent };

export type StaffKdsColumnKey = "pending" | "accepted" | "preparing" | "ready";
export type StaffKdsBoardColumnKey = "waiting" | "cooking" | "ready" | "serve";
export type StaffKdsViewMode = "rail" | "table";
export type StaffKdsTableFilter = "all" | StaffKdsColumnKey;
export type KdsChannelFilter = "all" | "dine_in" | "delivery" | "takeaway" | "drive_through";

export const KDS_CHANNEL_FILTERS: { key: KdsChannelFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "dine_in", label: "Dine-in" },
  { key: "delivery", label: "Delivery" },
  { key: "takeaway", label: "Takeaway" },
  { key: "drive_through", label: "Drive-through" },
];

export const STAFF_KDS_VIEW_STORAGE_KEY = "kds-staff-view";

export type StaffKdsColumn = {
  key: StaffKdsColumnKey;
  title: string;
  hint: string;
  icon: LucideIcon;
  border: string;
  headerBg: string;
  headerText: string;
  badge: string;
  nextStatus?: TakeawayOrderStatus;
  actionLabel?: string;
  actionClass: string;
  actionVariant: "filled" | "ghost";
};

export const staffKdsColumns: StaffKdsColumn[] = [
  {
    key: "pending",
    title: "Pending",
    hint: "Awaiting acceptance",
    icon: Timer,
    border: "border-l-slate-400",
    headerBg: "bg-white",
    headerText: "text-slate-800",
    badge: "bg-slate-100 text-slate-700",
    nextStatus: "accepted",
    actionLabel: "Accept Order",
    actionClass: "bg-slate-900 hover:bg-slate-800 text-white",
    actionVariant: "filled",
  },
  {
    key: "accepted",
    title: "Accepted",
    hint: "Ready to start prep",
    icon: Package,
    border: "border-l-sky-500",
    headerBg: "bg-white",
    headerText: "text-slate-800",
    badge: "bg-sky-50 text-sky-700",
    nextStatus: "preparing",
    actionLabel: "Start Preparing",
    actionClass: "bg-sky-600 hover:bg-sky-700 text-white",
    actionVariant: "filled",
  },
  {
    key: "preparing",
    title: "Preparing",
    hint: "Kitchen is working on it",
    icon: ChefHat,
    border: "border-l-orange-500",
    headerBg: "bg-white",
    headerText: "text-slate-800",
    badge: "bg-orange-50 text-orange-700",
    nextStatus: "ready",
    actionLabel: "Mark Ready",
    actionClass: "bg-orange-600 hover:bg-orange-700 text-white",
    actionVariant: "filled",
  },
  {
    key: "ready",
    title: "Ready",
    hint: "Serve to table",
    icon: Clock,
    border: "border-l-emerald-500",
    headerBg: "bg-white",
    headerText: "text-slate-800",
    badge: "bg-emerald-50 text-emerald-700",
    nextStatus: "completed",
    actionLabel: "Served",
    actionClass: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
    actionVariant: "ghost",
  },
];

export const columnKeyForStatus = (status: TakeawayOrderStatus): StaffKdsColumnKey | null => {
  if (status === "pending") return "pending";
  if (status === "accepted" || status === "confirmed") return "accepted";
  if (status === "preparing") return "preparing";
  if (status === "ready" || status === "ready_for_pickup") return "ready";
  return null;
};

export const staffKdsBoardColumns: {
  key: StaffKdsBoardColumnKey;
  title: string;
  hint: string;
  headerClass: string;
  badgeClass: string;
  cardAccent: string;
}[] = [
  {
    key: "waiting",
    title: "Waiting",
    hint: "New — accept & set prep",
    headerClass: "bg-white text-slate-800 border-b border-slate-200",
    badgeClass: "bg-slate-100 text-slate-700",
    cardAccent: "border-l-slate-400",
  },
  {
    key: "cooking",
    title: "Cooking",
    hint: "Accepted — start prep",
    headerClass: "bg-white text-slate-800 border-b border-slate-200",
    badgeClass: "bg-sky-50 text-sky-700",
    cardAccent: "border-l-sky-500",
  },
  {
    key: "ready",
    title: "Ready",
    hint: "On pass — mark cooked",
    headerClass: "bg-white text-slate-800 border-b border-slate-200",
    badgeClass: "bg-orange-50 text-orange-700",
    cardAccent: "border-l-orange-500",
  },
  {
    key: "serve",
    title: "Serve",
    hint: "Pickup / serve to guest",
    headerClass: "bg-white text-slate-800 border-b border-slate-200",
    badgeClass: "bg-emerald-50 text-emerald-700",
    cardAccent: "border-l-emerald-500",
  },
];

export const boardColumnForOrder = (status: TakeawayOrderStatus): StaffKdsBoardColumnKey | null => {
  const column = columnKeyForStatus(status);
  if (column === "pending") return "waiting";
  if (column === "accepted") return "cooking";
  if (column === "preparing") return "ready";
  if (column === "ready") return "serve";
  return null;
};

export type KdsBoardCardAction = "accept" | "start_prep" | "mark_ready" | "serve" | "none";

export const boardCardActionForOrder = (
  order: TakeawayOrder,
  boardColumn: StaffKdsBoardColumnKey,
): KdsBoardCardAction => {
  const statusColumn = columnKeyForStatus(order.status);
  if (boardColumn === "waiting" && order.status === "pending") return "accept";
  if (boardColumn === "cooking" && (statusColumn === "accepted" || order.status === "confirmed")) {
    return "start_prep";
  }
  if (boardColumn === "ready" && statusColumn === "preparing") return "mark_ready";
  // Delivery Ready+ is claimed by agent/auto-dispatch — no kitchen "serve/hand off" CTA.
  if (boardColumn === "serve" && statusColumn === "ready") {
    if (isDeliveryWaitingForAgent(order)) return "none";
    return "serve";
  }
  return "none";
};

export const boardCardActionLabel = (action: KdsBoardCardAction, order: TakeawayOrder): string => {
  if (action === "accept") return "Accept order";
  if (action === "start_prep") return "Start cooking";
  if (action === "mark_ready") return "Mark ready";
  if (action === "serve") {
    if (order.service_type === "takeaway" || order.service_type === "drive_through") {
      return "Picked up";
    }
    return "Mark Served";
  }
  return "—";
};

export const readStaffKdsViewMode = (): StaffKdsViewMode => {
  try {
    const stored = localStorage.getItem(STAFF_KDS_VIEW_STORAGE_KEY);
    if (stored === "table") return "table";
    return "rail";
  } catch {
    return "rail";
  }
};

export const kdsTicketMonitorBadge = (
  order: Pick<KdsQueueOrder, "status" | "ageing_tier">,
): { label: string; className: string } => {
  const tier = order.ageing_tier ?? "new";
  if (tier === "critical") {
    return { label: "Overdue", className: "bg-red-100 text-red-700" };
  }
  if (tier === "warning") {
    return { label: "Overdue", className: "bg-amber-100 text-amber-800" };
  }
  if (order.status === "pending") {
    return { label: "New", className: "bg-slate-200 text-slate-700" };
  }
  const columnKey = columnKeyForStatus(order.status);
  if (columnKey === "accepted" || columnKey === "preparing") {
    return { label: "Preparing", className: "bg-amber-100 text-amber-800" };
  }
  if (columnKey === "ready") {
    return { label: "Ready", className: "bg-green-100 text-green-700" };
  }
  return { label: "In progress", className: "bg-slate-100 text-slate-600" };
};

export const kdsCanBump = (order: TakeawayOrder): boolean => {
  const key = columnKeyForStatus(order.status);
  return key === "accepted" || key === "preparing";
};

/** True when an otherwise-ready ticket still has unstarted kitchen lines (e.g. after POS amend). */
export const orderHasPendingKitchenItems = (order: Pick<TakeawayOrder, "items">): boolean =>
  order.items.some(
    (item) =>
      item.item_status !== "cancelled" && (item.kitchen_status ?? "pending") === "pending",
  );

export const orderShowsPendingAmendBadge = (order: TakeawayOrder): boolean => {
  const columnKey = columnKeyForStatus(order.status);
  return (columnKey === "ready" || columnKey === "preparing") && orderHasPendingKitchenItems(order);
};

export const formatKdsElapsed = (totalSeconds: number): string => {
  if (totalSeconds < 0) return "0:00";
  if (totalSeconds < 3600) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }
  if (totalSeconds < 86400) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
};

export const formatKdsKitchenTimer = (elapsedSeconds: number, prepMinutes?: number | null): string => {
  if (elapsedSeconds > 86400) return prepMinutes ? `24h+ / ${prepMinutes}m` : "24h+";
  const time = formatKdsElapsed(elapsedSeconds);
  return prepMinutes ? `${time} / ${prepMinutes}m` : time;
};

export const formatKdsWaitLabel = (createdAt: string): string => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 1000));
  if (seconds < 3600) {
    const minutes = Math.max(1, Math.floor(seconds / 60));
    return `${minutes}m waiting`;
  }
  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours}h waiting`;
  }
  const days = Math.floor(seconds / 86400);
  return `${days}d waiting`;
};

export const kdsAgeingTicketClass = (tier: KdsAgeingTier | undefined): string => {
  switch (tier) {
    case "warning":
      return "border-amber-400 shadow-amber-100/80";
    case "critical":
      return "border-red-500 shadow-red-100/80";
    case "on_track":
      return "border-slate-200";
    default:
      return "border-slate-200";
  }
};

export const kdsAgeingHeaderClass = (tier: KdsAgeingTier | undefined): string => {
  switch (tier) {
    case "warning":
      return "bg-amber-50 text-amber-900";
    case "critical":
      return "bg-red-50 text-red-900";
    case "on_track":
      return "bg-slate-50 text-slate-900";
    default:
      return "bg-white text-slate-900";
  }
};

export const getKdsTicketTitle = (order: TakeawayOrder): string => {
  if (order.service_type === "dine_in" && order.table_number) {
    const table = getTableBadgeLabel(order.table_number);
    return table ?? getTokenOrOrderLabel(order);
  }
  return getTokenOrOrderLabel(order);
};

export const formatKdsTicketItem = (item: TakeawayOrderItem): string => {
  const base = item.variant_name
    ? `${item.menu_item_name} · ${item.variant_name}`
    : item.menu_item_name;
  const addons = item.selected_addons?.length
    ? ` (+ ${item.selected_addons.map((addon) => addon.name).join(", ")})`
    : "";
  return `${item.quantity}× ${base}${addons}`;
};

export const getTokenOrOrderLabel = (order: TakeawayOrder) => {
  if (order.token_number != null) return `Token #${order.token_number}`;
  return `#${order.order_number}`;
};

export const getOrderTypeTag = (order: TakeawayOrder) => {
  if (order.service_type === "delivery") return "Delivery";
  if (order.service_type === "takeaway") return "Takeaway";
  if (order.service_type === "drive_through") return "Drive-through";
  if (order.order_source === "app" && order.service_type === "dine_in") return "QR Order";
  if (order.kiosk_name || order.order_source === "kiosk") return "Kiosk";
  return "Dine-in";
};

export const getOrderTypeTagClass = (order: TakeawayOrder) => {
  if (order.service_type === "delivery") {
    return "border-orange-200 bg-orange-50 text-orange-700";
  }
  if (order.service_type === "takeaway") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  if (order.service_type === "drive_through") {
    return "border-violet-200 bg-violet-50 text-violet-700";
  }
  if (order.order_source === "app" && order.service_type === "dine_in") {
    return "border-teal-200 bg-teal-50 text-teal-700";
  }
  if (order.kiosk_name || order.order_source === "kiosk") {
    return "border-violet-200 bg-violet-50 text-violet-700";
  }
  return "border-blue-200 bg-blue-50 text-blue-700";
};

/** Primary channel badge for card header (table number when dine-in). */
export const getOrderChannelBadge = (order: TakeawayOrder): string => {
  if (order.service_type === "dine_in") {
    const table = getTableBadgeLabel(order.table_number);
    return table ? `Dine-in — ${table}` : "Dine-in";
  }
  if (order.service_type === "delivery") return "Delivery";
  if (order.service_type === "takeaway") return "Takeaway";
  if (order.service_type === "drive_through") return "Drive-through";
  return getOrderTypeTag(order);
};

export const matchesKdsChannelFilter = (
  order: TakeawayOrder,
  filter: KdsChannelFilter,
): boolean => {
  if (filter === "all") return true;
  return order.service_type === filter;
};

export const kdsNextStatusForOrder = (order: TakeawayOrder): TakeawayOrderStatus | null => {
  const columnKey = columnKeyForStatus(order.status);
  if (!columnKey) return null;

  if (order.service_type === "delivery") {
    if (columnKey === "pending") return "confirmed";
    if (columnKey === "accepted") return "preparing";
    if (columnKey === "preparing") return "ready";
    return null;
  }

  const column = staffKdsColumns.find((c) => c.key === columnKey);
  return column?.nextStatus ?? null;
};

export const kdsActionLabelForOrder = (order: TakeawayOrder): string => {
  const next = kdsNextStatusForOrder(order);
  if (!next) {
    if (isDeliveryWaitingForAgent(order)) return WAITING_FOR_DELIVERY_AGENT_LABEL;
    return "—";
  }

  if (order.service_type === "delivery") {
    if (next === "confirmed") return "Accept Order";
    if (next === "preparing") return "Start Preparing";
    if (next === "ready") return "Mark Ready";
  }

  const columnKey = columnKeyForStatus(order.status);
  const column = staffKdsColumns.find((c) => c.key === columnKey);
  return column?.actionLabel ?? "—";
};

export const kdsRequiresPrepMinutes = (order: TakeawayOrder): boolean => {
  const next = kdsNextStatusForOrder(order);
  return next === "accepted" || next === "confirmed";
};

export const formatStaffCurrency = (amount: string | number) =>
  `₹${parseFloat(String(amount)).toFixed(0)}`;

export const getTableBadgeLabel = (tableNumber?: string | null) => {
  if (!tableNumber) return null;
  return tableNumber.startsWith("T-") ? tableNumber : `T-${tableNumber}`;
};

export const formatItemsSummary = (order: TakeawayOrder) => {
  if (!order.items.length) return "—";
  const first = order.items[0];
  const firstLabel = `${first.menu_item_name} × ${first.quantity}`;
  if (order.items.length === 1) return firstLabel;
  return `${firstLabel}, +${order.items.length - 1} more`;
};

export const getStatusBadge = (columnKey: StaffKdsColumnKey | null) => {
  const column = staffKdsColumns.find((c) => c.key === columnKey);
  if (!column) return { label: "Unknown", className: "bg-slate-100 text-slate-600" };
  return { label: column.title, className: column.badge };
};

export const matchesStaffTableFilter = (
  order: TakeawayOrder,
  filter: StaffKdsTableFilter,
): boolean => {
  if (filter === "all") return true;
  return columnKeyForStatus(order.status) === filter;
};

export const getStaffActionLabel = (order: TakeawayOrder): string => {
  if (isDeliveryWaitingForAgent(order)) return WAITING_FOR_DELIVERY_AGENT_LABEL;
  const key = columnKeyForStatus(order.status);
  const column = staffKdsColumns.find((c) => c.key === key);
  if (!column?.nextStatus) return "—";
  return column.actionLabel ?? "—";
};

export const KITCHEN_STATUS_ORDER: KitchenItemStatus[] = ["pending", "preparing", "ready", "served"];

export const KITCHEN_STATUS_LABEL: Record<KitchenItemStatus, string> = {
  pending: "Pending",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
};

export const KITCHEN_STATUS_BADGE: Record<KitchenItemStatus, string> = {
  // Explicit hover keeps Badge's default `hover:bg-primary` from flashing brand red.
  pending: "bg-slate-200 text-slate-700 hover:bg-slate-200",
  preparing: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  ready: "bg-green-100 text-green-700 hover:bg-green-100",
  served: "bg-slate-100 text-slate-500 hover:bg-slate-100",
};

export const worstKitchenStatus = (statuses: KitchenItemStatus[]): KitchenItemStatus => {
  for (const status of KITCHEN_STATUS_ORDER) {
    if (statuses.includes(status)) return status;
  }
  return "served";
};

export const nextKitchenStatus = (current: KitchenItemStatus): KitchenItemStatus | null => {
  const index = KITCHEN_STATUS_ORDER.indexOf(current);
  if (index < 0 || index >= KITCHEN_STATUS_ORDER.length - 1) return null;
  return KITCHEN_STATUS_ORDER[index + 1];
};

export const kitchenActionLabel = (status: KitchenItemStatus): string => {
  const next = nextKitchenStatus(status);
  if (!next) return "—";
  if (next === "preparing") return "Start Prep";
  if (next === "ready") return "Mark Ready";
  if (next === "served") return "Mark Served";
  return "Update";
};

export type ClubbedKdsDish = {
  key: string;
  menuItemId: number;
  variantId: number | null;
  name: string;
  quantity: number;
  kitchenStatus: KitchenItemStatus;
  specialInstructions: string[];
  representativeItemId: number;
};

export type KitchenTableDishAction =
  | { kind: "advance"; label: string }
  | { kind: "waiting_agent" }
  | null;

/**
 * Dish-level Staff Table action. Delivery Ready has no "Mark Served" —
 * same agent handoff as Board / Owner Live Orders.
 */
export const kitchenTableDishAction = (
  dish: ClubbedKdsDish,
  orders: TakeawayOrder[],
): KitchenTableDishAction => {
  const next = nextKitchenStatus(dish.kitchenStatus);
  if (!next) return null;

  const primary = orders[0];
  if (next === "served" && primary?.service_type === "delivery") {
    return { kind: "waiting_agent" };
  }

  return { kind: "advance", label: kitchenActionLabel(dish.kitchenStatus) };
};

export const clubItemKey = (menuItemId: number, variantId: number | null) =>
  `${menuItemId}:${variantId ?? "none"}`;

export const clubOrderItems = (items: TakeawayOrderItem[]): ClubbedKdsDish[] => {
  const map = new Map<string, ClubbedKdsDish>();

  items.forEach((item) => {
    const menuItemId = item.menu_item ?? 0;
    const variantId = item.variant;
    const key = clubItemKey(menuItemId, variantId);
    const kitchenStatus = item.kitchen_status ?? "pending";
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        key,
        menuItemId,
        variantId,
        name: item.variant_name ? `${item.menu_item_name} (${item.variant_name})` : item.menu_item_name,
        quantity: item.quantity,
        kitchenStatus,
        specialInstructions: item.special_instructions?.trim()
          ? [item.special_instructions.trim()]
          : [],
        representativeItemId: item.id,
      });
      return;
    }

    existing.quantity += item.quantity;
    existing.kitchenStatus = worstKitchenStatus([existing.kitchenStatus, kitchenStatus]);
    if (item.special_instructions?.trim()) {
      const note = item.special_instructions.trim();
      if (!existing.specialInstructions.includes(note)) {
        existing.specialInstructions.push(note);
      }
    }
    if (kitchenStatus === "pending" || existing.representativeItemId > item.id) {
      existing.representativeItemId = item.id;
    }
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
};

export type KdsTableGroup = {
  tableNumber: string;
  displayLabel: string;
  orders: TakeawayOrder[];
  dishes: ClubbedKdsDish[];
};

export const buildKdsTableGroups = (orders: TakeawayOrder[]): KdsTableGroup[] => {
  const byTable = new Map<string, TakeawayOrder[]>();

  orders.forEach((order) => {
    let bucket: string;
    if (order.service_type === "dine_in") {
      const tableNumber = order.table_number?.trim() || "";
      bucket = tableNumber || "__no_table__";
    } else {
      bucket = `__${order.service_type}__${order.id}`;
    }
    const list = byTable.get(bucket) ?? [];
    list.push(order);
    byTable.set(bucket, list);
  });

  return Array.from(byTable.entries())
    .map(([bucket, tableOrders]) => {
      const first = tableOrders[0];
      const tableNumber =
        first.service_type === "dine_in" && bucket !== "__no_table__" ? bucket : "";
      const allItems = tableOrders.flatMap((order) => order.items);
      let displayLabel = "No table";
      if (tableNumber) {
        displayLabel = getTableBadgeLabel(tableNumber) ?? tableNumber;
      } else if (first.service_type === "delivery") {
        displayLabel = `Delivery — #${first.order_number}`;
      } else if (first.service_type === "takeaway") {
        displayLabel = first.token_number != null
          ? `Takeaway — Token #${first.token_number}`
          : `Takeaway — #${first.order_number}`;
      }
      return {
        tableNumber,
        displayLabel,
        orders: tableOrders,
        dishes: clubOrderItems(allItems),
      };
    })
    .sort((a, b) => {
      if (!a.tableNumber) return 1;
      if (!b.tableNumber) return -1;
      return a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true });
    });
};

export type FlatKdsRow = {
  key: string;
  tableNumber: string;
  displayLabel: string;
  serviceType: TakeawayOrder["service_type"];
  orders: TakeawayOrder[];
  dish: ClubbedKdsDish;
};

export const buildFlatKdsRows = (
  orders: TakeawayOrder[],
  statusFilter: StaffKdsTableFilter,
): FlatKdsRow[] => {
  const rows: FlatKdsRow[] = [];
  for (const group of buildKdsTableGroups(orders)) {
    for (const dish of group.dishes) {
      if (!dishMatchesTableFilter(dish, group.orders, statusFilter)) continue;
      rows.push({
        key: `${group.tableNumber || group.displayLabel}:${dish.key}`,
        tableNumber: group.tableNumber,
        displayLabel: group.displayLabel,
        serviceType: group.orders[0]?.service_type ?? "dine_in",
        orders: group.orders,
        dish,
      });
    }
  }
  return rows;
};

export const dishMatchesTableFilter = (
  dish: ClubbedKdsDish,
  orders: TakeawayOrder[],
  filter: StaffKdsTableFilter,
): boolean => {
  if (filter === "all") return true;
  if (filter === "pending") return dish.kitchenStatus === "pending";
  if (filter === "preparing") return dish.kitchenStatus === "preparing";
  if (filter === "ready") return dish.kitchenStatus === "ready";
  if (filter === "accepted") {
    return orders.some(
      (order) => order.status === "accepted" || order.status === "confirmed",
    );
  }
  return false;
};

export const filterActiveKdsOrders = (orders: TakeawayOrder[]): TakeawayOrder[] =>
  orders.filter((order) => columnKeyForStatus(order.status) !== null);

export const mergeKdsQueueOrders = (
  previous: TakeawayOrder[],
  delta: TakeawayOrder[],
): TakeawayOrder[] => {
  const map = new Map(previous.map((order) => [order.id, order]));
  delta.forEach((order) => map.set(order.id, order));
  return filterActiveKdsOrders(Array.from(map.values())).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
};

export const kdsQueueSnapshotKey = (orders: TakeawayOrder[]): string =>
  orders
    .map((order) => {
      const items = order.items
        .map((item) => `${item.id}:${item.kitchen_status ?? "pending"}:${item.quantity}`)
        .join(",");
      return `${order.id}:${order.version}:${order.status}:${items}`;
    })
    .join("|");

export const stabilizeKdsQueue = (
  previous: TakeawayOrder[] | undefined,
  next: TakeawayOrder[],
): TakeawayOrder[] => {
  if (previous && kdsQueueSnapshotKey(previous) === kdsQueueSnapshotKey(next)) {
    return previous;
  }
  return next;
};
