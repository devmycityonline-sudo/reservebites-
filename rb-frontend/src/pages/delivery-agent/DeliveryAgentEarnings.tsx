import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  IndianRupee,
  Loader2,
  Package,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";

import DeliveryAgentPanelLayout from "@/components/panel/DeliveryAgentPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  deliveryEarningsApi,
  parseMoney,
  type AgentEarningLine,
} from "@/services/deliveryEarningsApi";

type TabKey = "today" | "week" | "goals" | "cash";

function formatRupee(value: string | number | null | undefined) {
  return `₹${parseMoney(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function payoutStatusLabel(status: string) {
  const map: Record<string, string> = {
    pending: "Waiting for approval",
    approved: "Approved",
    paid: "Paid",
    held: "On hold",
  };
  return map[status] ?? status;
}

function milestoneTypeLabel(type: string) {
  const map: Record<string, string> = {
    daily_orders: "deliveries today",
    weekly_orders: "deliveries this week",
    daily_earnings: "earned today",
    weekly_earnings: "earned this week",
  };
  return map[type] ?? type.replace(/_/g, " ");
}

function OrderEarningCard({ row }: { row: AgentEarningLine }) {
  const extras = [
    { label: "Delivery pay", value: row.base_pay, show: true },
    { label: `Distance (${row.distance_km} km)`, value: row.distance_pay, show: parseMoney(row.distance_pay) > 0 },
    {
      label: row.peak_rule_name ? `Busy hour · ${row.peak_rule_name}` : "Busy hour bonus",
      value: row.peak_bonus,
      show: parseMoney(row.peak_bonus) > 0,
    },
    {
      label: row.special_bonus_name ?? "Extra bonus",
      value: row.special_bonus,
      show: parseMoney(row.special_bonus) > 0,
    },
    {
      label: row.milestone_rule_name ?? "Goal bonus",
      value: row.milestone_bonus,
      show: parseMoney(row.milestone_bonus) > 0,
    },
    { label: "Customer tip", value: row.tip_amount, show: parseMoney(row.tip_amount) > 0 },
  ].filter((line) => line.show);

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">Order {row.order_number}</p>
          <p className="text-xs text-slate-500">{format(new Date(row.created_at), "h:mm a")}</p>
        </div>
        <p className="text-xl font-bold text-[#f05a28]">{formatRupee(row.gross_earning)}</p>
      </div>

      {extras.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
          {extras.map((line) => (
            <div key={line.label} className="flex justify-between text-slate-600">
              <span>{line.label}</span>
              <span>{formatRupee(line.value)}</span>
            </div>
          ))}
          {parseMoney(row.surge_multiplier) > 1 ? (
            <div className="flex justify-between font-medium text-orange-600">
              <span>High demand · {row.surge_multiplier}x</span>
              <span>Applied</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {row.is_cod ? (
        <div
          className={cn(
            "mt-3 rounded-xl px-3 py-2 text-xs font-medium",
            row.cod_deposited
              ? "bg-emerald-50 text-emerald-700"
              : row.cod_collected
                ? "bg-amber-50 text-amber-800"
                : "bg-red-50 text-red-700",
          )}
        >
          Cash order · {formatRupee(row.cod_amount)}
          {row.cod_deposited
            ? " · Deposited"
            : row.cod_collected
              ? " · Collected, deposit pending"
              : " · Collect from customer"}
        </div>
      ) : null}
    </div>
  );
}

const DeliveryAgentEarnings = () => {
  const [tab, setTab] = useState<TabKey>("today");
  const [depositRef, setDepositRef] = useState<Record<number, string>>({});
  const [depositingId, setDepositingId] = useState<number | null>(null);

  const todayQuery = useQuery({
    queryKey: ["agent-earnings-today"],
    queryFn: () => deliveryEarningsApi.today(),
    refetchInterval: 30_000,
  });

  const weekQuery = useQuery({
    queryKey: ["agent-earnings-week"],
    queryFn: () => deliveryEarningsApi.thisWeek(),
    enabled: tab === "week",
  });

  const milestonesQuery = useQuery({
    queryKey: ["agent-earnings-milestones"],
    queryFn: () => deliveryEarningsApi.milestones(),
    enabled: tab === "goals",
  });

  const codQuery = useQuery({
    queryKey: ["agent-cod-pending"],
    queryFn: () => deliveryEarningsApi.codPending(),
    enabled: tab === "cash",
    refetchInterval: 30_000,
  });

  const summary = todayQuery.data?.summary;
  const todayOrders = todayQuery.data?.orders ?? [];
  const payout = weekQuery.data?.payout;
  const milestones = milestonesQuery.data ?? [];
  const codData = codQuery.data;

  const loading =
    (tab === "today" && todayQuery.isLoading) ||
    (tab === "week" && weekQuery.isLoading) ||
    (tab === "goals" && milestonesQuery.isLoading) ||
    (tab === "cash" && codQuery.isLoading);

  const tabs: { key: TabKey; label: string; icon: typeof IndianRupee }[] = [
    { key: "today", label: "Today", icon: IndianRupee },
    { key: "week", label: "This Week", icon: CalendarDays },
    { key: "goals", label: "Goals", icon: Target },
    { key: "cash", label: "Cash", icon: Banknote },
  ];

  const weekLabel = useMemo(() => {
    if (!weekQuery.data) return "";
    return `${format(parseISO(weekQuery.data.week_start), "d MMM")} – ${format(parseISO(weekQuery.data.week_end), "d MMM")}`;
  }, [weekQuery.data]);

  const handleDeposit = async (orderId: number) => {
    const reference = depositRef[orderId]?.trim();
    if (!reference) {
      toast.error("Enter payment reference (UTR / transaction ID)");
      return;
    }
    setDepositingId(orderId);
    try {
      await deliveryEarningsApi.markCodDeposited(orderId, reference);
      toast.success("Deposit recorded");
      setDepositRef((prev) => ({ ...prev, [orderId]: "" }));
      void codQuery.refetch();
      void todayQuery.refetch();
      void weekQuery.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record deposit");
    } finally {
      setDepositingId(null);
    }
  };

  return (
    <DeliveryAgentPanelLayout>
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">My Earnings</h1>
          <p className="text-sm text-slate-500">See what you earned from deliveries</p>
        </div>

        {summary?.surge_active ? (
          <div className="flex items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-800">
            <TrendingUp className="h-4 w-4 shrink-0" />
            High demand pay is active · {summary.surge_multiplier}x rates
          </div>
        ) : null}

        <div className="rounded-2xl bg-gradient-to-br from-[#f05a28] to-[#d94f21] p-5 text-white shadow-md">
          <p className="text-sm font-medium text-white/90">Earned today</p>
          <p className="mt-1 text-4xl font-bold">{formatRupee(summary?.total_earned)}</p>
          <div className="mt-4 flex gap-6 text-sm">
            <div>
              <p className="text-white/80">Deliveries</p>
              <p className="text-lg font-semibold">{summary?.orders_completed ?? 0}</p>
            </div>
            <div>
              <p className="text-white/80">Cash to deposit</p>
              <p className="text-lg font-semibold">{formatRupee(summary?.cod_pending)}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border px-3 py-3 text-center transition",
                  active
                    ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-xs font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
          </div>
        ) : null}

        {!loading && tab === "today" ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">Today&apos;s deliveries</h2>
            {todayOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-slate-50 p-8 text-center">
                <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <p className="font-medium text-slate-600">No deliveries yet today</p>
                <p className="mt-1 text-sm text-slate-500">Complete orders to see your earnings here</p>
              </div>
            ) : (
              todayOrders.map((row) => <OrderEarningCard key={row.id} row={row} />)
            )}
          </div>
        ) : null}

        {!loading && tab === "week" && payout ? (
          <div className="space-y-4">
            <div className="rounded-2xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">{weekLabel}</p>
              <p className="mt-1 text-sm font-medium text-slate-700">Your weekly pay</p>
              <p className="mt-2 text-4xl font-bold text-[#f05a28]">{formatRupee(payout.net_payout)}</p>
              <Badge variant="secondary" className="mt-2">
                {payoutStatusLabel(payout.status)}
              </Badge>
            </div>

            <div className="rounded-2xl border bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-700">Breakdown</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total earned</span>
                  <span className="font-semibold">{formatRupee(payout.total_gross_earning)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Deliveries done</span>
                  <span className="font-semibold">{payout.total_deliveries}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Cash collected</span>
                  <span className="font-semibold">{formatRupee(payout.total_cod_collected)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Cash deposited</span>
                  <span className="font-semibold text-emerald-600">{formatRupee(payout.total_cod_deposited)}</span>
                </div>
                {parseMoney(payout.cod_outstanding) > 0 ? (
                  <div className="flex justify-between border-t pt-3 text-red-600">
                    <span>Cash still owed</span>
                    <span className="font-semibold">{formatRupee(payout.cod_outstanding)}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <p className="text-center text-xs text-slate-500">
              Pay day: {weekQuery.data?.cod_deposit_day ?? "Monday"} · Deposit cash before payout
            </p>
          </div>
        ) : null}

        {!loading && tab === "goals" ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">Bonus goals</h2>
            <p className="text-sm text-slate-500">Complete targets to earn extra pay</p>
            {milestones.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">
                No active goals right now
              </div>
            ) : (
              milestones.map((goal) => (
                <div key={goal.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{goal.name}</p>
                      <p className="text-sm text-slate-500">
                        {goal.current_count} of {goal.target_count} {milestoneTypeLabel(goal.milestone_type)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-[#f05a28]">
                      +{formatRupee(goal.bonus_amount)}
                    </span>
                  </div>
                  <Progress value={goal.progress_percent} className="h-2.5" />
                  <p className="mt-2 text-xs text-slate-500">{Math.round(goal.progress_percent)}% complete</p>
                </div>
              ))
            )}
          </div>
        ) : null}

        {!loading && tab === "cash" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-red-100 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">Cash you need to deposit</p>
              <p className="mt-1 text-3xl font-bold text-red-700">{formatRupee(codData?.total_outstanding)}</p>
              <p className="mt-2 text-xs text-red-600">
                Daily limit {formatRupee(codData?.max_cod_per_day)} · Collected today{" "}
                {formatRupee(codData?.collected_today)}
              </p>
            </div>

            <div className="rounded-2xl border bg-white p-4 text-sm text-slate-600">
              <p className="font-medium text-slate-800">How it works</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                <li>Collect cash from the customer on delivery</li>
                <li>Deposit to the platform using your UPI / bank transfer</li>
                <li>Enter the reference number below and tap &quot;Done&quot;</li>
              </ol>
            </div>

            {(codData?.orders ?? []).length === 0 ? (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                All cash deposits are up to date
              </div>
            ) : (
              (codData?.orders ?? []).map((row) => (
                <div key={row.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900">Order {row.order_number}</p>
                    <p className="font-bold text-red-600">{formatRupee(row.cod_amount)}</p>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Input
                      placeholder="UTR / reference number"
                      value={depositRef[row.order_id] ?? ""}
                      onChange={(e) => setDepositRef((prev) => ({ ...prev, [row.order_id]: e.target.value }))}
                    />
                    <Button
                      className="shrink-0 bg-[#f05a28] text-white hover:bg-[#d94f21]"
                      disabled={depositingId === row.order_id}
                      onClick={() => void handleDeposit(row.order_id)}
                    >
                      {depositingId === row.order_id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Done"}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
    </DeliveryAgentPanelLayout>
  );
};

export default DeliveryAgentEarnings;
