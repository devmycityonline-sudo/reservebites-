import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Crown,
  Loader2,
  MapPinned,
  Pencil,
  Plus,
  Star,
  Store,
  Trash2,
} from "lucide-react";
import { motion } from "framer-motion";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

import OperatingHoursGrid from "@/components/restaurant-register/OperatingHoursGrid";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { INDIAN_STATES } from "@/constants/indianStates";
import {
  createBranch,
  deleteBranch,
  getBranches,
  getMyRestaurants,
  setPrimaryBranch,
  toggleBranchActive,
  updateBranch,
} from "@/services/restaurantService";
import type { Branch, BranchWrite } from "@/types/restaurant";
import { defaultOperatingHours, normalizeOperatingHours, toBackendOperatingHours, type OperatingHours } from "@/types/restaurantRegister";

const emptyBranchForm = (): BranchWrite & { operating_hours: OperatingHours } => ({
  name: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  pincode: "",
  phone: "",
  email: "",
  google_maps_link: "",
  operating_hours: defaultOperatingHours(),
  is_active: true,
});

const OwnerRestaurantsManagement = () => {
  const { restaurantId: routeRestaurantId } = useParams<{ restaurantId?: string }>();

  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState<number | null>(null);
  const [restaurantName, setRestaurantName] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchForm, setBranchForm] = useState(emptyBranchForm());
  const [branchSaving, setBranchSaving] = useState(false);

  const loadBranches = useCallback(async (id: number) => {
    const restaurantBranches = await getBranches(id);
    setBranches(restaurantBranches);
    setRestaurantId(id);
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const list = await getMyRestaurants();
        if (!list.length) {
          toast.info("No restaurant found");
          return;
        }

        const initialId = routeRestaurantId ? Number(routeRestaurantId) : list[0].id;
        const restaurant = list.find((r) => r.id === initialId) ?? list[0];
        setRestaurantName(restaurant.name);
        await loadBranches(restaurant.id);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load branches");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [loadBranches, routeRestaurantId]);

  const openBranchModal = (branch?: Branch) => {
    if (branch) {
      setEditingBranch(branch);
      setBranchForm({
        name: branch.name,
        address_line1: branch.address_line1,
        address_line2: branch.address_line2,
        city: branch.city,
        state: branch.state,
        pincode: branch.pincode,
        phone: branch.phone,
        email: branch.email,
        google_maps_link: branch.google_maps_link,
        operating_hours: normalizeOperatingHours(branch.operating_hours),
        is_active: branch.is_active,
      });
    } else {
      setEditingBranch(null);
      setBranchForm(emptyBranchForm());
    }
    setBranchModalOpen(true);
  };

  const handleSaveBranch = async () => {
    if (!restaurantId) return;
    if (!branchForm.name?.trim()) {
      toast.error("Branch name is required");
      return;
    }
    setBranchSaving(true);
    try {
      const payload = {
        ...branchForm,
        operating_hours: toBackendOperatingHours(branchForm.operating_hours),
      };
      if (editingBranch) {
        const updated = await updateBranch(restaurantId, editingBranch.id, payload);
        setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        toast.success("Branch updated");
      } else {
        const created = await createBranch(restaurantId, payload);
        setBranches((prev) => [...prev, created]);
        toast.success("Branch created");
      }
      setBranchModalOpen(false);
      await loadBranches(restaurantId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setBranchSaving(false);
    }
  };

  const handleToggleActive = async (branch: Branch) => {
    if (!restaurantId) return;
    try {
      const updated = await toggleBranchActive(restaurantId, branch.id);
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      toast.success(updated.is_active ? "Branch activated" : "Branch deactivated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle branch");
    }
  };

  const handleSetPrimary = async (branch: Branch) => {
    if (!restaurantId || branch.is_primary) return;
    try {
      const updated = await setPrimaryBranch(restaurantId, branch.id);
      setBranches((prev) =>
        prev.map((b) => ({ ...b, is_primary: b.id === updated.id })),
      );
      toast.success("Primary branch updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to set primary branch");
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (!restaurantId || branch.is_primary) return;
    if (!window.confirm(`Delete branch "${branch.name}"?`)) return;
    try {
      await deleteBranch(restaurantId, branch.id);
      setBranches((prev) => prev.filter((b) => b.id !== branch.id));
      toast.success("Branch deleted");
      await loadBranches(restaurantId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete branch");
    }
  };

  if (loading) {
    return (
      <OwnerPanelLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-orange-600">
              <Building2 className="h-3.5 w-3.5" /> Branch Hub
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-800">Branch Management</h1>
            <p className="mt-1 text-sm text-slate-500">
              {restaurantName ? `${restaurantName} · ` : ""}
              Add and manage your outlet locations.
            </p>
          </div>
          {restaurantId ? (
            <Button
              className="rounded-xl bg-orange-500 hover:bg-orange-600"
              onClick={() => openBranchModal()}
            >
              <Plus className="mr-2 h-4 w-4" /> Add Branch
            </Button>
          ) : null}
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-800">Your branches</h2>
            <p className="text-sm text-slate-500">{branches.length} branches</p>
          </div>
          <BranchTable
            branches={branches}
            onEdit={openBranchModal}
            onToggle={handleToggleActive}
            onSetPrimary={handleSetPrimary}
            onDelete={handleDeleteBranch}
          />
        </div>
      </motion.div>

      <Dialog open={branchModalOpen} onOpenChange={setBranchModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Edit Branch" : "Add Branch"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input
                value={branchForm.name || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div>
              <Label>Address line 1</Label>
              <Input
                value={branchForm.address_line1 || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, address_line1: e.target.value }))}
              />
            </div>
            <div>
              <Label>Address line 2</Label>
              <Input
                value={branchForm.address_line2 || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, address_line2: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>City</Label>
                <Input
                  value={branchForm.city || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div>
                <Label>State</Label>
                <Select
                  value={branchForm.state || ""}
                  onValueChange={(v) => setBranchForm((p) => ({ ...p, state: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATES.map((state) => (
                      <SelectItem key={state} value={state}>
                        {state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Pincode</Label>
                <Input
                  value={branchForm.pincode || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, pincode: e.target.value }))}
                />
              </div>
              <div>
                <Label>Phone</Label>
                <Input
                  value={branchForm.phone || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={branchForm.email || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div>
              <Label>Google Maps link</Label>
              <Input
                value={branchForm.google_maps_link || ""}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, google_maps_link: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="mb-2 block">Operating hours</Label>
              <OperatingHoursGrid
                value={branchForm.operating_hours}
                onChange={(operating_hours) =>
                  setBranchForm((p) => ({ ...p, operating_hours }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBranchModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-orange-500 hover:bg-orange-600"
              disabled={branchSaving}
              onClick={() => void handleSaveBranch()}
            >
              {branchSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingBranch ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

type BranchTableProps = {
  branches: Branch[];
  onEdit: (branch: Branch) => void;
  onToggle: (branch: Branch) => void;
  onSetPrimary: (branch: Branch) => void;
  onDelete: (branch: Branch) => void;
};

const BranchTable = ({
  branches,
  onEdit,
  onToggle,
  onSetPrimary,
  onDelete,
}: BranchTableProps) => {
  if (!branches.length) {
    return <p className="py-6 text-center text-sm text-slate-400">No branches yet</p>;
  }

  return (
    <div className="space-y-3">
      {branches.map((branch) => (
        <div
          key={branch.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {branch.is_primary ? (
                <Crown className="h-4 w-4 text-amber-500" />
              ) : (
                <Store className="h-4 w-4 text-slate-400" />
              )}
              <p className="font-semibold text-slate-800">{branch.name}</p>
              {branch.is_primary ? (
                <Badge className="bg-amber-100 text-amber-700">Primary</Badge>
              ) : null}
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
              <MapPinned className="h-3.5 w-3.5" />
              {branch.city}, {branch.state} · {branch.phone || "No phone"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-1.5">
              <span className="text-xs text-slate-500">Active</span>
              <Switch
                checked={branch.is_active}
                onCheckedChange={() => onToggle(branch)}
              />
            </div>
            {!branch.is_primary ? (
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => onSetPrimary(branch)}
              >
                <Star className="mr-1 h-3.5 w-3.5" /> Set primary
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg"
              onClick={() => onEdit(branch)}
            >
              <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg text-red-600 hover:bg-red-50"
              disabled={branch.is_primary}
              onClick={() => onDelete(branch)}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default OwnerRestaurantsManagement;
