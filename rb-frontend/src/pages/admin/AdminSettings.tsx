import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandCoins, IndianRupee, Loader2, Monitor, Percent, Settings2, Sparkles, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { adminPlatformApi, type PlatformSettings } from "@/services/adminPlatformService";
import {
  deviceProvisioningApi,
  type DevicePricingConfig,
} from "@/services/deviceProvisioningApi";

const SettingRow = ({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <div className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <p className="text-sm font-semibold text-slate-800">{label}</p>
      {description ? <p className="text-xs text-slate-500">{description}</p> : null}
    </div>
    <div className="sm:min-w-[180px]">{children}</div>
  </div>
);

const SectionCard = ({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-3">
      {Icon ? (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50">
          <Icon className="h-4 w-4 text-orange-600" />
        </div>
      ) : null}
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
      </div>
    </div>
    <div className="space-y-3">{children}</div>
  </section>
);

const AdminSettings = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Partial<PlatformSettings>>({});
  const [devicePricing, setDevicePricing] = useState<Partial<DevicePricingConfig>>({});

  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const { data: res } = await adminPlatformApi.settings();
      return res;
    },
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const devicePricingQuery = useQuery({
    queryKey: ["admin-device-pricing"],
    queryFn: () => deviceProvisioningApi.getAdminPricing(),
  });

  useEffect(() => {
    if (devicePricingQuery.data) setDevicePricing(devicePricingQuery.data);
  }, [devicePricingQuery.data]);

  const isDirty = useMemo(() => {
    if (!data) return false;
    const keys: (keyof PlatformSettings)[] = [
      "commission_delivery",
      "commission_dine_in",
      "commission_takeaway",
      "commission_drive_through",
      "default_delivery_fee",
      "min_order_amount",
      "gst_percent",
      "feature_flag_drive_through",
      "feature_flag_dine_in",
      "feature_flag_takeaway",
    ];
    return keys.some((key) => form[key] !== data[key]);
  }, [data, form]);

  const isDevicePricingDirty = useMemo(() => {
    if (!devicePricingQuery.data) return false;
    const keys: (keyof DevicePricingConfig)[] = [
      "per_outlet_price",
      "kiosk_addon_price",
      "pos_addon_price",
      "kds_addon_price",
    ];
    return keys.some((key) => devicePricing[key] !== devicePricingQuery.data?.[key]);
  }, [devicePricing, devicePricingQuery.data]);

  const devicePricingPayload = useMemo(
    () => ({
      per_outlet_price: devicePricing.per_outlet_price,
      kiosk_addon_price: devicePricing.kiosk_addon_price,
      pos_addon_price: devicePricing.pos_addon_price,
      kds_addon_price: devicePricing.kds_addon_price,
    }),
    [devicePricing],
  );

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<PlatformSettings>) => adminPlatformApi.updateSettings(payload),
    onSuccess: (res) => {
      setForm(res.data);
      queryClient.setQueryData(["admin-settings"], res.data);
      toast.success("Platform settings saved");
    },
    onError: () => toast.error("Failed to save settings"),
  });

  const saveDevicePricingMutation = useMutation({
    mutationFn: (payload: Partial<DevicePricingConfig>) =>
      deviceProvisioningApi.saveAdminPricing(payload),
    onSuccess: (res) => {
      setDevicePricing(res);
      queryClient.setQueryData(["admin-device-pricing"], res);
      queryClient.invalidateQueries({ queryKey: ["admin-device-allocations"] });
      queryClient.invalidateQueries({ queryKey: ["device-pricing"] });
      toast.success("Device pricing saved");
    },
    onError: () => toast.error("Failed to save device pricing"),
  });

  const update = (key: keyof PlatformSettings, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateDevicePricing = (key: keyof DevicePricingConfig, value: string) => {
    setDevicePricing((prev) => ({ ...prev, [key]: value }));
  };

  const lastUpdated = data?.updated_at
    ? format(parseISO(data.updated_at), "dd MMM yyyy, h:mm a")
    : null;

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (isError || !data) {
    return (
      <AdminPanelLayout>
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">
          Unable to load platform settings. Please refresh and try again.
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Platform</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Settings</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Commission rates, default fees, tax, and global service toggles used across restaurants.
            </p>
          </div>
          {lastUpdated ? (
            <p className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs text-slate-500">
              Last updated {lastUpdated}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <SectionCard
            title="Commission rates"
            description="Percentage charged per completed order by service type."
            icon={Percent}
          >
            <SettingRow label="Delivery" description="Applied to delivery orders">
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className="rounded-xl pr-8"
                  value={form.commission_delivery ?? ""}
                  onChange={(e) => update("commission_delivery", e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
              </div>
            </SettingRow>
            <SettingRow label="Dine-in" description="Applied to dine-in orders">
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className="rounded-xl pr-8"
                  value={form.commission_dine_in ?? ""}
                  onChange={(e) => update("commission_dine_in", e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
              </div>
            </SettingRow>
            <SettingRow label="Takeaway" description="Applied to pickup / takeaway orders">
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className="rounded-xl pr-8"
                  value={form.commission_takeaway ?? ""}
                  onChange={(e) => update("commission_takeaway", e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
              </div>
            </SettingRow>
            <SettingRow label="Drive-through" description="Applied to drive-through orders">
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className="rounded-xl pr-8"
                  value={form.commission_drive_through ?? ""}
                  onChange={(e) => update("commission_drive_through", e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
              </div>
            </SettingRow>
          </SectionCard>

          <div className="space-y-4">
            <SectionCard
              title="Fees & minimums"
              description="Platform defaults for delivery fee and cart minimum."
              icon={IndianRupee}
            >
              <SettingRow label="Default delivery fee" description="Fallback when branch fee is not set">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    className="rounded-xl pl-7"
                    value={form.default_delivery_fee ?? ""}
                    onChange={(e) => update("default_delivery_fee", e.target.value)}
                  />
                </div>
              </SettingRow>
              <SettingRow label="Minimum order amount" description="Minimum cart value for checkout">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    className="rounded-xl pl-7"
                    value={form.min_order_amount ?? ""}
                    onChange={(e) => update("min_order_amount", e.target.value)}
                  />
                </div>
              </SettingRow>
            </SectionCard>

            <SectionCard title="Tax" description="GST applied on platform calculations." icon={HandCoins}>
              <SettingRow label="GST rate">
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    className="rounded-xl pr-8"
                    value={form.gst_percent ?? ""}
                    onChange={(e) => update("gst_percent", e.target.value)}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
                </div>
              </SettingRow>
            </SectionCard>
          </div>
        </div>

        <SectionCard
          title="Global service toggles"
          description="Disable a service type platform-wide when rolling out or during maintenance."
          icon={Sparkles}
        >
          <SettingRow
            label="Drive-through"
            description="Allow restaurants to accept drive-through orders"
          >
            <Switch
              checked={Boolean(form.feature_flag_drive_through)}
              onCheckedChange={(v) => update("feature_flag_drive_through", v)}
            />
          </SettingRow>
          <SettingRow label="Dine-in" description="Allow dine-in ordering across the platform">
            <Switch
              checked={Boolean(form.feature_flag_dine_in)}
              onCheckedChange={(v) => update("feature_flag_dine_in", v)}
            />
          </SettingRow>
          <SettingRow label="Takeaway" description="Allow takeaway / pickup orders">
            <Switch
              checked={Boolean(form.feature_flag_takeaway)}
              onCheckedChange={(v) => update("feature_flag_takeaway", v)}
            />
          </SettingRow>
        </SectionCard>

        <SectionCard
          title="Outlet device pricing (SaaS)"
          description="Every branch pays a flat per-outlet fee (includes 1 kiosk + 1 POS + 1 KDS). Extra units beyond the first of each type use add-on prices."
          icon={Monitor}
        >
          {!devicePricingQuery.data?.is_configured ? (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <span className="font-semibold">Pricing not configured</span> — all costs showing ₹0 until
                you set prices and save.
              </p>
            </div>
          ) : null}

          <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
            <Label htmlFor="per_outlet_price" className="text-sm font-bold text-slate-900">
              Per-outlet price
            </Label>
            <p className="mt-0.5 text-xs text-slate-500">
              Flat monthly fee per branch/outlet — covers 1 kiosk, 1 POS, and 1 KDS.
            </p>
            <div className="relative mt-3 max-w-xs">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                ₹
              </span>
              <Input
                id="per_outlet_price"
                type="number"
                min={0}
                step={1}
                className="rounded-xl border-orange-200 bg-white pl-8 text-lg font-semibold"
                value={devicePricing.per_outlet_price ?? ""}
                onChange={(e) => updateDevicePricing("per_outlet_price", e.target.value)}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                / month
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div>
              <p className="text-sm font-bold text-slate-900">Extra device pricing</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Charged per additional unit beyond the first kiosk, POS, or KDS at each branch.
              </p>
            </div>
            {(
              [
                ["kiosk_addon_price", "Extra kiosk", "cost per unit beyond the first kiosk per branch"],
                ["pos_addon_price", "Extra POS", "cost per unit beyond the first POS per branch"],
                ["kds_addon_price", "Extra KDS", "cost per unit beyond the first KDS per branch"],
              ] as const
            ).map(([key, label, description]) => (
              <SettingRow key={key} label={label} description={description}>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    ₹
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    className="rounded-xl pl-7 pr-14"
                    value={devicePricing[key] ?? ""}
                    onChange={(e) => updateDevicePricing(key, e.target.value)}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    / mo
                  </span>
                </div>
              </SettingRow>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <Button
              className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
              disabled={!isDevicePricingDirty || saveDevicePricingMutation.isPending}
              onClick={() => saveDevicePricingMutation.mutate(devicePricingPayload)}
            >
              {saveDevicePricingMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save device pricing"
              )}
            </Button>
          </div>
        </SectionCard>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Settings2 className="h-4 w-4 text-orange-500" />
            {isDirty ? "You have unsaved changes" : "All changes saved"}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              disabled={!isDirty || saveMutation.isPending}
              onClick={() => setForm(data)}
            >
              Reset
            </Button>
            <Button
              className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
              disabled={!isDirty || saveMutation.isPending}
              onClick={() => saveMutation.mutate(form)}
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save settings"
              )}
            </Button>
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSettings;
