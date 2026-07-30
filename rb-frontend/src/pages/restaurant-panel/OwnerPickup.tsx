import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CarFront,
  IndianRupee,
  Loader2,
  Package,
  Search,
  Settings2,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useBranchContext } from "@/hooks/useBranchContext";
import { getTakeawayQueueAction } from "@/lib/takeawayQueue";
import { invalidateLiveOrderCaches } from "@/lib/liveOrderCache";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { cn } from "@/lib/utils";
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawaySettings } from "@/types/order";

type StatusFilter = "all" | "pending" | "active" | "completed" | "cancelled";
type TabView = "orders" | "settings";

const ACTIVE_STATUSES = new Set(["pending", "accepted", "confirmed", "preparing", "ready", "ready_for_pickup"]);
const COMPLETED_STATUSES = new Set(["picked_up", "completed"]);
const CANCELLED_STATUSES = new Set(["cancelled", "rejected"]);

const itemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}× ${item.menu_item_name}`).join(", ");

const statusTone = (status: string): "green" | "red" | "amber" | "blue" | "slate" => {
  if (status === "pending") return "amber";
  if (["ready", "ready_for_pickup", "picked_up", "completed"].includes(status)) return "green";
  if (["cancelled", "rejected"].includes(status)) return "red";
  if (["preparing", "accepted", "confirmed"].includes(status)) return "blue";
  return "slate";
};

const SettingRow = ({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
    <div>
      <p className="text-sm font-semibold text-slate-800">{label}</p>
      {description ? <p className="text-xs text-slate-500">{description}</p> : null}
    </div>
    {children}
  </div>
);

const OwnerPickup = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabView>("orders");
  const [selectedDate, setSelectedDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [cancelTarget, setCancelTarget] = useState<TakeawayOrder | null>(null);

  useRegisterPanelPageSearch({
    placeholder: "Search order # or customer…",
    value: search,
    onChange: setSearch,
  });

  const [cancelReason, setCancelReason] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<Partial<TakeawaySettings>>({});
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [customPrepByOrder, setCustomPrepByOrder] = useState<Record<number, string>>({});
  const [showCustomPrepByOrder, setShowCustomPrepByOrder] = useState<Record<number, boolean>>({});
  const prepState = useMemo<OrderAcceptPrepState>(
    () => ({ prepByOrder, customPrepByOrder, showCustomPrepByOrder }),
    [prepByOrder, customPrepByOrder, showCustomPrepByOrder],
  );

  const settingsQuery = useQuery({
    queryKey: ["owner-takeaway-settings", restaurantId, branchId],
    queryFn: () => takeawayApi.getSettings(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
  });

  const ordersQuery = useQuery({
    queryKey: ["owner-takeaway-orders", restaurantId, branchId, selectedDate, search],
    queryFn: () =>
      takeawayApi.getOwnerOrders(restaurantId!, branchId!, {
        date: selectedDate || undefined,
        search: search || undefined,
        page_size: 100,
      }),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: OWNER_POLL.STANDARD_MS,
  });

  const saveSettingsMutation = useMutation({
    mutationFn: (data: Partial<TakeawaySettings>) =>
      takeawayApi.updateSettings(restaurantId!, branchId!, data),
    onSuccess: () => {
      toast.success("Takeaway settings saved");
      setSettingsDraft({});
      void queryClient.invalidateQueries({ queryKey: ["owner-takeaway-settings"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: number; reason: string }) =>
      takeawayApi.ownerCancelOrder(restaurantId!, branchId!, orderId, reason),
    onSuccess: () => {
      toast.success("Order cancelled");
      setCancelTarget(null);
      setCancelReason("");
      void queryClient.invalidateQueries({ queryKey: ["owner-takeaway-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleAdvance = async (order: TakeawayOrder) => {
    const action = getTakeawayQueueAction(order.status);
    if (!action || !restaurantId || !branchId) return;

    const isAccept = action.nextStatus === "accepted" || action.nextStatus === "confirmed";
    const prepMinutes = isAccept ? resolveAcceptPrepMinutes(order.id, prepState) : null;
    if (isAccept && !prepMinutes) {
      toast.error("Select a prep time before accepting");
      return;
    }

    setBusyOrderId(order.id);
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: action.nextStatus,
        version: order.version,
        ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
      });
      toast.success(action.actionLabel);
      void queryClient.invalidateQueries({ queryKey: ["owner-takeaway-orders"] });
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setBusyOrderId(null);
    }
  };

  const settings = settingsQuery.data;
  const draft = { ...settings, ...settingsDraft } as TakeawaySettings;
  const meta = ordersQuery.data?.meta;

  const filteredOrders = useMemo(() => {
    const rows = ordersQuery.data?.results ?? [];
    return rows.filter((order) => {
      if (statusFilter === "pending") return order.status === "pending";
      if (statusFilter === "active") return ACTIVE_STATUSES.has(order.status) && order.status !== "pending";
      if (statusFilter === "completed") return COMPLETED_STATUSES.has(order.status);
      if (statusFilter === "cancelled") return CANCELLED_STATUSES.has(order.status);
      return true;
    });
  }, [ordersQuery.data?.results, statusFilter]);

  const filterCounts = useMemo(() => {
    const rows = ordersQuery.data?.results ?? [];
    return {
      all: rows.length,
      pending: rows.filter((o) => o.status === "pending").length,
      active: rows.filter((o) => ACTIVE_STATUSES.has(o.status) && o.status !== "pending").length,
      completed: rows.filter((o) => COMPLETED_STATUSES.has(o.status)).length,
      cancelled: rows.filter((o) => CANCELLED_STATUSES.has(o.status)).length,
    };
  }, [ordersQuery.data?.results]);

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a branch to manage takeaway settings and orders.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col gap-3">
        {/* Compact top bar: title, tabs, quick links */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">Takeaway &amp; Pickup</h1>
              <p className="hidden text-xs text-slate-500 sm:block">Orders and pickup settings</p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5">
              {(
                [
                  { id: "orders" as const, label: "Orders", icon: ShoppingBag },
                  { id: "settings" as const, label: "Settings", icon: Settings2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all sm:px-3 sm:text-sm",
                    tab === id
                      ? "bg-white text-orange-600 shadow-sm"
                      : "text-slate-600 hover:text-orange-700",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Link to="/restaurant-panel/drive-through/queue" title="Drive-through queue">
              <Button variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-xs sm:px-3">
                <CarFront className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Queue</span>
              </Button>
            </Link>
            <Link to="/restaurant-panel/drive-through/settings" title="Drive-through settings">
              <Button variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-xs sm:px-3">
                <Settings2 className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Drive settings</span>
              </Button>
            </Link>
          </div>
        </div>

        {tab === "settings" ? (
          <section className="grid gap-4 xl:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm xl:col-span-2">
              <h2 className="text-sm font-bold text-slate-900">Takeaway settings</h2>
            {settingsQuery.isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : (
              <>
                <SettingRow label="Enable takeaway" description="Accept pickup orders from the app">
                  <Switch
                    checked={draft.is_enabled ?? true}
                    onCheckedChange={(checked) =>
                      setSettingsDraft((prev) => ({ ...prev, is_enabled: checked }))
                    }
                  />
                </SettingRow>
                <SettingRow label="Auto-accept orders" description="Skip manual accept step">
                  <Switch
                    checked={draft.auto_accept ?? false}
                    onCheckedChange={(checked) =>
                      setSettingsDraft((prev) => ({ ...prev, auto_accept: checked }))
                    }
                  />
                </SettingRow>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Avg prep time (min)
                    </Label>
                    <Input
                      type="number"
                      min={5}
                      className="h-9 rounded-lg"
                      value={draft.avg_prep_time_minutes ?? 20}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          avg_prep_time_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Min pickup gap (min)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      className="h-9 rounded-lg"
                      value={draft.min_pickup_gap_minutes ?? 15}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          min_pickup_gap_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Advance order (hours)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      className="h-9 rounded-lg"
                      value={draft.advance_order_hours ?? 24}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          advance_order_hours: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Max active orders
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      className="h-9 rounded-lg"
                      value={draft.max_active_orders ?? ""}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          max_active_orders: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pickup instructions
                  </Label>
                  <Textarea
                    className="min-h-[72px] resize-none rounded-lg"
                    value={draft.pickup_instructions ?? ""}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, pickup_instructions: e.target.value }))
                    }
                    placeholder="e.g. Collect from counter 2, show order number on screen"
                  />
                </div>

                <Button
                  className="rounded-lg bg-orange-500 hover:bg-orange-600"
                  disabled={saveSettingsMutation.isPending || Object.keys(settingsDraft).length === 0}
                  onClick={() => void saveSettingsMutation.mutateAsync(settingsDraft)}
                >
                  {saveSettingsMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Save settings
                </Button>
              </>
            )}
            </div>
          </section>
        ) : (
          <>
            {/* Compact toolbar: stats + search + filters in one strip */}
            <div className="shrink-0 space-y-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm sm:p-3">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="Search order # or customer"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-9 rounded-lg border-slate-200 pl-8 text-sm"
                    />
                  </div>
                  <div className="relative w-full sm:w-40">
                    <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="h-9 rounded-lg border-slate-200 pl-8 text-sm"
                    />
                  </div>
                </div>
                {meta ? (
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-700">
                      <Package className="h-3 w-3" />
                      {meta.total_orders} orders
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                      <IndianRupee className="h-3 w-3" />
                      ₹{parseFloat(meta.total_revenue).toFixed(0)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700">
                      <TrendingUp className="h-3 w-3" />
                      ₹{parseFloat(meta.avg_order_value).toFixed(0)} avg
                    </span>
                    {(meta.older_open_count ?? 0) > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelectedDate("")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        title="Clear date filter to see all orders including older open tickets"
                      >
                        {meta.older_open_count} older still open — show all
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(["all", "pending", "active", "completed", "cancelled"] as StatusFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStatusFilter(f)}
                    className={cn(
                      "shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                      statusFilter === f
                        ? "bg-orange-500 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-700",
                    )}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                    <span className="ml-1 opacity-75">({filterCounts[f]})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Orders list — fills remaining viewport */}
            <div className="min-h-0 flex-1 overflow-y-auto">
            {ordersQuery.isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white py-10 text-center">
                <Package className="mb-2 h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No orders found</p>
                <p className="mt-0.5 text-xs text-slate-500">Try a different date or filter</p>
              </div>
            ) : (
              <div className="grid gap-2 pb-2 lg:grid-cols-2 xl:grid-cols-3">
                {filteredOrders.map((order) => {
                  const action = getTakeawayQueueAction(order.status);
                  const isTerminal =
                    COMPLETED_STATUSES.has(order.status) || CANCELLED_STATUSES.has(order.status);

                  return (
                    <article
                      key={order.id}
                      className={cn(
                        "overflow-hidden rounded-xl border bg-white shadow-sm transition-shadow hover:shadow-md",
                        order.status === "pending" ? "border-l-[3px] border-l-amber-400" : "border-l-[3px] border-l-transparent",
                        ["ready", "ready_for_pickup"].includes(order.status)
                          ? "border-l-emerald-500"
                          : null,
                      )}
                    >
                      <div className="flex flex-col gap-2 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-mono text-xs font-bold text-slate-900 sm:text-sm">{order.order_number}</p>
                              <StatusPill
                                label={order.status.replace(/_/g, " ")}
                                tone={statusTone(order.status)}
                              />
                              {order.service_type === "drive_through" ? (
                                <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                  Drive
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-sm font-medium text-slate-700">{order.customer_name}</p>
                            <p className="line-clamp-1 text-xs text-slate-500">{itemsSummary(order)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-base font-bold text-slate-900">
                              ₹{parseFloat(order.total_amount).toFixed(0)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {order.scheduled_pickup_time
                                ? format(new Date(order.scheduled_pickup_time), "h:mm a")
                                : "ASAP"}
                            </p>
                          </div>
                        </div>

                        {!isTerminal ? (
                          <div className="space-y-2 border-t border-slate-100 pt-2">
                            {order.status === "pending" ? (
                              <OrderAcceptPrepSelector
                                orderId={order.id}
                                state={prepState}
                                compact
                                onSelectPreset={(orderId, minutes) => {
                                  setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }));
                                  setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: false }));
                                }}
                                onSelectCustom={(orderId) => {
                                  setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: true }));
                                }}
                                onCustomChange={(orderId, value) => {
                                  setCustomPrepByOrder((prev) => ({ ...prev, [orderId]: value }));
                                }}
                              />
                            ) : null}
                            <div className="flex flex-wrap gap-1.5">
                              {action ? (
                                <Button
                                  size="sm"
                                  className="h-7 rounded-lg bg-orange-500 px-2.5 text-xs hover:bg-orange-600"
                                  disabled={
                                    busyOrderId === order.id ||
                                    (order.status === "pending" &&
                                      !resolveAcceptPrepMinutes(order.id, prepState))
                                  }
                                  onClick={() => void handleAdvance(order)}
                                >
                                  {busyOrderId === order.id ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                  ) : null}
                                  {action.actionLabel}
                                </Button>
                              ) : null}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 rounded-lg border-red-200 px-2.5 text-xs text-red-600 hover:bg-red-50"
                                disabled={busyOrderId === order.id}
                                onClick={() => setCancelTarget(order)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            </div>
          </>
        )}
      </div>

      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {cancelTarget?.order_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              This cancels the order immediately. Staff will be notified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Cancellation reason (required)"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="rounded-xl"
          />
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Back</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-red-600 hover:bg-red-700"
              disabled={!cancelReason.trim() || cancelMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (cancelTarget) {
                  void cancelMutation.mutateAsync({ orderId: cancelTarget.id, reason: cancelReason.trim() });
                }
              }}
            >
              Confirm cancel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </OwnerPanelLayout>
  );
};

export default OwnerPickup;
