import { useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Clock3,
  CreditCard,
  IndianRupee,
  Loader2,
  LockKeyhole,
  Monitor,
  ShoppingBag,
  Star,
  TableProperties,
  Timer,
  UtensilsCrossed,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { STATUS_LABELS, STATUS_TONE } from "@/constants/tableManagement";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useBranchReservationSummary } from "@/hooks/useReservations";
import { featureEnabled, liveOpsAllowed } from "@/lib/saasBillingUtils";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { getTakeawayCustomerLabel } from "@/lib/takeawayQueue";
import { cn } from "@/lib/utils";
import { deliveryOrdersApi } from "@/services/deliveryOrdersApi";
import { getRestaurantStats } from "@/services/restaurantService";
import { getOwnerAnalytics } from "@/services/ownerAnalyticsApi";
import type { OwnerAnalyticsDayPoint } from "@/services/ownerAnalyticsApi";
import { getOwnerReviews } from "@/services/reviewsApi";
import { saasBillingApi } from "@/services/saasBillingApi";
import { listTables } from "@/services/tablesService";
import { takeawayApi } from "@/services/takeawayApi";
import type { Table, TableStatus } from "@/types/table";
import type { TakeawayOrder } from "@/types/order";

/** Pad last 7 calendar days so the week chart always has a full x-axis. */
function buildWeekRevenueBars(points: OwnerAnalyticsDayPoint[]): OwnerAnalyticsDayPoint[] {
  const byDate = new Map(points.map((point) => [point.date, point]));
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setDate(today.getDate() - (6 - index));
    const date = format(day, "yyyy-MM-dd");
    const existing = byDate.get(date);
    return (
      existing ?? {
        date,
        label: format(day, "EEE"),
        value: 0,
        orders: 0,
      }
    );
  });
}

function RevenueWeekBars({ points }: { points: OwnerAnalyticsDayPoint[] }) {
  const bars = useMemo(() => buildWeekRevenueBars(points), [points]);
  const max = Math.max(...bars.map((entry) => Number(entry.value) || 0), 1);
  const plotHeightPx = 148;

  return (
    <div className="flex h-48 gap-1.5 sm:gap-2">
      {bars.map((row) => {
        const value = Number(row.value) || 0;
        const orders = Number(row.orders) || 0;
        const barHeight = value > 0 ? Math.max(10, Math.round((value / max) * plotHeightPx)) : 4;
        return (
          <div key={row.date || row.label} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="flex w-full flex-1 flex-col items-center justify-end">
              {value > 0 ? (
                <span className="mb-1 max-w-full truncate text-[10px] font-semibold text-slate-600">
                  ₹{Math.round(value).toLocaleString("en-IN")}
                </span>
              ) : (
                <span className="mb-1 text-[10px] text-transparent">0</span>
              )}
              <div
                className={cn(
                  "w-full max-w-[42px] rounded-t-md transition-all",
                  value > 0 ? "bg-orange-500" : "bg-slate-200",
                )}
                style={{ height: `${barHeight}px` }}
                title={`${row.label}: ₹${value.toLocaleString("en-IN")} · ${orders} order${orders === 1 ? "" : "s"}`}
              />
            </div>
            <span className="shrink-0 text-[10px] font-medium text-slate-500">{row.label}</span>
          </div>
        );
      })}
    </div>
  );
}

const AnimatedValue = ({ value, prefix = "" }: { value: number; prefix?: string }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const totalFrames = 24;
    const increment = value / totalFrames;
    let frame = 0;
    const id = window.setInterval(() => {
      frame += 1;
      setDisplay(Math.min(value, Math.round(increment * frame)));
      if (frame >= totalFrames) window.clearInterval(id);
    }, 18);
    return () => window.clearInterval(id);
  }, [value]);

  return (
    <span>
      {prefix}
      {display.toLocaleString()}
    </span>
  );
};

type LiveFeedItem = {
  id: string;
  label: string;
  guest: string;
  items: string;
  type: "takeaway" | "delivery";
  status: string;
  createdAt: string;
};

const tableStatusClass: Record<TableStatus, string> = {
  available: "border-emerald-200 bg-emerald-50",
  reserved: "border-amber-200 bg-amber-50",
  occupied: "border-red-200 bg-red-50",
  cleaning: "border-sky-200 bg-sky-50",
  inactive: "border-slate-200 bg-slate-50",
};

const orderItemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ");

