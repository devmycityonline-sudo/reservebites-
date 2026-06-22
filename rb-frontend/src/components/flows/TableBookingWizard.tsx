import { useEffect, useMemo, useRef, useState } from "react";
import FloorPlan from "./FloorPlan";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronLeft, ChevronRight, MapPin, Minus, Plus, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/data/mockData";
import Floorplan from "./FloorPlan";

interface TableBookingWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurants: Restaurant[];
  initialRestaurantId?: string | null;
  fromScan?: boolean;
}

type Step = 1 | 2 | 3 | 4;

type FormState = {
  guests: number;
  date: string;
  time: string;
  seatPreference: string;
  tableSize: string;
  mergeTables: boolean;
  mergeCount: number | null;
  specialRequests: string;
  policyAccepted: boolean;
  floorPreference?: string;
  cornerPreference?: string;
};

type OptionItem = {
  id: string;
  label: string;
  available: number;
  description: string;
};

const seatPreferences = [
  "Window View",
  "Corner and Quiet",
  "Centre Stage",
  "Near Bar",
  "Kids-Friendly Zone",
  "No Preference",
];

const mergeOptions = [2, 3, 4, 5, 6] as const;
const floorOptions = ["Ground", "First", "Second"];
const cornerOptions = ["Window", "Corner", "Center", "Near Bar"];

const createSeed = (value: string) => {
  let seed = 0;
  for (const char of value) {
    seed = (seed * 31 + char.charCodeAt(0)) % 9973;
  }
  return seed;
};

