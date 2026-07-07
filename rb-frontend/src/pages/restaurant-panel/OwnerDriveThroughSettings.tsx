import { useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CarFront, Clock, GripVertical, IndianRupee, Loader2, Plus, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useBranchContext } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import { driveThroughApi } from "@/services/driveThroughApi";
import type { DriveThroughSettings, PickupTimeSlot } from "@/types/driveThrough";

type SlotRow = PickupTimeSlot & { id: string };

const toSlotRows = (slots: PickupTimeSlot[]): SlotRow[] =>
  slots.map((slot, index) => ({
    ...slot,
    id: `${slot.minutes}-${slot.label}-${index}`,
  }));

const SettingRow = ({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
    <div>
      <p className="text-sm font-semibold text-slate-800">{label}</p>
      {description ? <p className="text-xs text-slate-500">{description}</p> : null}
    </div>
    {children}
  </div>
);

const SectionCard = ({
  title,
  description,
  icon: Icon,
  className,
  children,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
  children: React.ReactNode;
}) => (
  <section className={cn("rounded-2xl border border-slate-100 bg-white p-5 shadow-sm", className)}>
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
    {children}
  </section>
);

function SortableSlotRow({
  slot,
  onChange,
  onRemove,
}: {
  slot: SlotRow;
  onChange: (next: PickupTimeSlot) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: slot.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm",
        isDragging && "opacity-70 shadow-md",
      )}
    >
      <button
        type="button"
        className="cursor-grab text-slate-400 hover:text-slate-600"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Input
        value={slot.label}
        onChange={(e) => onChange({ ...slot, label: e.target.value })}
        placeholder="e.g. 15 min, 30 min"
        className="h-10 flex-1 rounded-lg"
      />
      <div className="relative w-24">
        <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          type="number"
          min={1}
          value={slot.minutes}
          onChange={(e) => onChange({ ...slot, minutes: Number(e.target.value) })}
          className="h-10 rounded-lg pl-8"
          placeholder="Min"
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 text-red-500 hover:bg-red-50"
        onClick={onRemove}
        aria-label="Remove slot"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

const OwnerDriveThroughSettings = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const [draft, setDraft] = useState<Partial<DriveThroughSettings>>({});
  const [slotRows, setSlotRows] = useState<SlotRow[] | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["owner-drive-through-settings", restaurantId, branchId],
    queryFn: () => driveThroughApi.getSettings(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
  });

  const settings = settingsQuery.data;
  const merged = { ...settings, ...draft } as DriveThroughSettings;
  const rows = slotRows ?? toSlotRows(settings?.pickup_time_slots ?? []);

  const hasChanges = useMemo(() => {
    if (Object.keys(draft).length > 0) return true;
    if (!settings || slotRows === null) return false;
    const original = JSON.stringify(settings.pickup_time_slots);
    const current = JSON.stringify(rows.map(({ label, minutes }) => ({ label, minutes })));
    return original !== current;
  }, [draft, settings, slotRows, rows]);

  const saveMutation = useMutation({
    mutationFn: (data: Partial<DriveThroughSettings>) =>
      driveThroughApi.saveSettings(restaurantId!, branchId!, data),
    onSuccess: () => {
      toast.success("Drive-through settings saved");
      setDraft({});
      setSlotRows(null);
      void queryClient.invalidateQueries({ queryKey: ["owner-drive-through-settings"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSlotRows((prev) => {
      const list = prev ?? rows;
      const oldIndex = list.findIndex((row) => row.id === active.id);
      const newIndex = list.findIndex((row) => row.id === over.id);
      return arrayMove(list, oldIndex, newIndex);
    });
  };

  const addSlot = () => {
    const next: SlotRow = {
      id: `new-${Date.now()}`,
      label: "",
      minutes: merged.min_pickup_minutes ?? 15,
    };
    setSlotRows([...rows, next]);
  };

  const handleSave = () => {
    const payload: Partial<DriveThroughSettings> = {
      ...draft,
      pickup_time_slots: rows.map(({ label, minutes }) => ({ label: label.trim(), minutes })),
    };
    void saveMutation.mutateAsync(payload);
  };

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a branch to manage drive-through settings.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-4">
        {/* Compact header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-sm">
          <div className="flex min-w-0 items-center gap-2">
            <CarFront className="h-5 w-5 shrink-0 text-orange-500" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">Drive-through settings</h1>
              <p className="hidden text-xs text-slate-500 sm:block">Slots, fees, and customer instructions</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Link to="/restaurant-panel/drive-through/queue">
              <Button variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-xs">
                View queue
              </Button>
            </Link>
            <Link to="/restaurant-panel/pickup">
              <Button variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-xs">
                All orders
              </Button>
            </Link>
          </div>
        </div>

        {settingsQuery.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="General" description="Turn drive-through on or off for this branch" icon={CarFront}>
              <SettingRow label="Enable drive-through" description="Customers can order from the drive-through page">
                <Switch
                  checked={merged.is_enabled ?? true}
                  onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, is_enabled: checked }))}
                />
              </SettingRow>
            </SectionCard>

            <SectionCard
              title="ASAP pickup"
              description="Let customers order without picking a specific slot"
              icon={Clock}
            >
              <div className="space-y-3">
                <SettingRow label="Allow ASAP" description='Shows "ASAP (~X min)" option'>
                  <Switch
                    checked={merged.allow_asap ?? true}
                    onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, allow_asap: checked }))}
                  />
                </SettingRow>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    ASAP prep time (minutes)
                  </Label>
                  <Input
                    type="number"
                    min={merged.min_pickup_minutes ?? 1}
                    max={merged.max_pickup_minutes ?? 120}
                    className="h-11 rounded-xl"
                    value={merged.asap_prep_minutes ?? 10}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, asap_prep_minutes: Number(e.target.value) }))
                    }
                  />
                  <p className="text-xs text-slate-400">
                    Customers see: ASAP (~{merged.asap_prep_minutes ?? 10} min)
                  </p>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Pickup time slots"
              description="Drag to reorder · customers pick from these options"
              icon={Clock}
              className="xl:col-span-2"
            >
              <div className="space-y-3">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {rows.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
                          No custom slots yet — add one below
                        </p>
                      ) : (
                        rows.map((slot, index) => (
                          <SortableSlotRow
                            key={slot.id}
                            slot={slot}
                            onChange={(next) => {
                              setSlotRows(rows.map((row, i) => (i === index ? { ...row, ...next } : row)));
                            }}
                            onRemove={() => setSlotRows(rows.filter((_, i) => i !== index))}
                          />
                        ))
                      )}
                    </div>
                  </SortableContext>
                </DndContext>
                <Button type="button" variant="outline" className="w-full rounded-xl" onClick={addSlot}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add time slot
                </Button>
              </div>
            </SectionCard>

            <SectionCard title="Pickup window" description="Min and max minutes customers can choose" icon={Clock}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Minimum (min)
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    className="h-11 rounded-xl"
                    value={merged.min_pickup_minutes ?? 10}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, min_pickup_minutes: Number(e.target.value) }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Maximum (min)
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    className="h-11 rounded-xl"
                    value={merged.max_pickup_minutes ?? 60}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, max_pickup_minutes: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Fees" description="Added to customer bill at checkout" icon={IndianRupee}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Lane fee (₹)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="h-11 rounded-xl"
                    value={merged.lane_fee ?? "15"}
                    onChange={(e) => setDraft((prev) => ({ ...prev, lane_fee: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Platform fee (₹)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="h-11 rounded-xl"
                    value={merged.platform_fee ?? "9"}
                    onChange={(e) => setDraft((prev) => ({ ...prev, platform_fee: e.target.value }))}
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Customer note" description="Shown on the drive-through order page" className="xl:col-span-2">
              <Textarea
                value={merged.preparation_note ?? ""}
                onChange={(e) => setDraft((prev) => ({ ...prev, preparation_note: e.target.value }))}
                placeholder="e.g. Pull up to lane 1 and show your order number"
                rows={3}
                className="rounded-xl resize-none"
              />
            </SectionCard>

            <div className="flex justify-end xl:col-span-2">
            <Button
              className="h-10 rounded-lg bg-orange-500 hover:bg-orange-600"
              onClick={handleSave}
              disabled={saveMutation.isPending || !hasChanges}
            >
              {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save settings
            </Button>
            </div>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerDriveThroughSettings;
