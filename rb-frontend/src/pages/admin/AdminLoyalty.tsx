import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Gift, IndianRupee, Loader2, Plus, Power, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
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
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  loyaltyApi,
  type LoyaltyAdminSettings,
  type LoyaltyCampaign,
  type LoyaltyCustomerSummary,
  type LoyaltyExpirySettings,
  type LoyaltyProgramSettings,
  type LoyaltyRedemptionSettings,
  type LoyaltyTierConfig,
} from "@/services/loyaltyApi";

const emptyCampaign = (): Omit<LoyaltyCampaign, "id" | "created_at" | "updated_at"> => ({
  name: "",
  description: "",
  start_date: format(new Date(), "yyyy-MM-dd"),
  end_date: format(new Date(), "yyyy-MM-dd"),
  bonus_type: "multiplier",
  bonus_value: "1.5",
  eligibility_rule: "none",
  is_active: true,
});

const earnBaseOptions = [
  { value: "subtotal_excl_delivery_tax", label: "Subtotal excl. delivery & tax" },
  { value: "total_incl_delivery_tax", label: "Total incl. delivery & tax" },
] as const;

const AdminLoyalty = () => {
  const queryClient = useQueryClient();
  const [program, setProgram] = useState<LoyaltyProgramSettings | null>(null);
  const [tiers, setTiers] = useState<LoyaltyTierConfig[]>([]);
  const [redemption, setRedemption] = useState<LoyaltyRedemptionSettings | null>(null);
  const [expiry, setExpiry] = useState<LoyaltyExpirySettings | null>(null);
  const [metrics, setMetrics] = useState<LoyaltyAdminSettings["metrics"] | null>(null);
  const [auditLog, setAuditLog] = useState<LoyaltyAdminSettings["audit_log"]>([]);
  const [disableConfirmOpen, setDisableConfirmOpen] = useState(false);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<LoyaltyCustomerSummary[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<LoyaltyCustomerSummary | null>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [campaignDraft, setCampaignDraft] = useState(emptyCampaign());
  const [showCampaignForm, setShowCampaignForm] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-loyalty-settings"],
    queryFn: async () => {
      const { data: res } = await loyaltyApi.adminGetSettings();
      return res;
    },
    retry: 1,
  });

  useEffect(() => {
    if (!data) return;
    setProgram(data.program);
    setTiers(data.tiers);
    setRedemption(data.redemption);
    setExpiry(data.expiry);
    setMetrics(data.metrics);
    setAuditLog(data.audit_log);
  }, [data]);

  const { data: campaigns = [], refetch: refetchCampaigns } = useQuery({
    queryKey: ["admin-loyalty-campaigns"],
    queryFn: async () => (await loyaltyApi.adminListCampaigns()).data,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      loyaltyApi.adminUpdateSettings({
        program: program ?? undefined,
        tiers,
        redemption: redemption ?? undefined,
        expiry: expiry ?? undefined,
      }),
    onSuccess: (res) => {
      const saved = res.data;
      setProgram(saved.program);
      setTiers(saved.tiers);
      setRedemption(saved.redemption);
      setExpiry(saved.expiry);
      setMetrics(saved.metrics);
      setAuditLog(saved.audit_log);
      queryClient.setQueryData(["admin-loyalty-settings"], saved);
      toast.success("Loyalty settings saved");
    },
    onError: () => toast.error("Failed to save loyalty settings"),
  });

  const updateTier = (id: number, field: keyof LoyaltyTierConfig, value: string | number | boolean | string[]) => {
    setTiers((prev) => prev.map((tier) => (tier.id === id ? { ...tier, [field]: value } : tier)));
  };

  const perksToText = (perks: string[] | undefined) => (perks ?? []).join("\n");

  const textToPerks = (text: string) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

  const lookupCustomers = async () => {
    if (customerQuery.trim().length < 2) {
      toast.error("Enter at least 2 characters to search.");
      return;
    }
    setLookupLoading(true);
    try {
      const { data } = await loyaltyApi.adminLookupCustomers(customerQuery.trim());
      setCustomerResults(data.results);
      setSelectedCustomer(null);
    } catch {
      toast.error("Customer lookup failed.");
    } finally {
      setLookupLoading(false);
    }
  };

  const submitCustomerAdjustment = async () => {
    if (!selectedCustomer) return;
    const points_delta = Number(adjustAmount);
    if (!Number.isFinite(points_delta) || points_delta === 0) {
      toast.error("Enter a non-zero adjustment amount.");
      return;
    }
    if (!adjustReason.trim()) {
      toast.error("A reason is required.");
      return;
    }
    try {
      await loyaltyApi.adminCreateAdjustment({
        customer_id: selectedCustomer.id,
        points_delta,
        reason: adjustReason.trim(),
      });
      toast.success("Adjustment applied.");
      setAdjustAmount("");
      setAdjustReason("");
      const { data } = await loyaltyApi.adminCustomerDetail(selectedCustomer.id);
      setSelectedCustomer(data);
      void refetch();
    } catch {
      toast.error("Failed to apply adjustment.");
    }
  };

  const createCampaign = async () => {
    if (!campaignDraft.name.trim()) {
      toast.error("Campaign name is required.");
      return;
    }
    try {
      await loyaltyApi.adminCreateCampaign(campaignDraft);
      toast.success("Campaign created.");
      setCampaignDraft(emptyCampaign());
      setShowCampaignForm(false);
      void refetchCampaigns();
    } catch {
      toast.error("Failed to create campaign.");
    }
  };

  const toggleCampaign = async (campaign: LoyaltyCampaign) => {
    try {
      await loyaltyApi.adminUpdateCampaign(campaign.id, { is_active: !campaign.is_active });
      void refetchCampaigns();
    } catch {
      toast.error("Failed to update campaign.");
    }
  };

  const deleteCampaign = async (id: number) => {
    try {
      await loyaltyApi.adminDeleteCampaign(id);
      toast.success("Campaign deleted.");
      void refetchCampaigns();
    } catch {
      toast.error("Failed to delete campaign.");
    }
  };

  const handleProgramStatusChange = (checked: boolean) => {
    if (!program) return;
    if (!checked) {
      setDisableConfirmOpen(true);
      return;
    }
    setProgram({ ...program, is_enabled: true });
  };

  const confirmDisableProgram = () => {
    setProgram((prev) => (prev ? { ...prev, is_enabled: false } : prev));
    setDisableConfirmOpen(false);
  };

  if (isError) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-lg font-semibold text-destructive">Could not load loyalty settings</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "The API request failed."} Make sure the Django backend is running
            on port 8000, then try again.
          </p>
          <Button className="bg-orange-500 hover:bg-orange-600" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      </AdminPanelLayout>
    );
  }

  if (isLoading || !program || !redemption || !expiry || !metrics) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Loyalty Program Settings</h1>
            <p className="text-sm text-muted-foreground">
              All rates and limits are admin-managed. Changes apply to future earn/redeem events only.
            </p>
          </div>
          <Button
            className="bg-orange-500 hover:bg-orange-600"
            disabled={saveMutation.isPending}
            onClick={() => void saveMutation.mutateAsync()}
          >
            {saveMutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>

        <section
          className={cn(
            "rounded-2xl border-2 p-5 shadow-sm transition-colors",
            program.is_enabled
              ? "border-orange-200 bg-gradient-to-r from-orange-50 to-white"
              : "border-slate-300 bg-slate-50",
          )}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                  program.is_enabled ? "bg-orange-500 text-white" : "bg-slate-400 text-white",
                )}
              >
                <Power className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold">Loyalty program status</h2>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide",
                      program.is_enabled
                        ? "bg-green-100 text-green-800"
                        : "bg-slate-200 text-slate-700",
                    )}
                  >
                    {program.is_enabled ? "Active" : "Paused"}
                  </span>
                </div>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  {program.is_enabled
                    ? "Customers can earn and redeem points according to the rules below."
                    : "Earning and redemption are paused platform-wide. Existing balances, tiers, and transaction history are preserved."}
                </p>
                {!program.is_enabled ? (
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    While OFF: no new points are earned and checkout redemption is disabled. Customer balances and tier
                    status are not deleted.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-3 sm:shrink-0">
              <span className="text-sm font-semibold">{program.is_enabled ? "On" : "Off"}</span>
              <Switch
                checked={program.is_enabled}
                onCheckedChange={handleProgramStatusChange}
                className="h-7 w-12 data-[state=checked]:bg-orange-500"
              />
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <MetricCard
            icon={Users}
            label="Active loyalty members"
            value={metrics.active_members.toLocaleString()}
          />
          <MetricCard
            icon={Gift}
            label="Points outstanding"
            value={metrics.total_points_outstanding.toLocaleString()}
          />
          <MetricCard
            icon={IndianRupee}
            label="₹ liability"
            value={`₹${parseFloat(metrics.liability_inr).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
            hint="Outstanding points × point value"
          />
        </section>

        {metrics.tier_cohorts?.length ? (
          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-1 text-lg font-bold">Tier cohorts</h2>
            <p className="mb-4 text-sm text-muted-foreground">Active members and outstanding points by tier</p>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2">Tier</th>
                    <th className="px-2 py-2">Active members</th>
                    <th className="px-2 py-2">Points outstanding</th>
                    <th className="px-2 py-2">₹ liability</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.tier_cohorts.map((cohort) => (
                    <tr key={cohort.tier} className="border-b last:border-b-0">
                      <td className="px-2 py-2 font-medium">{cohort.tier_label}</td>
                      <td className="px-2 py-2">{cohort.active_members.toLocaleString()}</td>
                      <td className="px-2 py-2">{cohort.total_points_outstanding.toLocaleString()}</td>
                      <td className="px-2 py-2">
                        ₹{parseFloat(cohort.liability_inr).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-4">
            <h2 className="text-lg font-bold">Program</h2>
            <p className="text-sm text-muted-foreground">Earn rate and eligibility rules</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Currency per 1 base point (₹)">
              <Input
                value={program.points_per_currency_unit}
                onChange={(e) => setProgram({ ...program, points_per_currency_unit: e.target.value })}
              />
            </Field>
            <Field label="Minimum order value to earn (₹)">
              <Input
                value={program.minimum_order_value_to_earn}
                onChange={(e) => setProgram({ ...program, minimum_order_value_to_earn: e.target.value })}
              />
            </Field>
            <Field label="Earn base">
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={program.earn_base}
                onChange={(e) =>
                  setProgram({
                    ...program,
                    earn_base: e.target.value as LoyaltyProgramSettings["earn_base"],
                  })
                }
              >
                {earnBaseOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Max points per order (0 = no cap)">
              <Input
                type="number"
                min={0}
                value={program.max_points_per_order}
                onChange={(e) =>
                  setProgram({ ...program, max_points_per_order: Number(e.target.value) || 0 })
                }
              />
            </Field>
            <Field label="Max points per day, rolling 24h (0 = no cap)">
              <Input
                type="number"
                min={0}
                value={program.max_points_per_day}
                onChange={(e) =>
                  setProgram({ ...program, max_points_per_day: Number(e.target.value) || 0 })
                }
              />
            </Field>
            <Field label="Birthday bonus points (0 = disabled)">
              <Input
                type="number"
                min={0}
                value={program.birthday_bonus_points}
                onChange={(e) =>
                  setProgram({ ...program, birthday_bonus_points: Number(e.target.value) || 0 })
                }
              />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-1 text-lg font-bold">Tiers</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Based on lifetime points earned. Redeeming points never lowers tier.
          </p>
          <div className="space-y-4">
            {tiers.map((tier) => (
              <div key={tier.id} className="space-y-3 rounded-xl border p-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <Field label="Tier name">
                    <Input
                      value={tier.tier_name}
                      onChange={(e) => updateTier(tier.id, "tier_name", e.target.value)}
                    />
                  </Field>
                  <Field label="Multiplier">
                    <Input
                      value={tier.multiplier}
                      onChange={(e) => updateTier(tier.id, "multiplier", e.target.value)}
                    />
                  </Field>
                  <Field label="Lifetime threshold">
                    <Input
                      type="number"
                      disabled={tier.tier === "bronze"}
                      value={tier.lifetime_points_threshold}
                      onChange={(e) => updateTier(tier.id, "lifetime_points_threshold", Number(e.target.value))}
                    />
                  </Field>
                  <div className="flex items-end">
                    <p className="text-xs text-muted-foreground">
                      {tier.tier === "bronze" ? "Floor tier (threshold locked at 0)" : tier.tier}
                    </p>
                  </div>
                </div>
                <Field label="Perks (one per line, shown to customers)">
                  <textarea
                    className="min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={perksToText(tier.perks)}
                    onChange={(e) => updateTier(tier.id, "perks", textToPerks(e.target.value))}
                  />
                </Field>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Campaigns</h2>
              <p className="text-sm text-muted-foreground">
                Single highest campaign wins — no compounding. Applied after tier multiplier, before caps.
              </p>
            </div>
            <Button variant="outline" onClick={() => setShowCampaignForm((v) => !v)}>
              <Plus className="mr-1 h-4 w-4" />
              New campaign
            </Button>
          </div>

          {showCampaignForm ? (
            <div className="mb-4 grid gap-3 rounded-xl border border-dashed p-4 md:grid-cols-2">
              <Field label="Name">
                <Input
                  value={campaignDraft.name}
                  onChange={(e) => setCampaignDraft({ ...campaignDraft, name: e.target.value })}
                />
              </Field>
              <Field label="Bonus type">
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={campaignDraft.bonus_type}
                  onChange={(e) =>
                    setCampaignDraft({
                      ...campaignDraft,
                      bonus_type: e.target.value as LoyaltyCampaign["bonus_type"],
                    })
                  }
                >
                  <option value="multiplier">Multiplier (base × tier × bonus)</option>
                  <option value="fixed_bonus">Fixed bonus (tiered + fixed)</option>
                </select>
              </Field>
              <Field label="Bonus value">
                <Input
                  value={campaignDraft.bonus_value}
                  onChange={(e) => setCampaignDraft({ ...campaignDraft, bonus_value: e.target.value })}
                />
              </Field>
              <Field label="Eligibility">
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={campaignDraft.eligibility_rule}
                  onChange={(e) =>
                    setCampaignDraft({
                      ...campaignDraft,
                      eligibility_rule: e.target.value as LoyaltyCampaign["eligibility_rule"],
                    })
                  }
                >
                  <option value="none">All customers</option>
                  <option value="first_completed_order">First completed order only</option>
                </select>
              </Field>
              <Field label="Start date">
                <Input
                  type="date"
                  value={campaignDraft.start_date}
                  onChange={(e) => setCampaignDraft({ ...campaignDraft, start_date: e.target.value })}
                />
              </Field>
              <Field label="End date">
                <Input
                  type="date"
                  value={campaignDraft.end_date}
                  onChange={(e) => setCampaignDraft({ ...campaignDraft, end_date: e.target.value })}
                />
              </Field>
              <div className="md:col-span-2">
                <Button className="bg-orange-500 hover:bg-orange-600" onClick={() => void createCampaign()}>
                  Create campaign
                </Button>
              </div>
            </div>
          ) : null}

          {campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">No campaigns yet.</p>
          ) : (
            <div className="space-y-2">
              {campaigns.map((campaign) => (
                <div
                  key={campaign.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {campaign.name}{" "}
                      <span className={campaign.is_active ? "text-green-600" : "text-muted-foreground"}>
                        ({campaign.is_active ? "active" : "paused"})
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      {campaign.bonus_type === "multiplier" ? `${campaign.bonus_value}×` : `+${campaign.bonus_value} pts`}{" "}
                      · {campaign.eligibility_rule.replace(/_/g, " ")} · {campaign.start_date} → {campaign.end_date}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => void toggleCampaign(campaign)}>
                      {campaign.is_active ? "Pause" : "Activate"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void deleteCampaign(campaign.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-1 text-lg font-bold">Customer lookup &amp; adjustment</h2>
          <p className="mb-4 text-sm text-muted-foreground">Fallback search when adjusting points outside Users</p>
          <div className="mb-4 flex flex-wrap gap-2">
            <Input
              placeholder="Email, phone, or name"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
              className="max-w-sm"
            />
            <Button variant="outline" disabled={lookupLoading} onClick={() => void lookupCustomers()}>
              {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span className="ml-2">Search</span>
            </Button>
          </div>

          {customerResults.length > 0 ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {customerResults.map((customer) => (
                <Button
                  key={customer.id}
                  size="sm"
                  variant={selectedCustomer?.id === customer.id ? "default" : "outline"}
                  className={selectedCustomer?.id === customer.id ? "bg-orange-500 hover:bg-orange-600" : ""}
                  onClick={() => setSelectedCustomer(customer)}
                >
                  {customer.name} · {customer.points_balance} pts
                </Button>
              ))}
            </div>
          ) : null}

          {selectedCustomer ? (
            <div className="rounded-xl border p-4">
              <p className="font-semibold">{selectedCustomer.name}</p>
              <p className="text-sm text-muted-foreground">
                {selectedCustomer.email || selectedCustomer.phone} · {selectedCustomer.tier_label} ·{" "}
                {selectedCustomer.points_balance.toLocaleString()} pts balance ·{" "}
                {selectedCustomer.lifetime_points_earned.toLocaleString()} lifetime
              </p>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                <Input
                  type="number"
                  placeholder="Amount (+ credit, − debit)"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                />
                <Input
                  placeholder="Reason (required)"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                />
              </div>
              <Button
                className="mt-3 bg-orange-500 hover:bg-orange-600"
                onClick={() => void submitCustomerAdjustment()}
              >
                Apply adjustment
              </Button>
            </div>
          ) : null}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-lg font-bold">Redemption</h2>
            <div className="grid gap-3">
              <Field label="Point value (₹)">
                <Input
                  value={redemption.point_value_inr}
                  onChange={(e) => setRedemption({ ...redemption, point_value_inr: e.target.value })}
                />
              </Field>
              <Field label="Minimum redeem points">
                <Input
                  type="number"
                  value={redemption.min_redeem_points}
                  onChange={(e) => setRedemption({ ...redemption, min_redeem_points: Number(e.target.value) })}
                />
              </Field>
              <Field label="Redeem increment">
                <Input
                  type="number"
                  value={redemption.redeem_increment}
                  onChange={(e) => setRedemption({ ...redemption, redeem_increment: Number(e.target.value) })}
                />
              </Field>
              <Field label="Max % of order payable (0.5 = 50%)">
                <Input
                  value={redemption.max_redeem_percent_of_order}
                  onChange={(e) => setRedemption({ ...redemption, max_redeem_percent_of_order: e.target.value })}
                />
              </Field>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-lg font-bold">Expiry</h2>
            <div className="grid gap-3">
              <Field label="Duration">
                <Input
                  type="number"
                  value={expiry.expiry_duration}
                  onChange={(e) => setExpiry({ ...expiry, expiry_duration: Number(e.target.value) })}
                />
              </Field>
              <Field label="Unit">
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={expiry.expiry_unit}
                  onChange={(e) =>
                    setExpiry({ ...expiry, expiry_unit: e.target.value as LoyaltyExpirySettings["expiry_unit"] })
                  }
                >
                  <option value="days">Days</option>
                  <option value="months">Months</option>
                </select>
              </Field>
              <Field label="Warning days before expiry">
                <Input
                  type="number"
                  value={expiry.expiry_warning_days}
                  onChange={(e) => setExpiry({ ...expiry, expiry_warning_days: Number(e.target.value) })}
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">Audit log</h2>
          {auditLog.length === 0 ? (
            <p className="text-sm text-muted-foreground">No setting changes recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2">When</th>
                    <th className="px-2 py-2">Admin</th>
                    <th className="px-2 py-2">Section</th>
                    <th className="px-2 py-2">Field</th>
                    <th className="px-2 py-2">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLog.map((entry) => (
                    <tr key={entry.id} className="border-b last:border-b-0">
                      <td className="px-2 py-2 whitespace-nowrap">
                        {format(new Date(entry.created_at), "MMM d, h:mm a")}
                      </td>
                      <td className="px-2 py-2">{entry.admin_name}</td>
                      <td className="px-2 py-2 capitalize">{entry.section}</td>
                      <td className="px-2 py-2">{entry.field_name}</td>
                      <td className="px-2 py-2">
                        <span className="text-muted-foreground line-through">{entry.old_value || "—"}</span>
                        <span className="mx-1">→</span>
                        <span className="font-medium">{entry.new_value}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <AlertDialog open={disableConfirmOpen} onOpenChange={setDisableConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pause loyalty program?</AlertDialogTitle>
            <AlertDialogDescription>
              Customers won&apos;t be able to earn or redeem points until this is turned back on. Existing balances,
              tiers, and history will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep active</AlertDialogCancel>
            <AlertDialogAction
              className="bg-orange-500 hover:bg-orange-600"
              onClick={confirmDisableProgram}
            >
              Pause program
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminPanelLayout>
  );
};

const MetricCard = ({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  hint?: string;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm">
    <div className="mb-2 flex items-center gap-2 text-muted-foreground">
      <Icon className="h-4 w-4" />
      <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
    </div>
    <p className="text-2xl font-bold">{value}</p>
    {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
  </div>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
    {children}
  </label>
);

export default AdminLoyalty;
