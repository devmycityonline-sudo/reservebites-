import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isAxiosError } from "axios";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock3,
  ImageIcon,
  Percent,
  Store,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { adminRestaurantApi } from "@/services/adminRestaurantService";
import UploadDropzone from "@/components/panel/UploadDropzone";
import DayWiseSlotHoursGrid from "@/components/restaurant-register/DayWiseSlotHoursGrid";
import FormSectionCard from "@/components/restaurant-register/FormSectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  DAYS as FLEX_DAYS,
  dayHasOpenFlexibleSlot,
  defaultFlexibleOperatingHours,
  toBackendFlexibleOperatingHours,
  validateFlexibleOperatingHours,
  type FlexibleOperatingHours,
} from "@/types/restaurantRegister";

type Step = 1 | 2 | 3 | 4 | 5;

const ORDER_TYPE_TO_BACKEND: Record<string, string> = {
  delivery: "delivery",
  "dine-in": "dine_in",
  takeaway: "takeaway",
  "drive-through": "drive_through",
};

const adminInputClass =
  "mt-1.5 rounded-xl border-slate-200 bg-white focus-visible:ring-orange-500/30";

export type AdminAddRestaurantResult = {
  restaurant_id: number;
  name: string;
};

type Props = {
  onSuccess: (result: AdminAddRestaurantResult) => void;
  onCancel?: () => void;
};

type LabeledFieldProps = {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: ReactNode;
};

function LabeledField({ id, label, error, className, children }: LabeledFieldProps) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}

const STEP_CONTENT_MIN_HEIGHT = 280;

function createErrorMessage(error: unknown): string {
  if (!isAxiosError(error)) return "Failed to create restaurant";
  const data = error.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    if ("detail" in data && typeof data.detail === "string") return data.detail;
    const parts = Object.entries(data as Record<string, unknown>).flatMap(([field, value]) => {
      if (Array.isArray(value)) return value.map((item) => `${field}: ${String(item)}`);
      if (typeof value === "string") return [`${field}: ${value}`];
      return [];
    });
    if (parts.length) return parts.join(". ");
  }
  return "Failed to create restaurant";
}

