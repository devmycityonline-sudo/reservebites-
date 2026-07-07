import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminRestaurantApi } from "@/services/adminRestaurantService";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type Step = 1 | 2 | 3 | 4 | 5;

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const WEEKDAY_TO_BACKEND: Record<(typeof weekdays)[number], string> = {
  Mon: "monday",
  Tue: "tuesday",
  Wed: "wednesday",
  Thu: "thursday",
  Fri: "friday",
  Sat: "saturday",
  Sun: "sunday",
};

const ORDER_TYPE_TO_BACKEND: Record<string, string> = {
  delivery: "delivery",
  "dine-in": "dine_in",
  takeaway: "takeaway",
  "drive-through": "drive_through",
};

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

const AdminAddRestaurant = () => {
  const navigate = useNavigate();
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

  const [hoursEnabled, setHoursEnabled] = useState<Record<string, boolean>>(
    Object.fromEntries(weekdays.map((day) => [day, true])),
  );
  const [openTime, setOpenTime] = useState<Record<string, string>>(
    Object.fromEntries(weekdays.map((day) => [day, "10:00"])),
  );
  const [closeTime, setCloseTime] = useState<Record<string, string>>(
    Object.fromEntries(weekdays.map((day) => [day, "23:00"])),
  );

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

    const operatingHours = Object.fromEntries(
      weekdays.map((day) => [
        WEEKDAY_TO_BACKEND[day],
        {
          is_open: hoursEnabled[day],
          open: openTime[day],
          close: closeTime[day],
        },
      ]),
    );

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
    formData.append("operating_hours", JSON.stringify(operatingHours));
    formData.append("service_types", JSON.stringify(serviceTypes));
    formData.append("commission_rates", JSON.stringify(commissionRates));
    if (logo) formData.append("logo", logo);
    if (cover) formData.append("cover", cover);

    setSubmitting(true);
    try {
      const { data } = await adminRestaurantApi.create(formData);
      toast.success(`${data.name} created and approved`);
      navigate(`/admin/restaurants/${data.restaurant_id}`);
    } catch (error) {
      toast.error(createErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Restaurant</h1>
        <p className="text-sm text-gray-500">
          Creates a live partner restaurant (owner logs in via email OTP at /restaurant/login).
        </p>

        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className={cn("h-2 rounded-full", idx <= step ? "bg-orange-500" : "bg-gray-200")} />
            ))}
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {step === 1 ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Restaurant name" className={cn(errors.name ? "border-red-500 field-shake" : "")} />
                      {errors.name ? <p className="mt-1 text-xs text-red-500">{errors.name}</p> : null}
                    </div>
                    <div>
                      <Input value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Cuisine" className={cn(errors.cuisine ? "border-red-500 field-shake" : "")} />
                      {errors.cuisine ? <p className="mt-1 text-xs text-red-500">{errors.cuisine}</p> : null}
                    </div>
                    <div className="md:col-span-2">
                      <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className={cn(errors.address ? "border-red-500 field-shake" : "")} />
                      {errors.address ? <p className="mt-1 text-xs text-red-500">{errors.address}</p> : null}
                    </div>
                    <div>
                      <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className={cn(errors.city ? "border-red-500 field-shake" : "")} />
                      {errors.city ? <p className="mt-1 text-xs text-red-500">{errors.city}</p> : null}
                    </div>
                    <div>
                      <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))} placeholder="Phone" className={cn(errors.phone ? "border-red-500 field-shake" : "")} />
                      {errors.phone ? <p className="mt-1 text-xs text-red-500">{errors.phone}</p> : null}
                    </div>
                  </div>
                ) : null}

                {step === 2 ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <UploadDropzone label="Logo" value={logo} onChange={setLogo} />
                    <UploadDropzone label="Cover Photo" value={cover} onChange={setCover} />
                  </div>
                ) : null}

                {step === 3 ? (
                  <div className="space-y-2">
                    {weekdays.map((day) => (
                      <div key={day} className="grid items-center gap-2 sm:grid-cols-[60px_80px_1fr_1fr]">
                        <p className="text-sm font-semibold">{day}</p>
                        <Switch checked={hoursEnabled[day]} onCheckedChange={(checked) => setHoursEnabled((prev) => ({ ...prev, [day]: checked }))} />
                        <Input type="time" value={openTime[day]} onChange={(e) => setOpenTime((prev) => ({ ...prev, [day]: e.target.value }))} disabled={!hoursEnabled[day]} />
                        <Input type="time" value={closeTime[day]} onChange={(e) => setCloseTime((prev) => ({ ...prev, [day]: e.target.value }))} disabled={!hoursEnabled[day]} />
                      </div>
                    ))}
                  </div>
                ) : null}

                {step === 4 ? (
                  <div className="space-y-2">
                    {Object.keys(orderTypes).map((type) => (
                      <div key={type} className="grid items-center gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_80px_120px]">
                        <p className="text-sm font-semibold capitalize">{type}</p>
                        <Switch checked={Boolean(orderTypes[type as keyof typeof orderTypes])} onCheckedChange={(checked) => setOrderTypes((prev) => ({ ...prev, [type]: checked }))} />
                        <Input value={commission[type as keyof typeof commission]} onChange={(e) => setCommission((prev) => ({ ...prev, [type]: e.target.value.replace(/[^\d]/g, "") }))} placeholder="Commission %" />
                      </div>
                    ))}
                  </div>
                ) : null}

                {step === 5 ? (
                  <div className="grid gap-3">
                    <div>
                      <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner name" className={cn(errors.ownerName ? "border-red-500 field-shake" : "")} />
                      {errors.ownerName ? <p className="mt-1 text-xs text-red-500">{errors.ownerName}</p> : null}
                    </div>
                    <div>
                      <Input value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="Owner email" className={cn(errors.ownerEmail ? "border-red-500 field-shake" : "")} />
                      {errors.ownerEmail ? <p className="mt-1 text-xs text-red-500">{errors.ownerEmail}</p> : null}
                    </div>
                    <p className="text-xs text-gray-500">
                      Owner receives an in-app notification. They sign in with OTP — no password is set.
                    </p>
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>

            <div className="mt-4 flex justify-between gap-2">
              <Button variant="outline" className="rounded-xl" disabled={step === 1} onClick={prevStep}>Previous</Button>
              {step < 5 ? (
                <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={nextStep}>Next</Button>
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

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-2 text-sm font-semibold text-gray-600">Live Card Preview</p>
            <div className="rounded-2xl border bg-gray-50 p-3">
              <div className="h-28 overflow-hidden rounded-xl bg-gray-200">
                {previewCover ? <img src={previewCover} alt="cover" className="h-full w-full object-cover" /> : null}
              </div>
              <p className="mt-2 text-base font-bold text-gray-900">{name || "Restaurant Name"}</p>
              <p className="text-xs text-gray-500">{cuisine || "Cuisine"}</p>
              <p className="text-xs text-gray-500">{city || "City"}</p>
              <p className="mt-1 text-xs text-gray-600">{Object.entries(orderTypes).filter(([, enabled]) => enabled).map(([key]) => key).join(", ") || "No order type selected"}</p>
            </div>
          </aside>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAddRestaurant;
