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
import { GripVertical, Plus, X } from "lucide-react";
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
import { driveThroughApi } from "@/services/driveThroughApi";
import type { DriveThroughSettings, PickupTimeSlot } from "@/types/driveThrough";

type SlotRow = PickupTimeSlot & { id: string };

const toSlotRows = (slots: PickupTimeSlot[]): SlotRow[] =>
  slots.map((slot, index) => ({
    ...slot,
    id: `${slot.minutes}-${slot.label}-${index}`,
  }));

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
      className={`flex items-center gap-2 rounded-xl border bg-white p-3 ${isDragging ? "opacity-70 shadow-md" : ""}`}
    >
      <button
        type="button"
        className="cursor-grab text-muted-foreground"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Input
        value={slot.label}
        onChange={(e) => onChange({ ...slot, label: e.target.value })}
        placeholder="Label"
        className="flex-1"
      />
      <Input
        type="number"
        min={1}
        value={slot.minutes}
        onChange={(e) => onChange({ ...slot, minutes: Number(e.target.value) })}
        className="w-24"
        placeholder="Min"
      />
      <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove slot">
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
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Drive-through Settings</h1>
            <p className="text-sm text-muted-foreground">
              Configure pickup slots, fees, and customer instructions.
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link to="/restaurant-panel/pickup">Back to Takeaway &amp; Drive</Link>
          </Button>
        </div>

        {settingsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading settings…</p>
        ) : (
          <div className="max-w-2xl space-y-6 rounded-2xl border bg-white p-6">
            <div className="flex items-center justify-between">
              <Label htmlFor="is_enabled">Enable drive-through</Label>
              <Switch
                id="is_enabled"
                checked={merged.is_enabled ?? true}
                onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, is_enabled: checked }))}
              />
            </div>

            <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="allow_asap">Allow ASAP pickup</Label>
                <Switch
                  id="allow_asap"
                  checked={merged.allow_asap ?? true}
                  onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, allow_asap: checked }))}
                />
              </div>
              <div>
                <Label>ASAP prep time (minutes)</Label>
                <Input
                  type="number"
                  min={merged.min_pickup_minutes ?? 1}
                  max={merged.max_pickup_minutes ?? 120}
                  value={merged.asap_prep_minutes ?? 10}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, asap_prep_minutes: Number(e.target.value) }))
                  }
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Shown to customers as &quot;ASAP (~{merged.asap_prep_minutes ?? 10} min)&quot;
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Custom pickup time slots</Label>
                <Button type="button" size="sm" variant="outline" onClick={addSlot}>
                  <Plus className="mr-1 h-4 w-4" /> Add slot
                </Button>
              </div>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {rows.map((slot, index) => (
                      <SortableSlotRow
                        key={slot.id}
                        slot={slot}
                        onChange={(next) => {
                          setSlotRows(rows.map((row, i) => (i === index ? { ...row, ...next } : row)));
                        }}
                        onRemove={() => setSlotRows(rows.filter((_, i) => i !== index))}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Min pickup (min)</Label>
                <Input
                  type="number"
                  min={1}
                  value={merged.min_pickup_minutes ?? 10}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, min_pickup_minutes: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <Label>Max pickup (min)</Label>
                <Input
                  type="number"
                  min={1}
                  value={merged.max_pickup_minutes ?? 60}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, max_pickup_minutes: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <Label>Lane fee (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={merged.lane_fee ?? "15"}
                  onChange={(e) => setDraft((prev) => ({ ...prev, lane_fee: e.target.value }))}
                />
              </div>
              <div>
                <Label>Platform fee (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={merged.platform_fee ?? "9"}
                  onChange={(e) => setDraft((prev) => ({ ...prev, platform_fee: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Preparation note for customers</Label>
              <Textarea
                value={merged.preparation_note ?? ""}
                onChange={(e) => setDraft((prev) => ({ ...prev, preparation_note: e.target.value }))}
                placeholder="e.g. Please arrive 2 min before your slot"
                rows={3}
              />
            </div>

            <Button onClick={handleSave} disabled={saveMutation.isPending || !hasChanges}>
              Save settings
            </Button>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerDriveThroughSettings;