const OwnerDashboard = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const today = format(new Date(), "yyyy-MM-dd");

  const saasQuery = useQuery({
    queryKey: ["saas-subscription", restaurantId, branchId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!, branchId ?? undefined),
    enabled: Boolean(restaurantId),
    staleTime: 60_000,
  });

  const canShowLiveFeed =
    !saasQuery.isLoading &&
    liveOpsAllowed(saasQuery.data) &&
    featureEnabled(saasQuery.data, "kds");

  const statsQuery = useQuery({
    queryKey: ["owner-dashboard-stats", restaurantId],
    queryFn: () => getRestaurantStats(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const tablesQuery = useQuery({
    queryKey: ["owner-dashboard-tables", restaurantId, branchId],
    queryFn: () => listTables(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: OWNER_POLL.STANDARD_MS,
  });

  const takeawayQueueQuery = useQuery({
    queryKey: ["owner-dashboard-takeaway-queue", restaurantId, branchId],
    queryFn: () => takeawayApi.getQueue(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId) && canShowLiveFeed,
    refetchInterval: OWNER_POLL.DASHBOARD_MS,
  });

  const deliveryNewQuery = useQuery({
    queryKey: ["owner-dashboard-delivery-new", restaurantId, branchId],
    queryFn: () => deliveryOrdersApi.list(restaurantId!, branchId!, { queue: "new" }),
    enabled: Boolean(restaurantId && branchId) && canShowLiveFeed,
    refetchInterval: OWNER_POLL.DASHBOARD_MS,
  });

  const deliveryPreparingQuery = useQuery({
    queryKey: ["owner-dashboard-delivery-preparing", restaurantId, branchId],
    queryFn: () => deliveryOrdersApi.list(restaurantId!, branchId!, { queue: "preparing" }),
    enabled: Boolean(restaurantId && branchId) && canShowLiveFeed,
    refetchInterval: OWNER_POLL.DASHBOARD_MS,
  });

  const analyticsQuery = useQuery({
    queryKey: ["owner-dashboard-analytics", restaurantId, branchId],
    queryFn: () => getOwnerAnalytics(restaurantId!, { period: "week", branch_id: branchId ?? undefined }),
    enabled: Boolean(restaurantId),
    refetchInterval: OWNER_POLL.ANALYTICS_MS,
  });

  const reviewsQuery = useQuery({
    queryKey: ["owner-dashboard-reviews", restaurantId, branchId],
    queryFn: () => getOwnerReviews(restaurantId!, { branch_id: branchId ?? undefined }),
    enabled: Boolean(restaurantId),
  });

  const todayOrdersQuery = useQuery({
    queryKey: ["owner-dashboard-today-orders", restaurantId, branchId, today],
    queryFn: () => takeawayApi.getOwnerOrders(restaurantId!, branchId!, { date: today, page_size: 1 }),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: OWNER_POLL.STANDARD_MS,
  });

  const reservationSummaryQuery = useBranchReservationSummary(restaurantId, branchId);

  const stats = statsQuery.data;
  const tables = tablesQuery.data ?? [];

  const activeTables = useMemo(
    () => tables.filter((table) => table.status === "occupied" || table.status === "reserved").length,
    [tables],
  );

  const liveFeed = useMemo(() => {
    const takeawayRows: LiveFeedItem[] = (takeawayQueueQuery.data ?? [])
      .filter((order) => order.service_type === "takeaway")
      .map((order) => ({
      id: `takeaway-${order.id}`,
      label: order.order_number,
      guest: getTakeawayCustomerLabel(order),
      items: orderItemsSummary(order),
      type: "takeaway" as const,
      status: order.status.replace(/_/g, " "),
      createdAt: order.created_at,
    }));

    const deliveryRows: LiveFeedItem[] = [
      ...(deliveryNewQuery.data?.results ?? []),
      ...(deliveryPreparingQuery.data?.results ?? []),
    ].map((order) => ({
      id: `delivery-${order.id}`,
      label: order.order_number,
      guest: order.customer_name,
      items: orderItemsSummary(order),
      type: "delivery" as const,
      status: order.status.replace(/_/g, " "),
      createdAt: order.created_at,
    }));

    return [...takeawayRows, ...deliveryRows]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
  }, [takeawayQueueQuery.data, deliveryNewQuery.data, deliveryPreparingQuery.data]);

  const selectedTable = useMemo(
    () => tables.find((table) => table.id === selectedTableId) ?? null,
    [tables, selectedTableId],
  );

  const loading =
    (Boolean(restaurantId) && statsQuery.isLoading) ||
    (Boolean(restaurantId && branchId) && tablesQuery.isLoading);

  const todayOrderCount = todayOrdersQuery.data?.meta?.total_orders ?? 0;
  const todayRevenue = todayOrdersQuery.data?.meta?.total_revenue
    ? parseFloat(todayOrdersQuery.data.meta.total_revenue)
    : 0;

  const kpiCards = [
    { label: "Today's Orders", icon: ShoppingBag, value: todayOrderCount },
    { label: "Today's Takeaway Revenue", icon: IndianRupee, value: todayRevenue, prefix: "Rs " },
    { label: "Active Tables", icon: TableProperties, value: activeTables },
    { label: "Menu Items", icon: UtensilsCrossed, value: stats?.menu_item_count ?? 0 },
  ];

  return (
    <OwnerPanelLayout>
      <motion.div
        className="space-y-6"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
      >
        <motion.h1
          className="text-2xl font-bold text-slate-800"
          variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
        >
          Restaurant Dashboard
        </motion.h1>

        {!restaurantId || !branchId ? (
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
            Select a restaurant and branch to load live dashboard data.
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((stat) => (
            <motion.div
              key={stat.label}
              variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
              className="rounded-2xl border-l-2 border-l-transparent bg-white p-4 shadow-sm transition-all duration-300 ease-in-out hover:-translate-y-1 hover:border-l-orange-500 hover:shadow-lg hover:shadow-orange-100/70"
            >
              <div className="mb-3 flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">{stat.label}</span>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-orange-500">
                  <stat.icon className="h-5 w-5" />
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-800">
                {loading ? <Loader2 className="h-6 w-6 animate-spin text-orange-500" /> : <AnimatedValue value={stat.value} prefix={stat.prefix} />}
              </p>
            </motion.div>
          ))}
        </div>

        {branchId ? (
          <motion.div
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
            className="rounded-2xl border bg-white p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-[#f05a28]" />
                <h3 className="font-semibold text-slate-900">Reservations</h3>
              </div>
              <Link to="/restaurant-panel/reservations" className="text-sm font-medium text-[#f05a28] hover:underline">
                Manage
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-xs font-semibold uppercase text-amber-700">Pending</p>
                <p className="text-2xl font-bold">{reservationSummaryQuery.data?.pending ?? 0}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs font-semibold uppercase text-emerald-700">Today</p>
                <p className="text-2xl font-bold">{reservationSummaryQuery.data?.today ?? 0}</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xs font-semibold uppercase text-blue-700">Confirmed</p>
                <p className="text-2xl font-bold">{reservationSummaryQuery.data?.confirmed ?? 0}</p>
              </div>
            </div>
          </motion.div>
        ) : null}

        <motion.a
          href="/pos"
          variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          className="block rounded-3xl border-2 border-orange-400 bg-gradient-to-br from-orange-500 to-orange-600 p-5 text-white shadow-lg shadow-orange-200/60 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                <Monitor className="h-3.5 w-3.5" /> Point of Sale
              </p>
              <h2 className="mt-3 text-xl font-bold">Open POS</h2>
              <p className="mt-1 text-sm text-orange-50">Launch the point of sale terminal</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-orange-600">
              Launch <ArrowRight className="h-4 w-4" />
            </span>
          </div>
        </motion.a>

        <motion.section
          variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-orange-600">
                <Building2 className="h-3.5 w-3.5" /> Branches
              </p>
              <h2 className="mt-3 text-xl font-bold text-slate-800">Manage your branches from one place.</h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-500">
                Add locations, switch between branches, and keep each outlet configured for orders, tables, and operations.
              </p>
            </div>

            <Link
              to="/restaurant-panel/branches"
              className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-100 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]"
            >
              Open Branch Manager <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {[
              { label: "Branches", value: stats ? `${stats.branch_count} total` : "—" },
              { label: "Staff", value: stats ? `${stats.staff_count} members` : "—" },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                <p className="mt-2 text-lg font-bold text-slate-800">{item.value}</p>
              </div>
            ))}
          </div>
        </motion.section>

        <div className="grid gap-4 xl:grid-cols-[1.05fr_1fr]">
          <motion.div
            className="rounded-2xl bg-white p-4 shadow-sm"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Revenue Trend</h2>
              <Link to="/restaurant-panel/analytics" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
                Full analytics
              </Link>
            </div>
            {analyticsQuery.isLoading ? (
              <div className="flex min-h-[250px] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : !analyticsQuery.data?.revenue_by_day.length ? (
              <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
                <IndianRupee className="mb-3 h-8 w-8 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">No revenue data this week</p>
                <p className="mt-1 text-xs text-slate-500">Completed orders will appear here automatically.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  Week total:{" "}
                  <span className="font-bold text-slate-800">
                    ₹{parseFloat(analyticsQuery.data.summary.total_revenue).toFixed(0)}
                  </span>{" "}
                  · {analyticsQuery.data.summary.total_orders} orders
                </p>
                <RevenueWeekBars points={analyticsQuery.data.revenue_by_day} />
              </div>
            )}
          </motion.div>

          <motion.div
            className="rounded-2xl bg-white p-4 shadow-sm"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Live Orders Feed</h2>
              {canShowLiveFeed ? (
                <Link to="/restaurant-panel/orders" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
                  View all
                </Link>
              ) : null}
            </div>
            {saasQuery.isLoading ? (
              <div className="flex min-h-[200px] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : !canShowLiveFeed ? (
              <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/50 p-8 text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-white text-orange-500 shadow-sm">
                  <LockKeyhole className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-slate-800">Live Orders locked</p>
                <p className="mt-1 text-xs text-slate-500">
                  {!liveOpsAllowed(saasQuery.data)
                    ? "An active subscription is required before live orders appear here."
                    : "KDS is not enabled for this branch. Purchase a plan or add-on to unlock."}
                </p>
                <Link
                  to="/restaurant-panel/billing/plans"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Plans &amp; Billing
                </Link>
              </div>
            ) : takeawayQueueQuery.isLoading || deliveryNewQuery.isLoading ? (
              <div className="flex min-h-[200px] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : liveFeed.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center text-sm text-slate-500">
                No active takeaway or delivery orders right now.
              </div>
            ) : (
              <div className="space-y-2">
                {liveFeed.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-slate-100 bg-gradient-to-r from-white to-orange-50/40 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-sm"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {order.label} • {order.guest}
                      </p>
                      <StatusPill
                        label={order.type}
                        tone={order.type === "delivery" ? "blue" : "amber"}
                      />
                    </div>
                    <p className="text-xs text-slate-500">{order.items}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-orange-600">
                      <Timer className="h-3.5 w-3.5" />
                      {order.status} • {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <motion.div
            className="rounded-2xl bg-white p-4 shadow-sm"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Table Occupancy Grid</h2>
              <Link to="/restaurant-panel/tables" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
                Manage tables
              </Link>
            </div>
            {tablesQuery.isLoading ? (
              <div className="flex min-h-[160px] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : tables.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center text-sm text-slate-500">
                No tables configured for this branch yet.
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {tables.map((table: Table) => (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => setSelectedTableId(table.id)}
                    className={cn(
                      "rounded-xl border p-2 text-left transition-all duration-300 ease-in-out hover:-translate-y-1 hover:shadow-md",
                      tableStatusClass[table.status],
                      selectedTableId === table.id ? "ring-2 ring-orange-500" : "",
                    )}
                  >
                    <p className="text-xs font-bold">{table.table_number}</p>
                    <p className="text-[11px] text-gray-600">{table.capacity} seats</p>
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div
            className="rounded-2xl bg-white p-4 shadow-sm"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          >
            <h2 className="mb-3 text-lg font-bold text-slate-800">Selected Table</h2>
            {selectedTable ? (
              <div className="space-y-2 text-sm text-slate-600">
                <p>
                  <span className="font-semibold">Table:</span> {selectedTable.table_number}
                </p>
                <p>
                  <span className="font-semibold">Capacity:</span> {selectedTable.capacity}
                </p>
                <p>
                  <span className="font-semibold">Zone:</span> {selectedTable.zone || "—"}
                </p>
                <p>
                  <span className="font-semibold">Floor:</span> {selectedTable.floor_name || "—"}
                </p>
                <p className="flex items-center gap-2">
                  <span className="font-semibold">Status:</span>
                  <StatusPill label={STATUS_LABELS[selectedTable.status]} tone={STATUS_TONE[selectedTable.status]} />
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Click any table tile to inspect details.</p>
            )}
          </motion.div>
        </div>

        <motion.div
          className="rounded-2xl bg-white p-4 shadow-sm"
          variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-800">Recent Reviews</h2>
            <Link to="/restaurant-panel/reviews" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
              Reviews page
            </Link>
          </div>
          {reviewsQuery.isLoading ? (
            <div className="flex min-h-[120px] items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            </div>
          ) : reviewsQuery.data && reviewsQuery.data.meta.total_reviews > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2 text-sm text-slate-700">
                <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                <span className="font-semibold text-slate-900">
                  {reviewsQuery.data.meta.average_rating.toFixed(1)}
                </span>
                <span className="text-slate-500">
                  ({reviewsQuery.data.meta.total_reviews} review
                  {reviewsQuery.data.meta.total_reviews === 1 ? "" : "s"})
                </span>
              </div>
              {reviewsQuery.data.results.slice(0, 3).map((review) => (
                <div key={review.id} className="rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{review.customer_name}</p>
                    <p className="text-xs text-slate-500">
                      {formatDistanceToNow(new Date(review.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <Star
                        key={index}
                        className={`h-3 w-3 ${
                          index < review.rating ? "fill-amber-500 text-amber-500" : "text-slate-300"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                    {review.comment || "No written comment."}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[120px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
              <Clock3 className="mb-2 h-6 w-6 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">No reviews yet</p>
              <p className="mt-1 text-xs text-slate-500">Customer ratings will appear here after orders are reviewed.</p>
            </div>
          )}
        </motion.div>
      </motion.div>
    </OwnerPanelLayout>
  );
};

export default OwnerDashboard;
