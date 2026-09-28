import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  createTimeSlot,
  deleteTimeSlot,
  getBranchTimeSlotsList,
  seedTimeSlotsFromHours,
  updateTimeSlot,
} from '@/services/reservationService';
import { getBranches } from '@/services/restaurantService';
import type { TimeSlot } from '@/types/reservation';

const DAYS = [
  { value: 0, label: 'Monday' },
  { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' },
  { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' },
  { value: 5, label: 'Saturday' },
  { value: 6, label: 'Sunday' },
];

type OwnerTimeSlotsPanelProps = {
  restaurantId: number;
  branchId: number;
};

type SlotForm = {
  day_of_week: number;
  start_time: string;
  end_time: string;
  closes_next_day: boolean;
  slot_duration_minutes: number;
  max_capacity: number;
};

const defaultForm: SlotForm = {
  day_of_week: 0,
  start_time: '12:00',
  end_time: '15:00',
  closes_next_day: false,
  slot_duration_minutes: 60,
  max_capacity: 20,
};

function toForm(slot: TimeSlot): SlotForm {
  return {
    day_of_week: slot.day_of_week,
    start_time: slot.start_time.slice(0, 5),
    end_time: slot.end_time.slice(0, 5),
    closes_next_day: Boolean(slot.closes_next_day),
    slot_duration_minutes: slot.slot_duration_minutes,
    max_capacity: slot.max_capacity,
  };
}

function formatSlotWindow(slot: TimeSlot): string {
  const start = slot.start_time.slice(0, 5);
  const end = slot.end_time.slice(0, 5);
  if (slot.closes_next_day) {
    return `${start} – ${end} (+1 day)`;
  }
  return `${start} – ${end}`;
}

function hasSeedableOperatingHours(hours: unknown): boolean {
  if (!hours || typeof hours !== 'object') return false;

  for (const day of Object.values(hours as Record<string, unknown>)) {
    if (!day || typeof day !== 'object') continue;
    const dayData = day as Record<string, unknown>;
    if (dayData.is_open === false) continue;
    if (dayData.is_24_hours === true || dayData.is_open_24_hours === true) return true;

    const slots = Array.isArray(dayData.slots) ? dayData.slots : null;
    if (slots?.length) {
      for (const slot of slots) {
        if (!slot || typeof slot !== 'object') continue;
        const open = String((slot as Record<string, unknown>).open || '').slice(0, 5);
        const close = String((slot as Record<string, unknown>).close || '').slice(0, 5);
        const overnight = Boolean((slot as Record<string, unknown>).closes_next_day);
        if (open && close && (overnight || close > open)) return true;
      }
      continue;
    }

    const open = String(dayData.open || dayData.opens_at || '').slice(0, 5);
    const close = String(dayData.close || dayData.closes_at || '').slice(0, 5);
    if (open && close && close > open) return true;
  }
  return false;
}

export default function OwnerTimeSlotsPanel({ restaurantId, branchId }: OwnerTimeSlotsPanelProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SlotForm>(defaultForm);
  const [showForm, setShowForm] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);

  const { data: slots = [], isLoading } = useQuery({
    queryKey: ['owner-time-slots', restaurantId, branchId],
    queryFn: () => getBranchTimeSlotsList(restaurantId, branchId),
    enabled: restaurantId > 0 && branchId > 0,
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['owner-branches', restaurantId],
    queryFn: () => getBranches(restaurantId),
    enabled: restaurantId > 0,
  });

  const canImportFromHours = useMemo(() => {
    const branch = branches.find((row) => row.id === branchId);
    return hasSeedableOperatingHours(branch?.operating_hours);
  }, [branches, branchId]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['owner-time-slots', restaurantId, branchId] });

  const resetForm = () => {
    setForm(defaultForm);
    setEditingSlotId(null);
    setShowForm(false);
  };

  const openCreate = () => {
    setEditingSlotId(null);
    setForm(defaultForm);
    setShowForm(true);
  };

  const openEdit = (slot: TimeSlot) => {
    setEditingSlotId(slot.id);
    setForm(toForm(slot));
    setShowForm(true);
  };

  const createMutation = useMutation({
    mutationFn: () => createTimeSlot(restaurantId, branchId, form),
    onSuccess: () => {
      toast.success('Time slot created');
      resetForm();
      void invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to create slot'),
  });

  const updateMutation = useMutation({
    mutationFn: (slotId: number) => updateTimeSlot(restaurantId, branchId, slotId, form),
    onSuccess: () => {
      toast.success('Time slot updated');
      resetForm();
      void invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to update slot'),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ slot, is_active }: { slot: TimeSlot; is_active: boolean }) =>
      updateTimeSlot(restaurantId, branchId, slot.id, { is_active }),
    onSuccess: () => void invalidate(),
    onError: () => toast.error('Failed to update slot'),
  });

  const deleteMutation = useMutation({
    mutationFn: (slotId: number) => deleteTimeSlot(restaurantId, branchId, slotId),
    onSuccess: () => {
      toast.success('Time slot removed');
      if (editingSlotId != null) resetForm();
      void invalidate();
    },
    onError: () => toast.error('Failed to delete slot'),
  });

  const seedMutation = useMutation({
    mutationFn: () => seedTimeSlotsFromHours(restaurantId, branchId),
    onSuccess: (result) => {
      toast.success(
        `${result.created} time slots imported from your operating hours. Review and adjust as needed.`,
      );
      void invalidate();
    },
    onError: (error: Error) =>
      toast.error(error.message || 'Could not import operating hours.'),
  });

  const handleSave = () => {
    if (editingSlotId != null) {
      updateMutation.mutate(editingSlotId);
      return;
    }
    createMutation.mutate();
  };

  const handleDelete = async (slot: TimeSlot) => {
    const ok = await confirmAction({
      title: 'Delete this time slot?',
      description: `${slot.day_name} ${slot.start_time.slice(0, 5)} – ${slot.end_time.slice(0, 5)} will be removed.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    deleteMutation.mutate(slot.id);
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  if (!branchId) {
    return (
      <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
        Select a branch to manage reservation time slots.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Time slots</h2>
          <p className="text-sm text-muted-foreground">
            Customers can book from your opening hours by default. Add or edit custom
            slots to change times, duration, or capacity.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => {
            if (showForm && editingSlotId == null) {
              resetForm();
              return;
            }
            openCreate();
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add slot
        </Button>
      </div>

      {!isLoading && slots.length === 0 && canImportFromHours ? (
        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-orange-200 bg-orange-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-orange-800">Using opening hours as default slots</p>
            <p className="text-sm text-orange-600">
              Guests already see times from your operating hours. Import them here if you want
              to edit, add, or remove those windows.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="shrink-0 border-orange-400 text-orange-700 hover:bg-orange-100"
            disabled={seedMutation.isPending}
            onClick={() => seedMutation.mutate()}
          >
            {seedMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Import from operating hours
          </Button>
        </div>
      ) : null}

      {showForm ? (
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <p className="mb-3 text-sm font-medium text-slate-700">
            {editingSlotId != null ? 'Edit time slot' : 'Add time slot'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label>Day</Label>
              <select
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                value={form.day_of_week}
                onChange={(e) => setForm((p) => ({ ...p, day_of_week: Number(e.target.value) }))}
              >
                {DAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Start time</Label>
              <Input
                type="time"
                value={form.start_time}
                onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
              />
            </div>
            <div>
              <Label>End time</Label>
              <Input
                type="time"
                value={form.end_time}
                onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.closes_next_day}
                  onChange={(e) => setForm((p) => ({ ...p, closes_next_day: e.target.checked }))}
                />
                Closes after midnight
              </label>
            </div>
            <div>
              <Label>Slot duration (min)</Label>
              <Input
                type="number"
                min={15}
                value={form.slot_duration_minutes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, slot_duration_minutes: Number(e.target.value) || 60 }))
                }
              />
            </div>
            <div>
              <Label>Max capacity</Label>
              <Input
                type="number"
                min={1}
                value={form.max_capacity}
                onChange={(e) => setForm((p) => ({ ...p, max_capacity: Number(e.target.value) || 20 }))}
              />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="button" className="rounded-xl" disabled={saving} onClick={handleSave}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingSlotId != null ? 'Update slot' : 'Save slot'}
            </Button>
            <Button type="button" variant="ghost" onClick={resetForm}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
        </div>
      ) : slots.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <Clock className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          No custom time slots yet. Add slots so customers can book online for this branch.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Capacity</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.id} className="border-t">
                  <td className="px-4 py-3 font-medium">{slot.day_name}</td>
                  <td className="px-4 py-3">{formatSlotWindow(slot)}</td>
                  <td className="px-4 py-3">{slot.slot_duration_minutes} min</td>
                  <td className="px-4 py-3">{slot.max_capacity}</td>
                  <td className="px-4 py-3">
                    <Switch
                      checked={slot.is_active}
                      onCheckedChange={(checked) =>
                        toggleMutation.mutate({ slot, is_active: checked })
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Edit time slot"
                        onClick={() => openEdit(slot)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="text-red-600"
                        aria-label="Delete time slot"
                        onClick={() => void handleDelete(slot)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
