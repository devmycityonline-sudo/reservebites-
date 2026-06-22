import { useState } from "react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const orderTypes = ["delivery", "dine-in", "takeaway", "drive-through"];

const OwnerAddOffer = () => {
  const [type, setType] = useState("");
  const [value, setValue] = useState("");
  const [maxCap, setMaxCap] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [fromTime, setFromTime] = useState("11:00");
  const [toTime, setToTime] = useState("23:00");
  const [days, setDays] = useState<string[]>(["Fri", "Sat", "Sun"]);
  const [enabledTypes, setEnabledTypes] = useState<Record<string, boolean>>({
    delivery: true,
    "dine-in": true,
    takeaway: false,
    "drive-through": false,
  });
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());

  const [errors, setErrors] = useState<{ type?: string; value?: string }>({});

  const save = () => {
    const next: { type?: string; value?: string } = {};
    if (!type) next.type = "Select offer type";
    if (!value || Number(value) <= 0) next.value = "Enter a valid offer value";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Please fix form errors");
      return;
    }
    toast.success("Offer created");
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Offer</h1>

        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Select value={type} onValueChange={(v) => { setType(v); setErrors((prev) => ({ ...prev, type: undefined })); }}>
                  <SelectTrigger className={cn(errors.type ? "border-red-500 field-shake" : "")}>
                    <SelectValue placeholder="Offer type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">% off</SelectItem>
                    <SelectItem value="flat">Flat</SelectItem>
                    <SelectItem value="bogo">BOGO</SelectItem>
                    <SelectItem value="happy-hours">Happy Hours</SelectItem>
                  </SelectContent>
                </Select>
                {errors.type ? <p className="mt-1 text-xs text-red-500">{errors.type}</p> : null}
              </div>
              <div>
                <Input
                  value={value}
                  onChange={(e) => { setValue(e.target.value.replace(/[^\d.]/g, "")); setErrors((prev) => ({ ...prev, value: undefined })); }}
                  placeholder="Value"
                  className={cn(errors.value ? "border-red-500 field-shake" : "")}
                />
                {errors.value ? <p className="mt-1 text-xs text-red-500">{errors.value}</p> : null}
              </div>
              <Input value={maxCap} onChange={(e) => setMaxCap(e.target.value.replace(/[^\d.]/g, ""))} placeholder="Max discount cap" />
              <Input value={usageLimit} onChange={(e) => setUsageLimit(e.target.value.replace(/[^\d]/g, ""))} placeholder="Usage limit" />
              <Input type="time" value={fromTime} onChange={(e) => setFromTime(e.target.value)} />
              <Input type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} />
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-gray-800">Applicable days</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {weekdays.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDays((prev) => (prev.includes(day) ? prev.filter((entry) => entry !== day) : [...prev, day]))}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-xs font-semibold",
                      days.includes(day) ? "border-orange-400 bg-orange-50 text-orange-700" : "border-gray-200 bg-white text-gray-600",
                    )}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-gray-800">Order types</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {orderTypes.map((orderType) => (
                  <div key={orderType} className="flex items-center justify-between rounded-xl border px-3 py-2">
                    <span className="text-sm capitalize">{orderType}</span>
                    <Switch
                      checked={Boolean(enabledTypes[orderType])}
                      onCheckedChange={(checked) => setEnabledTypes((prev) => ({ ...prev, [orderType]: checked }))}
                    />
                  </div>
                ))}
              </div>
            </div>

            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={save}>Save Offer</Button>
          </div>

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-2 text-sm font-semibold text-gray-600">Date Picker</p>
            <div className="rounded-xl border">
              <Calendar mode="single" selected={selectedDate} onSelect={setSelectedDate} className="mx-auto" />
            </div>
          </aside>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddOffer;
