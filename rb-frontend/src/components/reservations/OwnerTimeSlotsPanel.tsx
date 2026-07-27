import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
  updateTimeSlot,
} from '@/services/reservationService';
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
  slot_duration_minutes: number;
  max_capacity: number;
};

const defaultForm: SlotForm = {
  day_of_week: 0,
  start_time: '12:00',
  end_time: '15:00',
  slot_duration_minutes: 60,
  max_capacity: 20,
};

function toForm(slot: TimeSlot): SlotForm {
  return {
    day_of_week: slot.day_of_week,
    start_time: slot.start_time.slice(0, 5),
    end_time: slot.end_time.slice(0, 5),
    slot_duration_minutes: slot.slot_duration_minutes,
    max_capacity: slot.max_capacity,
  };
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
            Add time slots to enable online reservations for this branch. Without custom slots,
            customers cannot book online.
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
                  <td className="px-4 py-3">
                    {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                  </td>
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
