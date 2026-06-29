import { useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import OwnerKioskSection from "@/components/restaurant-panel/OwnerKioskSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useBranchContext } from "@/hooks/useBranchContext";
import {
  getRestaurantSettings,
  type NotificationPreferences,
  type PayoutDetails,
  type RestaurantSettings,
  updateRestaurantSettings,
  uploadRestaurantSettingsImage,
} from "@/services/restaurantSettings";
import { branchSettingsApi } from "@/services/branchSettingsApi";

const DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
] as const;

const SERVICE_MODES = [
  { key: "delivery", label: "Delivery" },
  { key: "dine_in", label: "Dine-in" },
  { key: "takeaway", label: "Takeaway" },
  { key: "drive_through", label: "Drive-through" },
] as const;

const NOTIFICATION_OPTIONS: { key: keyof NotificationPreferences; label: string }[] = [
  { key: "new_order_push", label: "New order push" },
  { key: "kitchen_delay_alerts", label: "Kitchen delay alerts" },
  { key: "reservation_reminders", label: "Reservation reminders" },
  { key: "daily_summary_email", label: "Daily summary email" },
];

type ServiceModeKey = (typeof SERVICE_MODES)[number]["key"];

type SettingsForm = Partial<RestaurantSettings> & {
  payout_details?: Partial<PayoutDetails>;
  notification_preferences?: Partial<NotificationPreferences>;
};

