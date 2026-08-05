import { useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import OwnerKioskSection from "@/components/restaurant-panel/OwnerKioskSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useBranchContext } from "@/hooks/useBranchContext";
import { mapsLinkForCoords } from "@/lib/olaMaps";
import { getCurrentPositionCoords, looksLikeDuplicatedLatitude } from "@/lib/walkinProximity";
import {
  getBranches,
  updateBranch,
} from "@/services/restaurantService";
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

type ServiceModeKey = (typeof SERVICE_MODES)[number]["key"];

const SERVICE_MODE_HINTS: Record<ServiceModeKey, string> = {
  delivery: "Show on Delivery listings and accept delivery orders",
  dine_in: "Show on Dine-in listings and accept table bookings",
  takeaway: "Show on Takeaway listings and accept pickup orders",
  drive_through: "Show on Drive-through listings and accept drive-through orders",
};

const NOTIFICATION_OPTIONS: { key: keyof NotificationPreferences; label: string }[] = [
  { key: "new_order_push", label: "New order push" },
  { key: "kitchen_delay_alerts", label: "Kitchen delay alerts" },
  { key: "reservation_reminders", label: "Reservation reminders" },
  { key: "daily_summary_email", label: "Daily summary email" },
];

type SettingsForm = Partial<RestaurantSettings> & {
  payout_details?: Partial<PayoutDetails>;
  notification_preferences?: Partial<NotificationPreferences>;
  temporarily_closed_until_local?: string;
};

const toDatetimeLocalValue = (iso: string | null | undefined) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const fromDatetimeLocalValue = (value: string) => (value ? new Date(value).toISOString() : null);

function BranchMapLocationCard({
  restaurantId,
  branchId,
}: {
  restaurantId: number;
  branchId: number;
}) {
  const queryClient = useQueryClient();
  const { data: branches, isLoading } = useQuery({
    queryKey: ["owner-branches", restaurantId],
    queryFn: () => getBranches(restaurantId),
  });
  const branch = branches?.find((b) => b.id === branchId) ?? null;
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    if (!branch) return;
    setLat(branch.latitude != null && branch.latitude !== "" ? String(branch.latitude) : "");
    setLng(branch.longitude != null && branch.longitude !== "" ? String(branch.longitude) : "");
  }, [branch]);

  const saveMutation = useMutation({
    mutationFn: async (coords?: { latitude: number; longitude: number }) => {
      const latitude = coords?.latitude ?? Number(lat);
      const longitude = coords?.longitude ?? Number(lng);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new Error("Enter valid latitude and longitude.");
      }
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        throw new Error("Coordinates are out of range.");
      }
      if (looksLikeDuplicatedLatitude(latitude, longitude)) {
        throw new Error(
          "Longitude looks wrong (almost same as latitude). For Ahmedabad it should be around 72.x — use a phone with GPS, not laptop Wi‑Fi location.",
        );
      }
      return updateBranch(restaurantId, branchId, {
        latitude,
        longitude,
        google_maps_link: mapsLinkForCoords(latitude, longitude),
      });
    },
    onSuccess: (_data, coords) => {
      if (coords) {
        setLat(String(coords.latitude));
        setLng(String(coords.longitude));
      }
      void queryClient.invalidateQueries({ queryKey: ["owner-branches", restaurantId] });
      toast.success("Branch map location saved");
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to save location");
    },
  });

  const useCurrentLocation = () => {
    setGpsLoading(true);
    void getCurrentPositionCoords()
      .then(({ lat: latitude, lng: longitude, accuracyM }) => {
        if (looksLikeDuplicatedLatitude(latitude, longitude)) {
          toast.error(
            `GPS returned a bad pin (${latitude.toFixed(5)}, ${longitude.toFixed(5)}). Open Settings on your phone at the restaurant and try again.`,
          );
          return;
        }
        setLat(latitude.toFixed(7));
        setLng(longitude.toFixed(7));
        toast.message(`GPS ±${Math.round(accuracyM)} m — saving…`);
        return new Promise<void>((resolve, reject) => {
          saveMutation.mutate(
            { latitude: Number(latitude.toFixed(7)), longitude: Number(longitude.toFixed(7)) },
            { onSuccess: () => resolve(), onError: (e) => reject(e) },
          );
        });
      })
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : "Could not get GPS location");
      })
      .finally(() => setGpsLoading(false));
  };

  if (isLoading) {
    return (
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
        Loading branch location…
      </div>
    );
  }

  if (!branch) {
    return (
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Select a branch to set its map location for walk-in QR and delivery radius.
      </div>
    );
  }

  const hasPin =
    lat.trim() !== "" &&
    lng.trim() !== "" &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng));

  return (
    <div className="mt-4 rounded-xl border border-orange-100 bg-orange-50/40 p-4">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Branch map location</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Required for walk-in QR radius checks. Set the pin for{" "}
            <span className="font-medium">{branch.name}</span> while standing at the
            restaurant — prefer a phone with GPS (laptop Wi‑Fi location is often wrong).
          </p>
        </div>
      </div>

      {hasPin ? (
        <p className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-xs text-emerald-700">
          Pin set at {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
        </p>
      ) : (
        <p className="mt-3 rounded-lg bg-amber-100/80 px-3 py-2 text-xs text-amber-900">
          No map pin yet — walk-in guests will see “restaurant has not set its map location”.
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="branch-lat">Latitude</Label>
          <Input
            id="branch-lat"
            type="number"
            step="any"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="e.g. 23.0225"
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="branch-lng">Longitude</Label>
          <Input
            id="branch-lng"
            type="number"
            step="any"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="e.g. 72.5714"
            className="mt-1"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-xl border-orange-200 text-orange-700 hover:bg-orange-50"
          disabled={gpsLoading}
          onClick={useCurrentLocation}
        >
          {gpsLoading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="mr-2 h-4 w-4" />
          )}
          Use current location
        </Button>
        <Button
          type="button"
          className="rounded-xl bg-[#f05a28] hover:bg-[#d94f21]"
          disabled={saveMutation.isPending || !hasPin}
          onClick={() => saveMutation.mutate(undefined)}
        >
          {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save location
        </Button>
      </div>
    </div>
  );
}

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
  const [hoursErrors, setHoursErrors] = useState<Record<string, string>>({});

  const hasInvalidOperatingHours = Object.keys(hoursErrors).length > 0;

  const { data, isLoading, isError } = useQuery({
    queryKey: ["restaurant-settings", restaurantId],
    queryFn: () => getRestaurantSettings(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const settings = data?.data?.data;

  useEffect(() => {
    if (settings) {
      setForm({
        ...settings,
        temporarily_closed_until_local: toDatetimeLocalValue(settings.temporarily_closed_until),
      });
    }
  }, [settings]);

  const mutation = useMutation({
    mutationFn: async (payload: SettingsForm) => {
      const { temporarily_closed_until_local, payout_details, ...rest } = payload;
      const payout = payout_details;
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
        name: rest.name,
        cuisine_type: rest.cuisine_type,
        address: rest.address,
        image: imageUrl,
        operating_hours: rest.operating_hours,
        service_modes: rest.service_modes,
        max_party_size: rest.max_party_size,
        advance_booking_days: rest.advance_booking_days,
        max_seats_per_table: rest.max_seats_per_table,
        delivery_radius_km: rest.delivery_radius_km,
        restaurant_radius_m: rest.restaurant_radius_m,
        minimum_order_amount: rest.minimum_order_amount,
        is_temporarily_closed: rest.is_temporarily_closed,
        notification_preferences: rest.notification_preferences,
        payout_details: payoutPayload,
        temporarily_closed_until: rest.is_temporarily_closed
          ? fromDatetimeLocalValue(temporarily_closed_until_local ?? "")
          : null,
      });
    },
    onSuccess: () => {
      setLogoFile(null);
      void queryClient.invalidateQueries({ queryKey: ["restaurant-settings", restaurantId] });
      toast.success("Settings saved successfully");
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { error?: string; message?: string; errors?: unknown } } };
      const data = axiosErr.response?.data;
      const detail =
        (typeof data?.error === "string" && data.error) ||
        (typeof data?.message === "string" && data.message) ||
        "Failed to save settings";
      toast.error(detail);
    },
  });

  const updateOperatingHours = (
    day: string,
    field: "open" | "close" | "is_open",
    value: string | boolean,
  ) => {
    setForm((prev) => {
      const nextDay = {
        ...prev.operating_hours?.[day],
        open: prev.operating_hours?.[day]?.open ?? "10:00",
        close: prev.operating_hours?.[day]?.close ?? "23:00",
        is_open: prev.operating_hours?.[day]?.is_open ?? true,
        [field]: value,
      };
      return {
        ...prev,
        operating_hours: {
          ...prev.operating_hours,
          [day]: nextDay,
        },
      };
    });

    setHoursErrors((errs) => {
      const current = form.operating_hours?.[day];
      const nextDay = {
        open: field === "open" ? String(value) : (current?.open ?? "10:00"),
        close: field === "close" ? String(value) : (current?.close ?? "23:00"),
        is_open: field === "is_open" ? Boolean(value) : (current?.is_open ?? true),
      };
      const nextErrs = { ...errs };
      if (nextDay.is_open && nextDay.open && nextDay.close && nextDay.close <= nextDay.open) {
        nextErrs[day] = "Closing time must be after opening time";
      } else {
        delete nextErrs[day];
      }
      return nextErrs;
    });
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
      ...(key === "delivery" && checked && (prev.delivery_radius_km == null || Number(prev.delivery_radius_km) < 0.01)
        ? { delivery_radius_km: 7 }
        : {}),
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

        <section className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold">Temporary Closure</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Mark your restaurant as temporarily closed. Customers will see it as closed until you reopen or the scheduled time passes.
              </p>
            </div>
            <Switch
              checked={form.is_temporarily_closed ?? false}
              onCheckedChange={(checked) =>
                setForm((prev) => ({
                  ...prev,
                  is_temporarily_closed: checked,
                  temporarily_closed_until_local: checked ? prev.temporarily_closed_until_local ?? "" : "",
                }))
              }
            />
          </div>
          {form.is_temporarily_closed ? (
            <div className="mt-4 max-w-md rounded-xl border border-amber-200 bg-white p-3">
              <Label htmlFor="reopen-at">Reopens on (optional)</Label>
              <Input
                id="reopen-at"
                type="datetime-local"
                className="mt-2"
                value={form.temporarily_closed_until_local ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    temporarily_closed_until_local: e.target.value,
                  }))
                }
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Leave empty to reopen manually from settings when you are ready.
              </p>
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Operating Hours</h2>
          <div className="space-y-2">
            {DAYS.map(({ key, label }) => {
              const dayHours = form.operating_hours?.[key];
              const dayError = hoursErrors[key];
              return (
                <div key={key} className="space-y-1">
                  <div className="grid items-center gap-2 sm:grid-cols-[70px_1fr_1fr_120px]">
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
                  {dayError ? <p className="text-xs text-red-500 sm:pl-[70px]">{dayError}</p> : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-1 text-lg font-bold">Service Modes</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Turn a service off to hide this restaurant and its branches from that service&apos;s app listings.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SERVICE_MODES.map(({ key, label }) => (
              <div
                key={key}
                className="flex h-full flex-col justify-between rounded-xl border p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{label}</p>
                    <p className="mt-1 text-xs leading-snug text-muted-foreground">
                      {SERVICE_MODE_HINTS[key]}
                    </p>
                  </div>
                  <Switch
                    checked={form.service_modes?.[key] ?? false}
                    onCheckedChange={(checked) => updateServiceMode(key, checked)}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-900">Service radii</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Label htmlFor="restaurant_radius_m">Restaurant radius (m)</Label>
                <Input
                  id="restaurant_radius_m"
                  type="number"
                  min={1}
                  max={50000}
                  step={1}
                  value={form.restaurant_radius_m ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      restaurant_radius_m:
                        e.target.value === "" ? null : Math.round(Number(e.target.value)),
                    }))
                  }
                />
                <p className="mt-1.5 text-xs text-slate-600">
                  Walk-in QR geofence in meters (e.g. 50–100). A 10 m setting is too tight for
                  phone GPS — we add ~50 m buffer, but set location from a phone at the venue.
                </p>
              </div>
              <div>
                <Label htmlFor="delivery_radius_km">
                  Delivery radius (km)
                  {(form.service_modes?.delivery ?? false) ? " *" : ""}
                </Label>
                <Input
                  id="delivery_radius_km"
                  type="number"
                  min={0.01}
                  max={50}
                  step={0.01}
                  value={form.delivery_radius_km ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      delivery_radius_km:
                        e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                />
                <p className="mt-1.5 text-xs text-slate-600">
                  Delivery orders only within this distance from the branch pin.
                  Supports decimals (e.g. 0.5 km).
                </p>
              </div>
            </div>
            <div className="mt-3 max-w-xs">
              <Label>Minimum order amount (₹)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                className="mt-1"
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

          {branchId ? (
            <BranchMapLocationCard restaurantId={restaurantId} branchId={branchId} />
          ) : (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Select a branch to set map location for walk-in QR.
            </div>
          )}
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
            <div className="md:col-span-2">
              <Label>Maximum seats per table</Label>
              <Input
                type="number"
                min={1}
                value={form.max_seats_per_table ?? 12}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    max_seats_per_table: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Limits how many seats you can assign when creating or editing a table. Raise this for
                banquet-style rooms if you need larger tables.
              </p>
              {settings &&
              Number(form.max_seats_per_table ?? settings.max_seats_per_table) !==
                Number(settings.max_seats_per_table) ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Save to refresh whether any existing tables exceed the new maximum (they will not be
                  changed automatically).
                </p>
              ) : (settings?.tables_over_max_seats_count ?? 0) > 0 ? (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {settings.tables_over_max_seats_count} existing table
                  {settings.tables_over_max_seats_count === 1 ? "" : "s"} exceed this limit. They are
                  not changed automatically — edit them under Table Management if you want them within
                  the new maximum.
                </p>
              ) : null}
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
          disabled={mutation.isPending || hasInvalidOperatingHours}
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
