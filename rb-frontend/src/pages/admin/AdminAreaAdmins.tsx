import { useState, useEffect } from "react";
import { Loader2, Plus, Pencil, Trash2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import GeoSelector from "@/components/ui/GeoSelector";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fetchAreaAdmins,
  createOrUpdateAreaAdmin,
  updateAreaAdmin,
  deleteAreaAdmin,
  type AreaAdmin,
} from "@/services/areaAdminService";

export default function AdminAreaAdmins() {
  const [admins, setAdmins] = useState<AreaAdmin[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AreaAdmin | null>(null);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadAdmins();
  }, []);

  const loadAdmins = async () => {
    try {
      const { data } = await fetchAreaAdmins();
      setAdmins(data);
    } catch (error) {
      toast.error("Failed to load area admins");
    } finally {
      setIsLoading(false);
    }
  };

  const resetGeoSelection = () => {
    setSelectedStates([]);
    setSelectedCities([]);
    setSelectedAreas([]);
  };

  const openAddDialog = () => {
    setEditingAdmin(null);
    setEmail("");
    setFullName("");
    resetGeoSelection();
    setIsDialogOpen(true);
  };

  const openEditDialog = (admin: AreaAdmin) => {
    setEditingAdmin(admin);
    setEmail(admin.email);
    setFullName(admin.full_name);
    setSelectedStates(admin.states ?? []);
    setSelectedCities(admin.cities ?? []);
    setSelectedAreas(admin.areas ?? []);
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: number) => {
    const ok = await confirmAction({
      title: 'Remove this area admin?',
      description: 'They will lose access to region restaurants.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await deleteAreaAdmin(id);
      toast.success("Removed");
      loadAdmins();
    } catch (error) {
      toast.error("Failed to delete area admin");
    }
  };

  const handleGeoChange = (states: string[], cities: string[], areas: string[]) => {
    setSelectedStates(states);
    setSelectedCities(cities);
    setSelectedAreas(areas);
  };

  const handleSave = async () => {
    if (!email || selectedStates.length === 0 || selectedCities.length === 0) {
      toast.error("Email, at least one state, and at least one city are required");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        email,
        cities: selectedCities,
        states: selectedStates,
        areas: selectedAreas,
      };

      if (editingAdmin) {
        await updateAreaAdmin(editingAdmin.id, payload);
        toast.success("Updated");
      } else {
        await createOrUpdateAreaAdmin({
          ...payload,
          full_name: fullName,
        });
        toast.success("Area admin added");
      }
      setIsDialogOpen(false);
      loadAdmins();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string } } };
      toast.error(err?.response?.data?.detail || "Failed to save area admin");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminPanelLayout title="Area Admins">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center gap-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-600">
          <ShieldCheck className="h-5 w-5 shrink-0" />
          <p>
            Only Super Admin can manage Area Admins. Area Admins can view and approve/reject restaurants in their assigned cities.
          </p>
        </div>

        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">Manage Area Admins</h2>
          <Button onClick={openAddDialog} className="bg-orange-500 hover:bg-orange-600 text-white">
            <Plus className="mr-2 h-4 w-4" /> Add Area Admin
          </Button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-900">
              <tr>
                <th className="px-6 py-4 font-medium">Email</th>
                <th className="px-6 py-4 font-medium">Full Name</th>
                <th className="px-6 py-4 font-medium">States</th>
                <th className="px-6 py-4 font-medium">Cities</th>
                <th className="px-6 py-4 font-medium">Areas</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                [1, 2, 3, 4].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-4 w-32 rounded bg-gray-200" /></td>
                    <td className="px-6 py-4"><div className="h-4 w-24 rounded bg-gray-200" /></td>
                    <td className="px-6 py-4"><div className="h-4 w-24 rounded bg-gray-200" /></td>
                    <td className="px-6 py-4"><div className="h-4 w-48 rounded bg-gray-200" /></td>
                    <td className="px-6 py-4"><div className="h-4 w-32 rounded bg-gray-200" /></td>
                    <td className="px-6 py-4 text-right"><div className="ml-auto h-8 w-16 rounded bg-gray-200" /></td>
                  </tr>
                ))
              ) : admins.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                    No area admins found.
                  </td>
                </tr>
              ) : (
                admins.map((admin) => (
                  <tr key={admin.id} className="transition-colors hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{admin.email}</td>
                    <td className="px-6 py-4">{admin.full_name}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {admin.states.map((state) => (
                          <span key={state} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                            {state}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {admin.cities.map((city) => (
                          <span key={city} className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-700">
                            {city}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {(admin.areas ?? []).length === 0 ? (
                          <span className="text-xs text-gray-400">All areas</span>
                        ) : (
                          admin.areas.map((area) => (
                            <span key={area} className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                              {area}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => openEditDialog(admin)}>
                          <Pencil className="h-4 w-4 text-gray-500" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(admin.id)}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
          onInteractOutside={(event) => {
            if ((event.target as HTMLElement).closest("[data-geo-dropdown]")) {
              event.preventDefault();
            }
          }}
        >
          <DialogHeader>
              <DialogTitle>{editingAdmin ? "Edit Area Admin" : "Add Area Admin"}</DialogTitle>
              <DialogDescription>
                Assign coverage by state, city, and optionally specific areas.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Email</label>
                <Input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                />
              </div>
              {!editingAdmin && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Full Name</label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="John Doe"
                  />
                </div>
              )}
              <GeoSelector
                selectedStates={selectedStates}
                selectedCities={selectedCities}
                selectedAreas={selectedAreas}
                onChange={handleGeoChange}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSaving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving} className="bg-orange-500 hover:bg-orange-600 text-white">
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingAdmin ? "Update" : "Add"}
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
