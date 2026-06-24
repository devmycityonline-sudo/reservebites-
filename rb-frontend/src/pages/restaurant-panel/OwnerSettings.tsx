import { useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import OwnerKioskSection from "@/components/restaurant-panel/OwnerKioskSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranchContext } from "@/hooks/useBranchContext";
import {
  getRestaurantSettings,
  type RestaurantSettings,
  updateRestaurantSettings,
} from "@/services/restaurantSettings";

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

type ServiceModeKey = (typeof SERVICE_MODES)[number]["key"];

const OwnerSettings = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Partial<RestaurantSettings>>({});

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
    mutationFn: (payload: Partial<RestaurantSettings>) =>
      updateRestaurantSettings(restaurantId!, payload),
    onSuccess: () => {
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
            <Input
              placeholder="Image URL"
              value={form.image ?? ""}
              onChange={(e) => setForm((prev) => ({ ...prev, image: e.target.value }))}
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
            <Input
              placeholder="Delivery Radius (km)"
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
            <Input
              placeholder="Minimum order"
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
        </section>

        {restaurantId && branchId ? (
          <OwnerKioskSection restaurantId={restaurantId} branchId={branchId} />
        ) : (
          <section className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
            Select a branch to manage kiosks.
          </section>
        )}

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Payout Details</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Bank account" defaultValue="XXXXXX1245" />
            <Input placeholder="IFSC" defaultValue="HDFC0000108" />
            <Input placeholder="UPI" defaultValue="spicegarden@upi" />
            <Input placeholder="PAN" defaultValue="AAAPL1234C" />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Notification Preferences</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              "New order push",
              "Kitchen delay alerts",
              "Reservation reminders",
              "Daily summary email",
            ].map((item) => (
              <label key={item} className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" defaultChecked /> {item}
              </label>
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
