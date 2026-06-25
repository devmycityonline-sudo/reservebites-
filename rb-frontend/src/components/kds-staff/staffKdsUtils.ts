import type { LucideIcon } from "lucide-react";
import { ChefHat, Clock, Package, Timer } from "lucide-react";

import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

export type StaffKdsColumnKey = "pending" | "accepted" | "preparing" | "ready";
export type StaffKdsViewMode = "kanban" | "table";
export type StaffKdsTableFilter = "all" | StaffKdsColumnKey;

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
    headerBg: "bg-slate-100/80",
    headerText: "text-slate-700",
    badge: "bg-slate-200 text-slate-700",
    nextStatus: "accepted",
    actionLabel: "Accept Order",
    actionClass: "bg-blue-600 hover:bg-blue-700 text-white",
    actionVariant: "filled",
  },
  {
    key: "accepted",
    title: "Accepted",
    hint: "Ready to start prep",
    icon: Package,
    border: "border-l-blue-500",
    headerBg: "bg-blue-50",
    headerText: "text-blue-700",
    badge: "bg-blue-100 text-blue-700",
    nextStatus: "preparing",
    actionLabel: "Start Preparing",
    actionClass: "bg-amber-500 hover:bg-amber-600 text-white",
    actionVariant: "filled",
  },
  {
    key: "preparing",
    title: "Preparing",
    hint: "Kitchen is working on it",
    icon: ChefHat,
    border: "border-l-amber-500",
    headerBg: "bg-amber-50",
    headerText: "text-amber-700",
    badge: "bg-amber-100 text-amber-700",
    nextStatus: "ready",
    actionLabel: "Mark Ready",
    actionClass: "bg-green-600 hover:bg-green-700 text-white",
    actionVariant: "filled",
  },
  {
    key: "ready",
    title: "Ready",
    hint: "Serve to table",
    icon: Clock,
    border: "border-l-green-500",
    headerBg: "bg-green-50",
    headerText: "text-green-700",
    badge: "bg-green-100 text-green-700",
    nextStatus: "completed",
    actionLabel: "Served",
    actionClass: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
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

export const readStaffKdsViewMode = (): StaffKdsViewMode => {
  try {
    return localStorage.getItem(STAFF_KDS_VIEW_STORAGE_KEY) === "table" ? "table" : "kanban";
  } catch {
    return "kanban";
  }
};

export const getTokenOrOrderLabel = (order: TakeawayOrder) => {
  if (order.token_number != null) return `Token #${order.token_number}`;
  return `#${order.order_number}`;
};

export const getOrderTypeTag = (order: TakeawayOrder) => {
  if (order.order_source === "app" && order.service_type === "dine_in") return "QR Order";
  if (order.kiosk_name || order.order_source === "kiosk") return "Kiosk";
  return "Dine-in";
};

export const getOrderTypeTagClass = (order: TakeawayOrder) => {
  if (order.order_source === "app" && order.service_type === "dine_in") {
    return "border-teal-200 bg-teal-50 text-teal-700";
  }
  if (order.kiosk_name || order.order_source === "kiosk") {
    return "border-violet-200 bg-violet-50 text-violet-700";
  }
  return "border-blue-200 bg-blue-50 text-blue-700";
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
  const key = columnKeyForStatus(order.status);
  const column = staffKdsColumns.find((c) => c.key === key);
  if (!column?.nextStatus) return "—";
  return column.actionLabel ?? "—";
};