export function AdminAddRestaurantWizard({ onSuccess, onCancel }: Props) {
  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);

  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");

  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");

  const [operatingHours, setOperatingHours] = useState<FlexibleOperatingHours>(
    defaultFlexibleOperatingHours(),
  );
  const [hoursError, setHoursError] = useState<string | undefined>();

  const [orderTypes, setOrderTypes] = useState({
    delivery: true,
    "dine-in": true,
    takeaway: true,
    "drive-through": false,
  });

  const [commission, setCommission] = useState({
    delivery: "14",
    "dine-in": "9",
    takeaway: "11",
    "drive-through": "10",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const stepMeasureRef = useRef<HTMLDivElement>(null);
  const [stepAreaHeight, setStepAreaHeight] = useState(STEP_CONTENT_MIN_HEIGHT);

  const measureStepArea = useCallback(() => {
    const node = stepMeasureRef.current;
    if (!node) return;
    setStepAreaHeight(Math.max(STEP_CONTENT_MIN_HEIGHT, node.scrollHeight));
  }, []);

  useLayoutEffect(() => {
    measureStepArea();
  }, [step, measureStepArea]);

  useLayoutEffect(() => {
    const node = stepMeasureRef.current;
    if (!node) return;

    const observer = new ResizeObserver(() => measureStepArea());
    observer.observe(node);
    return () => observer.disconnect();
  }, [step, measureStepArea]);

  const previewCover = useMemo(() => (cover ? URL.createObjectURL(cover) : ""), [cover]);

  const validateStep = () => {
    const next: Record<string, string> = {};

    if (step === 1) {
      if (!name.trim()) next.name = "Name is required";
      if (!cuisine.trim()) next.cuisine = "Cuisine is required";
      if (!address.trim()) next.address = "Address is required";
      if (!city.trim()) next.city = "City is required";
      if (!/^\d{10}$/.test(phone)) next.phone = "Phone must be 10 digits";
    }

    if (step === 3) {
      const scheduleError = validateFlexibleOperatingHours(operatingHours);
      if (scheduleError) next.hours = scheduleError;
      else if (!FLEX_DAYS.some((day) => dayHasOpenFlexibleSlot(operatingHours[day.key]))) {
        next.hours = "Add at least one open day with a time window.";
      }
      setHoursError(next.hours);
    }

    if (step === 5) {
      if (!ownerName.trim()) next.ownerName = "Owner name is required";
      if (!/^\S+@\S+\.\S+$/.test(ownerEmail)) next.ownerEmail = "Valid owner email required";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const nextStep = () => {
    if (!validateStep()) {
      toast.error("Please fix errors before continuing");
      return;
    }
    setStep((prev) => Math.min(5, prev + 1) as Step);
  };

  const prevStep = () => setStep((prev) => Math.max(1, prev - 1) as Step);

  const submit = async () => {
    if (!validateStep()) {
      toast.error("Please fix errors before submitting");
      return;
    }

    const serviceTypes = Object.entries(orderTypes)
      .filter(([, enabled]) => enabled)
      .map(([key]) => ORDER_TYPE_TO_BACKEND[key]);

    const commissionRates = Object.fromEntries(
      Object.entries(orderTypes)
        .filter(([, enabled]) => enabled)
        .map(([key]) => [ORDER_TYPE_TO_BACKEND[key], commission[key as keyof typeof commission]]),
    );

    const formData = new FormData();
    formData.append("restaurant_name", name.trim());
    formData.append("cuisine_types", JSON.stringify([cuisine.trim()]));
    formData.append("address", address.trim());
    formData.append("city", city.trim());
    formData.append("phone", phone);
    formData.append("owner_name", ownerName.trim());
    formData.append("owner_email", ownerEmail.trim());
    formData.append(
      "operating_hours",
      JSON.stringify(toBackendFlexibleOperatingHours(operatingHours)),
    );
    formData.append("service_types", JSON.stringify(serviceTypes));
    formData.append("commission_rates", JSON.stringify(commissionRates));
    if (logo) formData.append("logo", logo);
    if (cover) formData.append("cover", cover);

    setSubmitting(true);
    try {
      const { data } = await adminRestaurantApi.create(formData);
      toast.success(`${data.name} created and approved`);
      onSuccess({ restaurant_id: data.restaurant_id, name: data.name });
    } catch (error) {
      toast.error(createErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-muted/40 p-3">
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className={cn("h-2 rounded-full", idx <= step ? "bg-orange-500" : "bg-gray-200")}
            />
          ))}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-4">
          <motion.div
            animate={{ height: stepAreaHeight }}
            initial={false}
            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
            style={{ minHeight: STEP_CONTENT_MIN_HEIGHT }}
          >
            <AnimatePresence
              mode="wait"
              initial={false}
              onExitComplete={() => {
                requestAnimationFrame(measureStepArea);
              }}
            >
              <motion.div
                key={step}
                ref={stepMeasureRef}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                onAnimationComplete={(definition) => {
                  if (definition !== "exit") {
                    measureStepArea();
                  }
                }}
              >
              {step === 1 ? (
                <FormSectionCard
                  iconNode={<Store className="h-5 w-5" aria-hidden />}
                  title="Basics"
                  desc="Core details shown to customers and used for search."
                  className="mb-0"
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <LabeledField id="restaurant-name" label="Restaurant name *" error={errors.name}>
                      <Input
                        id="restaurant-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Spice Route Kitchen"
                        className={cn(adminInputClass, errors.name && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.name)}
                      />
                    </LabeledField>
                    <LabeledField id="restaurant-cuisine" label="Cuisine *" error={errors.cuisine}>
                      <Input
                        id="restaurant-cuisine"
                        value={cuisine}
                        onChange={(e) => setCuisine(e.target.value)}
                        placeholder="e.g. North Indian, Chinese"
                        className={cn(adminInputClass, errors.cuisine && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.cuisine)}
                      />
                    </LabeledField>
                    <LabeledField
                      id="restaurant-address"
                      label="Address *"
                      error={errors.address}
                      className="md:col-span-2"
                    >
                      <Input
                        id="restaurant-address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street, building, area"
                        className={cn(adminInputClass, errors.address && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.address)}
                      />
                    </LabeledField>
                    <LabeledField id="restaurant-city" label="City *" error={errors.city}>
                      <Input
                        id="restaurant-city"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Mumbai"
                        className={cn(adminInputClass, errors.city && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.city)}
                      />
                    </LabeledField>
                    <LabeledField id="restaurant-phone" label="Phone *" error={errors.phone}>
                      <Input
                        id="restaurant-phone"
                        value={phone}
                        onChange={(e) =>
                          setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                        }
                        placeholder="10-digit mobile number"
                        className={cn(adminInputClass, errors.phone && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.phone)}
                      />
                    </LabeledField>
                  </div>
                </FormSectionCard>
              ) : null}

              {step === 2 ? (
                <FormSectionCard
                  iconNode={<ImageIcon className="h-5 w-5" aria-hidden />}
                  title="Media"
                  desc="Logo and cover photo shown on the restaurant profile and listing cards."
                  className="mb-0"
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <UploadDropzone label="Logo" value={logo} onChange={setLogo} />
                    <UploadDropzone label="Cover photo" value={cover} onChange={setCover} />
                  </div>
                </FormSectionCard>
              ) : null}

              {step === 3 ? (
                <FormSectionCard
                  iconNode={<Clock3 className="h-5 w-5" aria-hidden />}
                  title="Operating hours"
                  desc="Add multiple windows per day when the restaurant closes for a break."
                  className="mb-0"
                >
                  <DayWiseSlotHoursGrid
                    value={operatingHours}
                    onChange={(next) => {
                      setOperatingHours(next);
                      setHoursError(validateFlexibleOperatingHours(next) ?? undefined);
                    }}
                    error={hoursError || errors.hours}
                    required
                  />
                </FormSectionCard>
              ) : null}

              {step === 4 ? (
                <FormSectionCard
                  iconNode={<Percent className="h-5 w-5" aria-hidden />}
                  title="Order types & commission"
                  desc="Choose which service types are enabled and set platform commission rates."
                  className="mb-0"
                >
                  <div className="space-y-3">
                    <div className="hidden gap-3 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:grid-cols-[1fr_80px_120px]">
                      <span>Service type</span>
                      <span>Enabled</span>
                      <span>Commission %</span>
                    </div>
                    {Object.keys(orderTypes).map((type) => (
                      <div
                        key={type}
                        className="grid items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_80px_120px]"
                      >
                        <p className="text-sm font-semibold capitalize text-slate-900">{type}</p>
                        <div className="flex items-center gap-2 sm:justify-center">
                          <Label htmlFor={`order-type-${type}`} className="sr-only sm:not-sr-only sm:hidden">
                            Enabled
                          </Label>
                          <Switch
                            id={`order-type-${type}`}
                            checked={Boolean(orderTypes[type as keyof typeof orderTypes])}
                            onCheckedChange={(checked) =>
                              setOrderTypes((prev) => ({ ...prev, [type]: checked }))
                            }
                          />
                        </div>
                        <div>
                          <Label htmlFor={`commission-${type}`} className="sr-only">
                            Commission for {type}
                          </Label>
                          <Input
                            id={`commission-${type}`}
                            value={commission[type as keyof typeof commission]}
                            onChange={(e) =>
                              setCommission((prev) => ({
                                ...prev,
                                [type]: e.target.value.replace(/[^\d]/g, ""),
                              }))
                            }
                            placeholder="Commission %"
                            className={adminInputClass}
                            disabled={!orderTypes[type as keyof typeof orderTypes]}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </FormSectionCard>
              ) : null}

              {step === 5 ? (
                <FormSectionCard
                  iconNode={<UserRound className="h-5 w-5" aria-hidden />}
                  title="Owner account"
                  desc="Owner receives an in-app notification. They sign in with OTP — no password is set."
                  className="mb-0"
                >
                  <div className="grid gap-4">
                    <LabeledField id="owner-name" label="Owner name *" error={errors.ownerName}>
                      <Input
                        id="owner-name"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Full legal name"
                        className={cn(adminInputClass, errors.ownerName && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.ownerName)}
                      />
                    </LabeledField>
                    <LabeledField id="owner-email" label="Owner email *" error={errors.ownerEmail}>
                      <Input
                        id="owner-email"
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="owner@restaurant.com"
                        className={cn(adminInputClass, errors.ownerEmail && "border-red-400 field-shake")}
                        aria-invalid={Boolean(errors.ownerEmail)}
                      />
                    </LabeledField>
                  </div>
                </FormSectionCard>
              ) : null}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          <div className="flex justify-between gap-2 rounded-xl border border-orange-100/80 bg-white px-4 py-3 shadow-sm">
            {onCancel ? (
              <Button variant="ghost" className="rounded-xl" disabled={submitting} onClick={onCancel}>
                Cancel
              </Button>
            ) : (
              <span />
            )}
            <div className="ml-auto flex gap-2">
              <Button variant="outline" className="rounded-xl" disabled={step === 1} onClick={prevStep}>
                Previous
              </Button>
              {step < 5 ? (
                <Button
                  className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                  onClick={nextStep}
                >
                  Next
                </Button>
              ) : (
                <Button
                  className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                  disabled={submitting}
                  onClick={() => void submit()}
                >
                  {submitting ? "Creating…" : "Create Restaurant"}
                </Button>
              )}
            </div>
          </div>
        </div>

        <aside className="self-start rounded-2xl border bg-card p-4 shadow-sm lg:sticky lg:top-0">
          <p className="mb-2 text-sm font-semibold text-gray-600">Live Card Preview</p>
          <div className="rounded-2xl border bg-gray-50 p-3">
            <div className="h-28 overflow-hidden rounded-xl bg-gray-200">
              {previewCover ? (
                <img src={previewCover} alt="cover" className="h-full w-full object-cover" />
              ) : null}
            </div>
            <p className="mt-2 text-base font-bold text-gray-900">{name || "Restaurant Name"}</p>
            <p className="text-xs text-gray-500">{cuisine || "Cuisine"}</p>
            <p className="text-xs text-gray-500">{city || "City"}</p>
            <p className="mt-1 text-xs text-gray-600">
              {Object.entries(orderTypes)
                .filter(([, enabled]) => enabled)
                .map(([key]) => key)
                .join(", ") || "No order type selected"}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