function BranchDeliveryFeeField({
  restaurantId,
  branchId,
}: {
  restaurantId: number;
  branchId: number;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['branch-settings', restaurantId, branchId],
    queryFn: () => branchSettingsApi.get(restaurantId, branchId),
  });
  const [fee, setFee] = useState('');

  useEffect(() => {
    if (data?.delivery_fee != null) {
      setFee(String(data.delivery_fee));
    }
  }, [data?.delivery_fee]);

  const saveMutation = useMutation({
    mutationFn: () => branchSettingsApi.update(restaurantId, branchId, { delivery_fee: fee }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['branch-settings', restaurantId, branchId] });
      toast.success('Delivery fee saved');
    },
    onError: () => toast.error('Failed to save delivery fee'),
  });

  if (isLoading) {
    return <Loader2 className="h-5 w-5 animate-spin text-orange-500" />;
  }

  return (
    <div className="max-w-xs space-y-2">
      <Label htmlFor="branch-delivery-fee">Delivery Fee (₹)</Label>
      <Input
        id="branch-delivery-fee"
        type="number"
        min={0}
        step={0.5}
        value={fee}
        onChange={(e) => setFee(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        Applied to all delivery orders for this branch
      </p>
      <Button
        type="button"
        variant="outline"
        className="rounded-xl"
        disabled={saveMutation.isPending || fee === ''}
        onClick={() => saveMutation.mutate()}
      >
        {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Save delivery fee
      </Button>
    </div>
  );
}

const OwnerSettings = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SettingsForm>({});
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["restaurant-settings", restaurantId],
    queryFn: () => getRestaurantSettings(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const settings = data?.data?.data;

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  const mutation = useMutation({
    mutationFn: async (payload: SettingsForm) => {
      const payout = payload.payout_details;
      const payoutPayload = payout
        ? {
            bank_account_number: payout.bank_account_number,
            ifsc_code: payout.ifsc_code,
            account_holder_name: payout.account_holder_name,
            pan_number: payout.pan_number,
            bank_name: payout.bank_name,
          }
        : undefined;

      let imageUrl = payload.image;
      if (logoFile && restaurantId) {
        const uploaded = await uploadRestaurantSettingsImage(restaurantId, logoFile);
        imageUrl = uploaded.url;
      }

      return updateRestaurantSettings(restaurantId!, {
        ...payload,
        image: imageUrl,
        payout_details: payoutPayload,
      });
    },
    onSuccess: () => {
      setLogoFile(null);
      void queryClient.invalidateQueries({ queryKey: ["restaurant-settings", restaurantId] });
      toast.success("Settings saved successfully");
    },
    onError: () => toast.error("Failed to save settings"),
  });

  const updateOperatingHours = (
    day: string,
    field: "open" | "close" | "is_open",
    value: string | boolean,
  ) => {
    setForm((prev) => ({
      ...prev,
      operating_hours: {
        ...prev.operating_hours,
        [day]: {
          ...prev.operating_hours?.[day],
          open: prev.operating_hours?.[day]?.open ?? "10:00",
          close: prev.operating_hours?.[day]?.close ?? "23:00",
          is_open: prev.operating_hours?.[day]?.is_open ?? true,
          [field]: value,
        },
      },
    }));
  };

  const updateServiceMode = (key: ServiceModeKey, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      service_modes: {
        delivery: prev.service_modes?.delivery ?? false,
        dine_in: prev.service_modes?.dine_in ?? false,
        takeaway: prev.service_modes?.takeaway ?? false,
        drive_through: prev.service_modes?.drive_through ?? false,
        [key]: checked,
      },
    }));
  };

  const updatePayout = (field: keyof PayoutDetails, value: string) => {
    setForm((prev) => ({
      ...prev,
      payout_details: {
        bank_account_number_masked: prev.payout_details?.bank_account_number_masked ?? "",
        bank_account_number: prev.payout_details?.bank_account_number ?? "",
        ifsc_code: prev.payout_details?.ifsc_code ?? "",
        account_holder_name: prev.payout_details?.account_holder_name ?? "",
        pan_number: prev.payout_details?.pan_number ?? "",
        bank_name: prev.payout_details?.bank_name ?? "",
        [field]: value,
      },
    }));
  };

  const updateNotification = (key: keyof NotificationPreferences, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      notification_preferences: {
        new_order_push: prev.notification_preferences?.new_order_push ?? true,
        kitchen_delay_alerts: prev.notification_preferences?.kitchen_delay_alerts ?? true,
        reservation_reminders: prev.notification_preferences?.reservation_reminders ?? true,
        daily_summary_email: prev.notification_preferences?.daily_summary_email ?? false,
        [key]: checked,
      },
    }));
  };

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a restaurant to manage settings.
        </div>
      </OwnerPanelLayout>
    );
  }

  if (isLoading) {
    return (
      <OwnerPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </OwnerPanelLayout>
    );
  }

  if (isError || !settings) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-800">
          Failed to load settings. Please try again.
        </div>
      </OwnerPanelLayout>
    );
  }

  const payout = form.payout_details ?? settings.payout_details;
  const notifications = form.notification_preferences ?? settings.notification_preferences;

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Settings</h1>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Restaurant Profile</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              placeholder="Restaurant name"
              value={form.name ?? ""}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
            <Input
              placeholder="Cuisine"
              value={form.cuisine_type ?? ""}
              onChange={(e) => setForm((prev) => ({ ...prev, cuisine_type: e.target.value }))}
            />
            <Input
              placeholder="Address"
              value={form.address ?? ""}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
            />
          </div>
          <div className="mt-3">
            <UploadDropzone
              label="Restaurant logo"
              value={logoFile}
              existingUrl={form.image}
              onChange={setLogoFile}
            />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Operating Hours</h2>
          <div className="space-y-2">
            {DAYS.map(({ key, label }) => {
              const dayHours = form.operating_hours?.[key];
              return (
                <div key={key} className="grid items-center gap-2 sm:grid-cols-[70px_1fr_1fr_120px]">
                  <p className="text-sm font-semibold">{label}</p>
                  <Input
                    value={dayHours?.open ?? "10:00"}
                    onChange={(e) => updateOperatingHours(key, "open", e.target.value)}
                    disabled={!dayHours?.is_open}
                  />
                  <Input
                    value={dayHours?.close ?? "23:00"}
                    onChange={(e) => updateOperatingHours(key, "close", e.target.value)}
                    disabled={!dayHours?.is_open}
                  />
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={dayHours?.is_open ?? true}
                      onChange={(e) => updateOperatingHours(key, "is_open", e.target.checked)}
                    />
                    Open
                  </label>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Service Modes</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {SERVICE_MODES.map(({ key, label }) => (
              <label
                key={key}
                className="inline-flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"
              >
                <input
                  type="checkbox"
                  checked={form.service_modes?.[key] ?? false}
                  onChange={(e) => updateServiceMode(key, e.target.checked)}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <Label>Delivery radius (km)</Label>
              <Input
                type="number"
                min={0}
                value={form.delivery_radius_km ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    delivery_radius_km: e.target.value === "" ? null : Number(e.target.value),
                  }))
                }
              />
            </div>
            <div>
              <Label>Minimum order amount (₹)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.minimum_order_amount ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    minimum_order_amount: e.target.value === "" ? 0 : e.target.value,
                  }))
                }
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Reservations</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <Label>Max party size</Label>
              <Input
                type="number"
                min={1}
                value={form.max_party_size ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    max_party_size: Number(e.target.value) || 1,
                  }))
                }
              />
            </div>
            <div>
              <Label>Advance booking window (days)</Label>
              <Input
                type="number"
                min={0}
                value={form.advance_booking_days ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    advance_booking_days: Number(e.target.value) || 0,
                  }))
                }
              />
            </div>
          </div>
        </section>

        {restaurantId && branchId ? (
          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-1 text-lg font-bold">Branch Delivery Settings</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Applied to all delivery orders for the selected branch.
            </p>
            <BranchDeliveryFeeField restaurantId={restaurantId} branchId={branchId} />
          </section>
        ) : null}

        {restaurantId && branchId ? (
          <OwnerKioskSection restaurantId={restaurantId} branchId={branchId} />
        ) : (
          <section className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
            Select a branch to manage kiosks.
          </section>
        )}

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Payout Details</h2>
          {payout.bank_account_number_masked ? (
            <p className="mb-3 text-xs text-muted-foreground">
              On file: {payout.bank_account_number_masked}
            </p>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <Label>Bank account number</Label>
              <Input
                placeholder="Account number"
                value={payout.bank_account_number ?? ""}
                onChange={(e) => updatePayout("bank_account_number", e.target.value)}
              />
            </div>
            <div>
              <Label>IFSC</Label>
              <Input
                placeholder="IFSC code"
                value={payout.ifsc_code ?? ""}
                onChange={(e) => updatePayout("ifsc_code", e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <Label>Account holder name</Label>
              <Input
                placeholder="Account holder"
                value={payout.account_holder_name ?? ""}
                onChange={(e) => updatePayout("account_holder_name", e.target.value)}
              />
            </div>
            <div>
              <Label>PAN</Label>
              <Input
                placeholder="PAN number"
                value={payout.pan_number ?? ""}
                onChange={(e) => updatePayout("pan_number", e.target.value.toUpperCase())}
              />
            </div>
            <div className="md:col-span-2">
              <Label>Bank name</Label>
              <Input
                placeholder="Bank name"
                value={payout.bank_name ?? ""}
                onChange={(e) => updatePayout("bank_name", e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Notification Preferences</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {NOTIFICATION_OPTIONS.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between rounded-xl border px-3 py-2">
                <span className="text-sm font-medium">{label}</span>
                <Switch
                  checked={notifications[key] ?? false}
                  onCheckedChange={(checked) => updateNotification(key, checked)}
                />
              </div>
            ))}
          </div>
        </section>

        <Button
          className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(form)}
        >
          {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save Settings
        </Button>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerSettings;
