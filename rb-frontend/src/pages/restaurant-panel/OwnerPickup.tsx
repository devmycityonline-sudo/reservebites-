import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useBranchContext } from "@/hooks/useBranchContext";
<<<<<<< HEAD
import { getTakeawayQueueAction } from "@/lib/takeawayQueue";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
=======
import { cn } from "@/lib/utils";
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawaySettings } from "@/types/order";

type StatusFilter = "all" | "pending" | "active" | "completed" | "cancelled";

const ACTIVE_STATUSES = new Set(["pending", "accepted", "confirmed", "preparing", "ready", "ready_for_pickup"]);
const COMPLETED_STATUSES = new Set(["picked_up", "completed"]);
const CANCELLED_STATUSES = new Set(["cancelled", "rejected"]);

const todayIso = () => format(new Date(), "yyyy-MM-dd");

const pickupTypeLabel = (serviceType?: string) => {
  if (serviceType === "drive_through") return "Drive-through";
  return "Takeaway";
};

const pickupTypeBadgeClass = (serviceType?: string) => {
  if (serviceType === "drive_through") return "border-violet-200 bg-violet-50 text-violet-700";
  return "border-sky-200 bg-sky-50 text-sky-700";
};

const itemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ");

const OwnerPickup = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [cancelTarget, setCancelTarget] = useState<TakeawayOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<Partial<TakeawaySettings>>({});

  const settingsQuery = useQuery({
    queryKey: ["owner-takeaway-settings", restaurantId, branchId],
    queryFn: () => takeawayApi.getSettings(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
  });

  const ordersQuery = useQuery({
    queryKey: ["owner-takeaway-orders", restaurantId, branchId, selectedDate, search],
    queryFn: () =>
      takeawayApi.getOwnerOrders(restaurantId!, branchId!, {
        date: selectedDate,
        search: search || undefined,
        page_size: 100,
      }),
    enabled: Boolean(restaurantId && branchId),
<<<<<<< HEAD
    refetchInterval: OWNER_POLL.STANDARD_MS,
=======
    refetchInterval: 15_000,
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
  });

  const saveSettingsMutation = useMutation({
    mutationFn: (data: Partial<TakeawaySettings>) =>
      takeawayApi.updateSettings(restaurantId!, branchId!, data),
    onSuccess: () => {
      toast.success("Takeaway settings saved");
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

    setBusyOrderId(order.id);
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: action.nextStatus,
        version: order.version,
      });
      toast.success(`Order ${action.actionLabel.toLowerCase()}`);
      void queryClient.invalidateQueries({ queryKey: ["owner-takeaway-orders"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setBusyOrderId(null);
    }
  };

  const settings = settingsQuery.data;
  const draft = { ...settings, ...settingsDraft } as TakeawaySettings;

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

  const meta = ordersQuery.data?.meta;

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
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Takeaway &amp; Drive-Through</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Pickup and drive-through orders for branch #{branchId}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/restaurant-panel/orders">Live Orders</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/restaurant-panel/drive-through/queue">Drive-Through Queue</Link>
            </Button>
          </div>
        </div>

        <Tabs defaultValue="orders">
          <TabsList>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="mt-4 space-y-4">
            <div className="flex justify-end">
              <Button variant="link" asChild className="h-auto p-0">
                <Link to="/restaurant-panel/drive-through/settings">Drive-through settings →</Link>
              </Button>
            </div>
            {settingsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading settings…</p>
            ) : (
              <div className="max-w-xl space-y-4 rounded-2xl border bg-white p-6">
                <div className="flex items-center justify-between">
                  <Label htmlFor="is_enabled">Enable takeaway</Label>
                  <Switch
                    id="is_enabled"
                    checked={draft.is_enabled ?? true}
                    onCheckedChange={(checked) =>
                      setSettingsDraft((prev) => ({ ...prev, is_enabled: checked }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="auto_accept">Auto-accept orders</Label>
                  <Switch
                    id="auto_accept"
                    checked={draft.auto_accept ?? false}
                    onCheckedChange={(checked) =>
                      setSettingsDraft((prev) => ({ ...prev, auto_accept: checked }))
                    }
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Avg prep time (min)</Label>
                    <Input
                      type="number"
                      min={5}
                      value={draft.avg_prep_time_minutes ?? 20}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          avg_prep_time_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Min pickup gap (min)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={draft.min_pickup_gap_minutes ?? 15}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          min_pickup_gap_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Advance order hours</Label>
                    <Input
                      type="number"
                      min={1}
                      value={draft.advance_order_hours ?? 24}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          advance_order_hours: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Max active orders (blank = unlimited)</Label>
                    <Input
                      type="number"
                      min={1}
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
                <div>
                  <Label>Pickup instructions for customers</Label>
                  <Textarea
                    value={draft.pickup_instructions ?? ""}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, pickup_instructions: e.target.value }))
                    }
                    rows={3}
                  />
                </div>
                <Button
                  onClick={() => void saveSettingsMutation.mutateAsync(settingsDraft)}
                  disabled={saveSettingsMutation.isPending || Object.keys(settingsDraft).length === 0}
                >
                  Save settings
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="orders" className="mt-4 space-y-4">
            {meta ? (
              <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Total orders</p>
                  <p className="text-xl font-bold">{meta.total_orders}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Total revenue</p>
                  <p className="text-xl font-bold">₹{parseFloat(meta.total_revenue).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Avg order value</p>
                  <p className="text-xl font-bold">₹{parseFloat(meta.avg_order_value).toFixed(2)}</p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-auto"
              />
              <p className="text-xs text-muted-foreground">
                Today&apos;s orders plus any still-active orders from earlier dates
              </p>
              <Input
                placeholder="Search order # or customer"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="max-w-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {(["all", "pending", "active", "completed", "cancelled"] as StatusFilter[]).map((tab) => (
                <Button
                  key={tab}
                  size="sm"
                  variant={statusFilter === tab ? "default" : "outline"}
                  onClick={() => setStatusFilter(tab)}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </Button>
              ))}
            </div>

            {ordersQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading orders…</p>
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
                No pickup orders for this date.
              </div>
            ) : (
              <div className="grid gap-4">
                {filteredOrders.map((order) => (
                  <div key={order.id} className="rounded-2xl border bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-lg font-semibold">{order.order_number}</p>
                          <Badge
                            className={cn(
                              "border text-[10px] font-medium",
                              pickupTypeBadgeClass(order.service_type),
                            )}
                          >
                            {pickupTypeLabel(order.service_type)}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium text-foreground">{order.customer_name}</p>
                        {order.service_type === "drive_through" && order.customer_vehicle_number ? (
                          <p className="text-xs text-muted-foreground">
                            🚗 {order.customer_vehicle_color ? `${order.customer_vehicle_color} · ` : ""}
                            {order.customer_vehicle_number}
                          </p>
                        ) : null}
                        <p className="text-sm leading-relaxed text-muted-foreground">{itemsSummary(order)}</p>
                      </div>
                      <div className="shrink-0 text-right space-y-1">
                        <StatusPill label={order.status.replace(/_/g, " ")} tone="blue" />
                        <p className="text-lg font-bold">₹{order.total_amount}</p>
                        <p className="text-xs text-muted-foreground">
                          {order.estimated_ready_at
                            ? `Ready by ${format(new Date(order.estimated_ready_at), "h:mm a")}`
                            : order.scheduled_pickup_time
                              ? `Pickup ${format(new Date(order.scheduled_pickup_time), "PPp")}`
                              : order.status === "pending"
                                ? "Awaiting accept + prep time"
                                : "ASAP"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Placed {format(new Date(order.created_at), "MMM d, h:mm a")}
                        </p>
                      </div>
                    </div>
                    {!COMPLETED_STATUSES.has(order.status) && !CANCELLED_STATUSES.has(order.status) ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {getTakeawayQueueAction(order.status) ? (
                          <Button
                            size="sm"
                            disabled={busyOrderId === order.id}
                            onClick={() => void handleAdvance(order)}
                          >
                            {getTakeawayQueueAction(order.status)?.actionLabel}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          disabled={busyOrderId === order.id}
                          onClick={() => setCancelTarget(order)}
                        >
                          Cancel order
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel order {cancelTarget?.order_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              This override cancels the order immediately. Staff will be notified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Cancellation reason (required)"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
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
