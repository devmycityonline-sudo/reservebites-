import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Clock,
  IndianRupee,
  Settings2,
  Target,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  adminDeliveryEarningsApi,
  parseMoney,
  type DeliveryPricingConfig,
  type MilestoneRule,
  type PeakHourRule,
  type SpecialBonus,
} from "@/services/deliveryEarningsApi";

const WEEKDAYS = [
  { value: "monday", label: "Mon" },
  { value: "tuesday", label: "Tue" },
  { value: "wednesday", label: "Wed" },
  { value: "thursday", label: "Thu" },
  { value: "friday", label: "Fri" },
  { value: "saturday", label: "Sat" },
  { value: "sunday", label: "Sun" },
];

function formatRupee(value: string | number | null | undefined) {
  return `₹${parseMoney(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function payoutStatusTone(status: string): "green" | "amber" | "red" | "blue" | "slate" {
  if (status === "paid") return "green";
  if (status === "approved") return "blue";
  if (status === "held") return "red";
  if (status === "pending") return "amber";
  return "slate";
}

function payoutStatusLabel(status: string) {
  const map: Record<string, string> = {
    pending: "Pending",
    approved: "Approved",
    paid: "Paid",
    held: "On hold",
  };
  return map[status] ?? status;
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      <div className="mt-4">{children}</div>
    </div>
  );
}

const AdminDeliveryEarnings = () => {
  const queryClient = useQueryClient();
  const [pricingDraft, setPricingDraft] = useState<Partial<DeliveryPricingConfig>>({});
  const [peakDraft, setPeakDraft] = useState<Partial<PeakHourRule>>({
    name: "Lunch rush",
    days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    start_time: "12:00",
    end_time: "14:00",
    bonus_amount: "15",
    bonus_multiplier: "1.5",
    bonus_type: "flat",
    is_active: true,
  });
  const [bonusDraft, setBonusDraft] = useState<Partial<SpecialBonus>>({
    name: "Weekend bonus",
    bonus_amount: "20",
    start_datetime: "",
    end_datetime: "",
    is_active: true,
  });
  const [milestoneDraft, setMilestoneDraft] = useState<Partial<MilestoneRule>>({
    name: "10 deliveries today",
    milestone_type: "daily_orders",
    target_count: 10,
    bonus_amount: "50",
    is_active: true,
  });

  const pricingQuery = useQuery({
    queryKey: ["admin-delivery-pricing"],
    queryFn: () => adminDeliveryEarningsApi.getPricingConfig(),
  });

  const peakQuery = useQuery({
    queryKey: ["admin-peak-hours"],
    queryFn: () => adminDeliveryEarningsApi.peakHours(),
  });

  const bonusQuery = useQuery({
    queryKey: ["admin-special-bonuses"],
    queryFn: () => adminDeliveryEarningsApi.specialBonuses(),
  });

  const milestoneQuery = useQuery({
    queryKey: ["admin-milestone-rules"],
    queryFn: () => adminDeliveryEarningsApi.milestoneRules(),
  });

  const payoutsQuery = useQuery({
    queryKey: ["admin-payouts"],
    queryFn: () => adminDeliveryEarningsApi.payouts(),
  });

  const codQuery = useQuery({
    queryKey: ["admin-cod-outstanding"],
    queryFn: () => adminDeliveryEarningsApi.codOutstanding(),
  });

  const savePricing = useMutation({
    mutationFn: (data: Partial<DeliveryPricingConfig>) => adminDeliveryEarningsApi.savePricingConfig(data),
    onSuccess: () => {
      toast.success("Pay settings saved");
      setPricingDraft({});
      void queryClient.invalidateQueries({ queryKey: ["admin-delivery-pricing"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createPeak = useMutation({
    mutationFn: () => adminDeliveryEarningsApi.createPeakHour(peakDraft as PeakHourRule),
    onSuccess: () => {
      toast.success("Busy hour rule added");
      void queryClient.invalidateQueries({ queryKey: ["admin-peak-hours"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createBonus = useMutation({
    mutationFn: () => adminDeliveryEarningsApi.createSpecialBonus(bonusDraft as SpecialBonus),
    onSuccess: () => {
      toast.success("Bonus created");
      void queryClient.invalidateQueries({ queryKey: ["admin-special-bonuses"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createMilestone = useMutation({
    mutationFn: () => adminDeliveryEarningsApi.createMilestoneRule(milestoneDraft as MilestoneRule),
    onSuccess: () => {
      toast.success("Goal added");
      void queryClient.invalidateQueries({ queryKey: ["admin-milestone-rules"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const config = { ...pricingQuery.data?.config, ...pricingDraft } as DeliveryPricingConfig;
  const pendingPayouts = (payoutsQuery.data ?? []).filter((p) => p.status === "pending");
  const totalCodOwed = (codQuery.data ?? []).reduce((sum, row) => sum + parseMoney(row.cod_outstanding), 0);

  return (
    <AdminPanelLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Delivery Partner Pay</h1>
          <p className="mt-1 text-sm text-slate-500">
            Set how much partners earn, manage bonuses, and approve weekly payouts
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Active bonuses</p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {(pricingQuery.data?.active_rules_preview ?? []).length || "None"}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">
              {(pricingQuery.data?.active_rules_preview ?? []).join(", ") || "No rules running now"}
            </p>
          </div>
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Payouts waiting</p>
            <p className="mt-1 text-lg font-bold text-amber-600">{pendingPayouts.length}</p>
            <p className="mt-1 text-xs text-slate-500">Need your approval</p>
          </div>
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Cash not deposited</p>
            <p className="mt-1 text-lg font-bold text-red-600">{formatRupee(totalCodOwed)}</p>
            <p className="mt-1 text-xs text-slate-500">{(codQuery.data ?? []).length} partners</p>
          </div>
        </div>

        <Tabs defaultValue="pay">
          <TabsList className="flex h-auto flex-wrap gap-1 bg-slate-100 p-1">
            <TabsTrigger value="pay" className="gap-1.5">
              <Settings2 className="h-3.5 w-3.5" /> Pay rates
            </TabsTrigger>
            <TabsTrigger value="peak" className="gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Busy hours
            </TabsTrigger>
            <TabsTrigger value="bonuses" className="gap-1.5">
              <Zap className="h-3.5 w-3.5" /> Extra bonuses
            </TabsTrigger>
            <TabsTrigger value="goals" className="gap-1.5">
              <Target className="h-3.5 w-3.5" /> Goals
            </TabsTrigger>
            <TabsTrigger value="payouts" className="gap-1.5">
              <IndianRupee className="h-3.5 w-3.5" /> Payouts
            </TabsTrigger>
            <TabsTrigger value="cash" className="gap-1.5">
              <Banknote className="h-3.5 w-3.5" /> Cash owed
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pay" className="mt-4 space-y-4">
            <SectionCard
              title="Basic pay per delivery"
              description="How much a partner earns for each completed delivery"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Pay per delivery (₹)</Label>
                  <Input
                    type="number"
                    value={config?.base_pay_per_delivery ?? ""}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, base_pay_per_delivery: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Free distance (km)</Label>
                  <Input
                    type="number"
                    value={config?.free_km ?? ""}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, free_km: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Extra pay per km (₹)</Label>
                  <Input
                    type="number"
                    value={config?.pay_per_extra_km ?? ""}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, pay_per_extra_km: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Platform fee (₹)</Label>
                  <Input
                    type="number"
                    value={config?.platform_fee ?? ""}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, platform_fee: e.target.value }))}
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Cash on delivery (COD)" description="Limits and deposit schedule for cash orders">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Max cash per partner per day (₹)</Label>
                  <Input
                    type="number"
                    value={config?.max_cod_per_day ?? ""}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, max_cod_per_day: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Deposit day</Label>
                  <Input
                    value={config?.cod_deposit_day ?? "monday"}
                    onChange={(e) => setPricingDraft((prev) => ({ ...prev, cod_deposit_day: e.target.value }))}
                    placeholder="e.g. monday"
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="High demand pay"
              description="Boost earnings when orders are high and partners are few"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-4">
                <div>
                  <p className="font-medium text-slate-900">
                    {config?.surge_active ? `Active · ${config.surge_multiplier}x pay` : "Not active"}
                  </p>
                  <p className="text-sm text-slate-500">Partners see this on their earnings screen</p>
                </div>
                <Button
                  variant={config?.surge_active ? "destructive" : "default"}
                  className={!config?.surge_active ? "bg-[#f05a28] text-white hover:bg-[#d94f21]" : ""}
                  onClick={() =>
                    void adminDeliveryEarningsApi
                      .toggleSurge(!config?.surge_active)
                      .then(() => {
                        toast.success(config?.surge_active ? "High demand pay turned off" : "High demand pay turned on");
                        void queryClient.invalidateQueries({ queryKey: ["admin-delivery-pricing"] });
                      })
                  }
                >
                  <TrendingUp className="mr-1.5 h-4 w-4" />
                  {config?.surge_active ? "Turn off" : "Turn on"}
                </Button>
              </div>
              <div className="mt-4">
                <Label>Surge multiplier</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={config?.surge_multiplier ?? "1"}
                  onChange={(e) => setPricingDraft((prev) => ({ ...prev, surge_multiplier: e.target.value }))}
                />
              </div>
            </SectionCard>

            <Button
              className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
              onClick={() => void savePricing.mutateAsync(pricingDraft)}
              disabled={Object.keys(pricingDraft).length === 0 || savePricing.isPending}
            >
              Save pay settings
            </Button>
          </TabsContent>

          <TabsContent value="peak" className="mt-4 space-y-4">
            <SectionCard title="Add busy hour bonus" description="Extra pay during lunch, dinner, or rush hours">
              <div className="grid gap-3">
                <div>
                  <Label>Rule name</Label>
                  <Input
                    placeholder="e.g. Lunch rush"
                    value={peakDraft.name}
                    onChange={(e) => setPeakDraft((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Days</Label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {WEEKDAYS.map((day) => {
                      const checked = peakDraft.days?.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() =>
                            setPeakDraft((p) => ({
                              ...p,
                              days: checked
                                ? (p.days ?? []).filter((d) => d !== day.value)
                                : [...(p.days ?? []), day.value],
                            }))
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            checked ? "border-[#f05a28] bg-orange-50 text-[#f05a28]" : "border-slate-200"
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Start time</Label>
                    <Input
                      type="time"
                      value={peakDraft.start_time}
                      onChange={(e) => setPeakDraft((p) => ({ ...p, start_time: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label>End time</Label>
                    <Input
                      type="time"
                      value={peakDraft.end_time}
                      onChange={(e) => setPeakDraft((p) => ({ ...p, end_time: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <Label>Bonus amount (₹)</Label>
                  <Input
                    type="number"
                    value={peakDraft.bonus_amount}
                    onChange={(e) => setPeakDraft((p) => ({ ...p, bonus_amount: e.target.value }))}
                  />
                </div>
                <Button
                  className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={() => void createPeak.mutateAsync()}
                  disabled={createPeak.isPending}
                >
                  Add rule
                </Button>
              </div>
            </SectionCard>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">Active rules</h3>
              {(peakQuery.data?.results ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No busy hour rules yet</p>
              ) : (
                (peakQuery.data?.results ?? []).map((rule) => (
                  <div key={rule.id} className="rounded-xl border bg-white p-4">
                    <p className="font-semibold text-slate-900">{rule.name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {rule.days?.map((d) => d.slice(0, 3)).join(", ")} · {rule.start_time}–{rule.end_time}
                    </p>
                    <Badge className="mt-2 bg-orange-50 text-[#f05a28] hover:bg-orange-50">
                      +{formatRupee(rule.bonus_amount)} bonus
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="bonuses" className="mt-4 space-y-4">
            <SectionCard title="Create one-time bonus" description="Run a special bonus for a date range">
              <div className="grid gap-3">
                <div>
                  <Label>Bonus name</Label>
                  <Input
                    value={bonusDraft.name}
                    onChange={(e) => setBonusDraft((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Amount (₹)</Label>
                  <Input
                    type="number"
                    value={bonusDraft.bonus_amount}
                    onChange={(e) => setBonusDraft((p) => ({ ...p, bonus_amount: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Starts</Label>
                    <Input
                      type="datetime-local"
                      onChange={(e) => setBonusDraft((p) => ({ ...p, start_datetime: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label>Ends</Label>
                    <Input
                      type="datetime-local"
                      onChange={(e) => setBonusDraft((p) => ({ ...p, end_datetime: e.target.value }))}
                    />
                  </div>
                </div>
                <Button
                  className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={() => void createBonus.mutateAsync()}
                  disabled={createBonus.isPending}
                >
                  Create bonus
                </Button>
              </div>
            </SectionCard>

            {(bonusQuery.data ?? []).map((bonus) => (
              <div key={bonus.id} className="rounded-xl border bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{bonus.name}</p>
                  <Badge variant="secondary">+{formatRupee(bonus.bonus_amount)}</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {bonus.start_datetime} → {bonus.end_datetime}
                </p>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="goals" className="mt-4 space-y-4">
            <SectionCard title="Add delivery goal" description="Partners earn a bonus when they hit a target">
              <div className="grid gap-3">
                <div>
                  <Label>Goal name</Label>
                  <Input
                    value={milestoneDraft.name}
                    onChange={(e) => setMilestoneDraft((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Target (deliveries)</Label>
                    <Input
                      type="number"
                      value={milestoneDraft.target_count}
                      onChange={(e) => setMilestoneDraft((p) => ({ ...p, target_count: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <Label>Bonus (₹)</Label>
                    <Input
                      type="number"
                      value={milestoneDraft.bonus_amount}
                      onChange={(e) => setMilestoneDraft((p) => ({ ...p, bonus_amount: e.target.value }))}
                    />
                  </div>
                </div>
                <Button
                  className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={() => void createMilestone.mutateAsync()}
                  disabled={createMilestone.isPending}
                >
                  Add goal
                </Button>
              </div>
            </SectionCard>

            {(milestoneQuery.data ?? []).map((goal) => (
              <div key={goal.id} className="flex items-center justify-between rounded-xl border bg-white p-4">
                <div>
                  <p className="font-semibold text-slate-900">{goal.name}</p>
                  <p className="text-sm text-slate-500">
                    Complete {goal.target_count} · Bonus {formatRupee(goal.bonus_amount)}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-sm text-slate-600">
                  <Users className="h-4 w-4" />
                  {goal.agents_hit_today ?? 0} hit today
                </div>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="payouts" className="mt-4 space-y-4">
            {pendingPayouts.length > 0 ? (
              <Button
                className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                onClick={() =>
                  void adminDeliveryEarningsApi
                    .bulkApprovePayouts(pendingPayouts.map((p) => p.id))
                    .then(() => {
                      toast.success(`${pendingPayouts.length} payouts approved`);
                      void queryClient.invalidateQueries({ queryKey: ["admin-payouts"] });
                    })
                }
              >
                Approve all {pendingPayouts.length} pending
              </Button>
            ) : null}

            {(payoutsQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No payouts yet</p>
            ) : (
              (payoutsQuery.data ?? []).map((payout) => (
                <div key={payout.id} className="rounded-xl border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">Week {payout.week_start} – {payout.week_end}</p>
                      <p className="mt-1 text-sm text-slate-500">{payout.total_deliveries} deliveries</p>
                    </div>
                    <StatusPill label={payoutStatusLabel(payout.status)} tone={payoutStatusTone(payout.status)} />
                  </div>
                  <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-slate-500">Earned</p>
                      <p className="font-semibold">{formatRupee(payout.total_gross_earning)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Pay amount</p>
                      <p className="font-bold text-[#f05a28]">{formatRupee(payout.net_payout)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Cash owed</p>
                      <p className="font-semibold text-red-600">{formatRupee(payout.cod_outstanding)}</p>
                    </div>
                  </div>
                  {payout.status === "pending" ? (
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                        onClick={() =>
                          void adminDeliveryEarningsApi.approvePayout(payout.id).then(() => {
                            toast.success("Payout approved");
                            void queryClient.invalidateQueries({ queryKey: ["admin-payouts"] });
                          })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void adminDeliveryEarningsApi.holdPayout(payout.id, "Manual review").then(() => {
                            toast.success("Payout put on hold");
                            void queryClient.invalidateQueries({ queryKey: ["admin-payouts"] });
                          })
                        }
                      >
                        Hold
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="cash" className="mt-4 space-y-3">
            {(codQuery.data ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">
                No partners owe cash deposits
              </div>
            ) : (
              (codQuery.data ?? []).map((row) => (
                <div
                  key={row.agent_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{row.agent_name}</p>
                    <p className="text-sm text-slate-500">
                      {row.agent_phone} · {row.pending_orders} orders · {row.oldest_pending_days} days overdue
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-red-600">{formatRupee(row.cod_outstanding)}</span>
                    <Button
                      size="sm"
                      className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
                      onClick={() =>
                        void adminDeliveryEarningsApi.markAgentCodDeposited(row.agent_id).then(() => {
                          toast.success("Marked as deposited");
                          void queryClient.invalidateQueries({ queryKey: ["admin-cod-outstanding"] });
                        })
                      }
                    >
                      Mark deposited
                    </Button>
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminDeliveryEarnings;