const createBookingRef = () => {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RB-${stamp}-${suffix}`;
};

const createAvailability = (restaurantId: string) => {
  const seed = createSeed(restaurantId || "default");
  const zones: OptionItem[] = [
    { id: "indoor", label: "Indoor", available: 3 + (seed % 4), description: "Main dining hall" },
    { id: "outdoor", label: "Outdoor", available: seed % 3, description: "Open-air seating" },
    { id: "terrace", label: "Terrace", available: (seed + 1) % 4, description: "Raised view seating" },
    { id: "private-room", label: "Private Room", available: (seed + 2) % 2, description: "Private celebrations" },
    { id: "bar-side", label: "Bar-Side", available: (seed + 3) % 4, description: "Close to lounge and music" },
  ];

  const tableSizes: OptionItem[] = [
    { id: "2-seater", label: "2-seater", available: 2 + (seed % 5), description: "Ideal for couples" },
    { id: "4-seater", label: "4-seater", available: 1 + (seed % 4), description: "Most booked option" },
    { id: "6-seater", label: "6-seater", available: seed % 3, description: "Family group table" },
    { id: "8-seater", label: "8-seater", available: (seed + 1) % 2, description: "Large party table" },
    { id: "booth", label: "Booth", available: 1 + (seed % 2), description: "Cozy semi-private seating" },
    { id: "high-top", label: "High-Top", available: seed % 4, description: "Quick casual seating" },
  ];

  return { zones, tableSizes };
};

const defaultForm = (): FormState => ({
  guests: 2,
  date: "",
  time: "",
  seatPreference: "No Preference",
  tableSize: "",
  mergeTables: false,
  mergeCount: null,
  specialRequests: "",
  policyAccepted: false,
  floorPreference: undefined,
  cornerPreference: undefined,
});

const stepLabels = ["Guests", "Seat", "Merge", "Confirm"];

const TableBookingWizard = ({ open, onOpenChange, restaurants, initialRestaurantId = null, fromScan = false }: TableBookingWizardProps) => {
  const [step, setStep] = useState<Step>(1);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(initialRestaurantId);
  const [form, setForm] = useState<FormState>(defaultForm());
  const [bookingRefPreview, setBookingRefPreview] = useState("");
  const [bookingRef, setBookingRef] = useState("");
  const [didSubmit, setDidSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitTimerRef = useRef<number | null>(null);
  const [selectedTables, setSelectedTables] = useState<string[]>([]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((restaurant) => restaurant.id === selectedRestaurantId) ?? restaurants[0] ?? null,
    [restaurants, selectedRestaurantId],
  );

  const availability = useMemo(() => createAvailability(selectedRestaurant?.id ?? "default"), [selectedRestaurant]);

  // If user picks a seat preference but hasn't chosen a table size, auto-select the first available table size
  useEffect(() => {
    if (!form.seatPreference || form.tableSize) return;
    const firstAvailable = availability.tableSizes.find((t) => t.available > 0);
    if (firstAvailable) {
      updateForm({ tableSize: firstAvailable.id });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.seatPreference, availability]);

  useEffect(() => {
    if (!open) {
      setStep(1);
      setSelectedRestaurantId(initialRestaurantId ?? null);
      setForm(defaultForm());
      setBookingRefPreview("");
      setBookingRef("");
      setDidSubmit(false);
      setIsSubmitting(false);
      return;
    }

    setSelectedRestaurantId(initialRestaurantId ?? null);
    setStep(1);
    // prepare form; if launched from a QR scan for this restaurant, prefill date/time with current values
    const base = defaultForm();
    if (initialRestaurantId && fromScan) {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      const hh = String(now.getHours()).padStart(2, "0");
      const min = String(now.getMinutes()).padStart(2, "0");
      base.date = `${yyyy}-${mm}-${dd}`;
      base.time = `${hh}:${min}`;
    }
    setForm(base);
    setBookingRefPreview("");
    setBookingRef("");
    setDidSubmit(false);
    setIsSubmitting(false);
  }, [open, initialRestaurantId, fromScan]);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  const updateForm = (patch: Partial<FormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const needsMerge = form.guests >= 6 || ["6-seater", "8-seater"].includes(form.tableSize);

  const completedSteps = Math.max(0, step - 1);
  const currentSummary = selectedRestaurant
    ? [
        { label: "Restaurant", value: selectedRestaurant.name },
        { label: "Guests", value: `${form.guests}` },
        { label: "Date", value: form.date || "Not selected" },
        { label: "Time", value: form.time || "Not selected" },
        { label: "Seat", value: form.seatPreference || "Not selected" },
        { label: "Table", value: form.tableSize || "Not selected" },
        { label: "Merge", value: form.mergeTables ? `${form.mergeCount ?? 0} tables` : "No" },
      ]
    : [];

  const canContinue = (() => {
    switch (step) {
      case 1:
        // If launched from a QR scan, date/time are pre-assigned and not required from the user
        if (fromScan) return Boolean(form.guests > 0);
        return Boolean(form.guests > 0 && form.date && form.time);
      case 2:
        return Boolean(form.seatPreference && form.tableSize);
      case 3:
        return !needsMerge || !form.mergeTables || Boolean(form.mergeCount);
      case 4:
        return Boolean(form.policyAccepted) && !isSubmitting;
      default:
        return true;
    }
  })();

  const handleBack = () => {
    if (step === 1) {
      onOpenChange(false);
      return;
    }
    setStep((prev) => Math.max(1, (prev as number) - 1) as Step);
  };

  const handleNext = () => {
    if (step < 4) {
      const next = (step + 1) as Step;
      if (next === 4 && !bookingRefPreview) {
        setBookingRefPreview(createBookingRef());
      }
      setStep(next);
      return;
    }

    if (!bookingRefPreview || isSubmitting) return;
    setIsSubmitting(true);
    if (submitTimerRef.current !== null) window.clearTimeout(submitTimerRef.current);
    submitTimerRef.current = window.setTimeout(() => {
      setBookingRef(bookingRefPreview);
      setDidSubmit(true);
      setIsSubmitting(false);
    }, 1400);
  };

  const renderStep = () => {
    if (step === 1) {
      return (
        <div className="space-y-5">
          <div>
            <p className="text-sm font-semibold text-gray-900">How many guests?</p>
            <p className="text-xs text-gray-500">Use plus and minus. Date and time are on the same screen.</p>
          </div>

          <div className="flex items-center justify-between rounded-3xl border bg-white px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">Guests</p>
              <p className="text-xs text-gray-500">Party size for this reservation</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                  onClick={() => updateForm({ guests: Math.max(1, form.guests - 1) })}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="min-w-14 text-center">
                <p className="text-2xl font-bold text-gray-900">{form.guests}</p>
              </div>
              <button
                type="button"
                  onClick={() => updateForm({ guests: form.guests + 1 })}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {fromScan ? (
            <div className="rounded-2xl border p-3 bg-gray-50">
              <p className="text-sm font-semibold text-gray-900">Booking time</p>
              <p className="text-xs text-gray-600">This booking was initiated by scanning the restaurant QR — scheduled for the current date and time.</p>
              <p className="mt-2 text-sm font-medium text-gray-900">{form.date || "Today"} • {form.time || "Now"}</p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-gray-600">Preferred date</span>
                <Input type="date" value={form.date} onChange={(e) => updateForm({ date: e.target.value })} />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-gray-600">Preferred time</span>
                <Input type="time" value={form.time} onChange={(e) => updateForm({ time: e.target.value })} />
              </label>
            </div>
          )}
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-semibold text-gray-900">Where would you like to sit?</p>
            <p className="text-xs text-gray-500">Pick a seat preference and a table size. Both lists are scrollable.</p>
          </div>

          <div className="max-h-[38vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {availability.zones.map((zone) => {
                const selected = form.seatPreference === zone.id;
                const full = zone.available <= 0;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    disabled={full}
                    onClick={() => updateForm({ seatPreference: zone.id })}
                    className={cn(
                      "rounded-2xl border p-4 text-left transition-colors",
                      full ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-55" : selected ? "border-[#f05a28] bg-[#fff5f1]" : "border-gray-200 hover:bg-gray-50",
                    )}
                  >
                    <p className="text-sm font-semibold text-gray-900">{zone.label}</p>
                    <p className="text-xs text-gray-500">{zone.description}</p>
                    <p className="mt-2 text-xs font-semibold text-[#f05a28]">{zone.available} tables available</p>
                  </button>
                );
              })}
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-900">Table size</p>
              <p className="text-xs text-gray-500">Choose the table configuration you want.</p>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {availability.tableSizes.map((table) => {
                const selected = form.tableSize === table.id;
                const unavailable = table.available <= 0;
                return (
                  <button
                    key={table.id}
                    type="button"
                    disabled={unavailable}
                    onClick={() => updateForm({ tableSize: table.id })}
                    className={cn(
                      "rounded-2xl border p-4 text-left transition-colors",
                      unavailable ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-55" : selected ? "border-[#1f8ef1] bg-[#eef7ff]" : "border-gray-200 hover:bg-gray-50",
                    )}
                  >
                    <p className="text-sm font-semibold text-gray-900">{table.label}</p>
                    <p className="text-xs text-gray-500">{table.description}</p>
                    <p className="mt-2 text-xs font-semibold text-[#1f8ef1]">{table.available} available</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (step === 3) {
      return (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-semibold text-gray-900">Merge tables if needed</p>
            <p className="text-xs text-gray-500">Shown only when the party is large or the selected table is bigger.</p>
          </div>

          <div className="space-y-3 rounded-2xl border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">Merge adjacent tables</p>
                <p className="text-xs text-gray-500">Subject to floor layout and staff confirmation.</p>
              </div>
              <div>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.mergeTables} onChange={(e) => updateForm({ mergeTables: e.target.checked, mergeCount: e.target.checked ? form.mergeCount ?? 2 : null })} disabled={!needsMerge} />
                  <span className="text-sm text-gray-700">Enable merge</span>
                </label>
              </div>
            </div>

            {form.mergeTables ? (
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-gray-900">How many tables to merge?</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {mergeOptions.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => updateForm({ mergeCount: count })}
                        className={cn(
                          "rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                          form.mergeCount === count ? "border-[#f05a28] bg-[#fff5f1] text-[#f05a28]" : "border-gray-200 hover:bg-gray-50",
                        )}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Preferred floor</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {floorOptions.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => updateForm({ floorPreference: f })}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-sm",
                            form.floorPreference === f ? "border-[#1f8ef1] bg-[#eef7ff]" : "border-gray-200 hover:bg-gray-50",
                          )}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-gray-900">Preferred corner/area</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {cornerOptions.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateForm({ cornerPreference: c })}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-sm",
                            form.cornerPreference === c ? "border-[#1f8ef1] bg-[#eef7ff]" : "border-gray-200 hover:bg-gray-50",
                          )}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  {/* Interactive floor plan component */}
                  <FloorPlan
                    floor="Ground"
                    selected={selectedTables}
                    onToggle={(id) => {
                      if (!form.mergeTables) return;
                      setSelectedTables((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
                      updateForm({ mergeCount: selectedTables.includes(id) ? Math.max(0, (form.mergeCount ?? 0) - 1) : (form.mergeCount ?? 0) + 1 });
                    }}
                    onReplaceSelection={(ids) => {
                      if (!form.mergeTables) return;
                      setSelectedTables(ids);
                      updateForm({ mergeCount: ids.length });
                    }}
                  />

                  <div className="mt-3 flex items-center gap-2 flex-wrap">
                    {selectedTables.map((t) => (
                      <span key={t} className="inline-flex items-center gap-2 rounded-full bg-[#eef6ff] px-3 py-1 text-sm">
                        {t}
                        <button type="button" onClick={() => { setSelectedTables((prev) => prev.filter((x) => x !== t)); updateForm({ mergeCount: Math.max(0, (form.mergeCount ?? 0) - 1) }); }} className="text-xs text-gray-500">✕</button>
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        updateForm({ mergeCount: selectedTables.length || form.mergeCount });
                      }}
                      className="rounded-full bg-[#6b46c1] px-4 py-2 text-white"
                    >
                      Merge {selectedTables.length} Tables • {selectedTables.length * 2} seats
                    </button>
                  </div>
                </div>

                <label className="mt-2 block space-y-1.5">
                  <span className="text-xs font-medium text-gray-600">Special setup requests</span>
                  <textarea
                    value={form.specialRequests}
                    onChange={(e) => updateForm({ specialRequests: e.target.value })}
                    placeholder="Wheelchair access, high chair, decoration, etc."
                    className="min-h-24 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-[#f05a28]"
                  />
                </label>
              </div>
            ) : (
              <div className="rounded-2xl bg-gray-50 p-4 text-sm text-gray-600">
                No merge needed for this party size. You can still add special requests below.
                <label className="mt-4 block space-y-1.5">
                  <span className="text-xs font-medium text-gray-600">Special setup requests</span>
                  <textarea
                    value={form.specialRequests}
                    onChange={(e) => updateForm({ specialRequests: e.target.value })}
                    placeholder="Wheelchair access, high chair, decoration, etc."
                    className="min-h-24 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-[#f05a28]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (didSubmit) {
      return (
        <div className="space-y-4 rounded-3xl bg-[#f9fff9] p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-8 w-8 text-[#0f9d58]" />
            <div>
              <p className="text-lg font-semibold text-gray-900">Booking confirmed</p>
              <p className="text-sm text-gray-600">Your reservation ID is ready.</p>
            </div>
          </div>
          <div className="rounded-2xl border border-[#d8f0df] bg-white p-4">
            <p className="text-sm font-semibold text-gray-900">Reservation ID</p>
            <p className="mt-1 text-xl font-bold tracking-[0.2em] text-[#0f9d58]">{bookingRef}</p>
          </div>
          <div className="grid gap-2 rounded-2xl border border-[#d8f0df] bg-white p-4 text-sm text-gray-700 md:grid-cols-2">
            {currentSummary.map((item) => (
              <div key={item.label}>
                <p className="text-xs uppercase tracking-wide text-gray-500">{item.label}</p>
                <p className="font-medium text-gray-900">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="grid gap-3 rounded-3xl border bg-white p-4 md:grid-cols-2">
          {currentSummary.map((item) => (
            <div key={item.label} className="rounded-2xl bg-gray-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{item.label}</p>
              <p className="mt-1 text-sm font-medium text-gray-900">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-600">
          <p className="font-semibold text-gray-900">Generated booking reference</p>
          <p className="mt-1 text-lg font-bold tracking-[0.2em] text-[#f05a28]">{bookingRefPreview || createBookingRef()}</p>
        </div>

        <label className="flex items-start gap-3 rounded-2xl border border-gray-200 p-4">
          <input
            type="checkbox"
            checked={form.policyAccepted}
            onChange={(e) => updateForm({ policyAccepted: e.target.checked })}
            className="mt-1 h-4 w-4 rounded border-gray-300"
          />
          <span>
            <span className="block text-sm font-semibold text-gray-900">I agree to the cancellation policy</span>
            <span className="block text-xs text-gray-500">Free cancellation allowed until 2 hours before reservation time.</span>
          </span>
        </label>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-w-4xl flex-col gap-0 overflow-hidden p-0 max-h-[92vh]">
        <DialogHeader className="border-b bg-white px-6 py-4">
          <DialogTitle className="text-2xl">Table reservation wizard</DialogTitle>
          <p className="text-sm text-gray-500">Scan first, then book with guests, seating, optional merge, and confirm.</p>
        </DialogHeader>

        <div className="border-b bg-gray-50 px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            {stepLabels.map((label, index) => {
              const labelStep = (index + 1) as Step;
              const active = step === labelStep;
              const completed = index < completedSteps;
              return (
                <div key={label} className="flex flex-1 items-center gap-2">
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                      completed ? "border-[#0f9d58] bg-[#0f9d58] text-white" : active ? "border-[#f05a28] bg-[#fff5f1] text-[#f05a28]" : "border-gray-300 bg-white text-gray-400",
                    )}
                  >
                    {completed ? "✓" : index + 1}
                  </div>
                  <span className={cn("text-xs font-semibold", active ? "text-[#f05a28]" : completed ? "text-[#0f9d58]" : "text-gray-500")}>
                    {label}
                  </span>
                  {index < stepLabels.length - 1 && <div className="mx-1 h-px flex-1 bg-gray-200" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-white px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${step}-${selectedRestaurant?.id ?? "none"}-${didSubmit ? "done" : "pending"}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#fff8f5] p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#f05a28]">Booking for</p>
                  <p className="text-lg font-semibold text-gray-900">{selectedRestaurant?.name ?? "Restaurant"}</p>
                  <p className="text-sm text-gray-600">{selectedRestaurant?.cuisine.join(", ") ?? "Scanned restaurant"}</p>
                </div>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </div>

              {renderStep()}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between gap-3 border-t bg-white px-6 py-4">
          <Button type="button" variant="ghost" onClick={handleBack} className="gap-2">
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
          <Button
            type="button"
            onClick={handleNext}
            disabled={!canContinue}
            className="gap-2 bg-[#f05a28] text-white hover:bg-[#d94f21] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Creating booking..." : step === 4 ? "Confirm booking" : "Continue"}
            {step < 4 ? <ChevronRight className="h-4 w-4" /> : null}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TableBookingWizard;
