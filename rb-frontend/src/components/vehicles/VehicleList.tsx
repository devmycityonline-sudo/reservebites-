import { useCallback, useEffect, useState } from "react";
import { Car, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { profileApi } from "@/lib/profileApi";
import type { CustomerVehicle, VehiclePayload } from "@/types/profile";

const VEHICLE_TYPES = [
  { value: "hatchback", label: "Hatchback", icon: "🚗" },
  { value: "sedan", label: "Sedan", icon: "🚙" },
  { value: "suv", label: "SUV", icon: "🚐" },
  { value: "bike", label: "Bike", icon: "🏍️" },
];

const VEHICLE_COLORS = ["White", "Black", "Silver", "Red", "Blue", "Other"];

const emptyForm = (): VehiclePayload => ({
  vehicle_type: "sedan",
  vehicle_number: "",
  color: "White",
  nickname: "",
  is_default: false,
});

const VehicleList = () => {
  const [vehicles, setVehicles] = useState<CustomerVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerVehicle | null>(null);
  const [form, setForm] = useState<VehiclePayload>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await profileApi.listVehicles();
      setVehicles(data);
    } catch {
      toast.error("Failed to load vehicles");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm(), is_default: vehicles.length === 0 });
    setFormOpen(true);
  };

  const openEdit = (vehicle: CustomerVehicle) => {
    setEditing(vehicle);
    setForm({
      vehicle_type: vehicle.vehicle_type,
      vehicle_number: vehicle.vehicle_number,
      color: vehicle.color || "White",
      nickname: vehicle.nickname,
      is_default: vehicle.is_default,
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.vehicle_number.trim()) {
      toast.error("Vehicle number is required");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await profileApi.updateVehicle(editing.id, form);
        toast.success("Vehicle updated");
      } else {
        await profileApi.createVehicle(form);
        toast.success("Vehicle added");
      }
      setFormOpen(false);
      await load();
    } catch {
      toast.error("Could not save vehicle");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (vehicle: CustomerVehicle) => {
    const ok = await confirmAction({
      title: "Delete this vehicle?",
      description: "This vehicle will be removed from your account.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await profileApi.deleteVehicle(vehicle.id);
      toast.success("Vehicle deleted");
      await load();
    } catch {
      toast.error("Could not delete vehicle");
    }
  };

  const handleSetDefault = async (vehicle: CustomerVehicle) => {
    try {
      await profileApi.setDefaultVehicle(vehicle.id);
      await load();
    } catch {
      toast.error("Could not set default vehicle");
    }
  };

  const typeMeta = (type: string) =>
    VEHICLE_TYPES.find((t) => t.value === type.toLowerCase()) ?? VEHICLE_TYPES[1];

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {vehicles.length === 0 ? (
        <p className="text-sm text-muted-foreground">No saved vehicles yet.</p>
      ) : (
        vehicles.map((vehicle) => {
          const meta = typeMeta(vehicle.vehicle_type);
          return (
            <div key={vehicle.id} className="rounded-xl border bg-muted/30 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {meta.icon} {vehicle.color || "—"} {meta.label}
                    {vehicle.nickname ? ` · ${vehicle.nickname}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">{vehicle.vehicle_number}</p>
                  {vehicle.is_default ? (
                    <span className="mt-1 inline-block text-xs font-semibold text-[#f05a28]">Default</span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!vehicle.is_default ? (
                    <Button size="sm" variant="outline" onClick={() => void handleSetDefault(vehicle)}>
                      Set Default
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => openEdit(vehicle)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void handleDelete(vehicle)}>
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          );
        })
      )}

      <Button variant="outline" className="w-full" onClick={openAdd}>
        <Car className="mr-2 h-4 w-4" /> Add Vehicle
      </Button>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit vehicle" : "Add vehicle"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {VEHICLE_TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, vehicle_type: type.value }))}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    form.vehicle_type === type.value ? "border-[#f05a28] bg-orange-50" : ""
                  }`}
                >
                  {type.icon} {type.label}
                </button>
              ))}
            </div>
            <div>
              <Label>Vehicle number</Label>
              <Input
                value={form.vehicle_number}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_number: e.target.value.toUpperCase() }))}
              />
            </div>
            <div>
              <Label>Color</Label>
              <div className="mt-1 flex flex-wrap gap-2">
                {VEHICLE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, color }))}
                    className={`rounded-full border px-3 py-1 text-xs ${
                      form.color === color ? "border-[#f05a28] bg-orange-50" : ""
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>Nickname (optional)</Label>
              <Input
                value={form.nickname}
                onChange={(e) => setForm((f) => ({ ...f, nickname: e.target.value }))}
                placeholder="e.g. My Car"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.is_default}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, is_default: Boolean(checked) }))}
              />
              Set as default vehicle
            </label>
            <Button className="w-full bg-[#f05a28] text-white" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Saving…" : "Save vehicle"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VehicleList;
