import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ApiRequestError,
  formatDate,
  permissionsApi,
  toSnakeCase,
  type Permission,
} from '@/lib/api';

type PermissionForm = {
  name: string;
  codename: string;
  description: string;
  codenameEdited: boolean;
  applicablePanels: string[];
};

const PANEL_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'customer', label: 'Customer' },
];

const emptyForm = (): PermissionForm => ({
  name: '',
  codename: '',
  description: '',
  codenameEdited: false,
  applicablePanels: ['admin'],
});

const AdminPermissions = () => {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<PermissionForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const fetchPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await permissionsApi.list();
      setPermissions(data);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load permissions';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPermissions();
  }, [fetchPermissions]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = async (id: number) => {
    try {
      const permission = await permissionsApi.get(id);
      setEditingId(id);
      setForm({
        name: permission.name,
        codename: permission.codename,
        description: permission.description || '',
        codenameEdited: true,
        applicablePanels: permission.applicable_panels?.length
          ? permission.applicable_panels
          : ['admin'],
      });
      setDialogOpen(true);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load permission';
      toast.error(message);
    }
  };

  const handleNameChange = (name: string) => {
    setForm((prev) => ({
      ...prev,
      name,
      codename: prev.codenameEdited ? prev.codename : toSnakeCase(name),
    }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!form.codename.trim()) {
      toast.error('Codename is required');
      return;
    }
    if (form.applicablePanels.length === 0) {
      toast.error('Select at least one panel this permission applies to');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        codename: form.codename.trim(),
        description: form.description.trim() || undefined,
        applicable_panels: form.applicablePanels,
      };

      if (editingId) {
        await permissionsApi.update(editingId, payload);
        toast.success('Permission updated');
      } else {
        await permissionsApi.create(payload);
        toast.success('Permission created');
      }

      setDialogOpen(false);
      resetForm();
      await fetchPermissions();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to save permission';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    const ok = await confirmAction({
      title: `Delete permission "${name}"?`,
      description: 'This permission will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;

    try {
      await permissionsApi.delete(id);
      toast.success('Permission deleted');
      await fetchPermissions();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to delete permission';
      toast.error(message);
    }
  };

  const togglePanel = (panel: string) => {
    setForm((prev) => ({
      ...prev,
      applicablePanels: prev.applicablePanels.includes(panel)
        ? prev.applicablePanels.filter((p) => p !== panel)
        : [...prev.applicablePanels, panel],
    }));
  };

  const formatPanels = (panels: string[] | undefined) =>
    panels?.length ? panels.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(', ') : 'Admin';

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Permissions</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Define granular permissions and assign them to roles.
            </p>
          </div>
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Permission
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading permissions...
            </div>
          ) : permissions.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No permissions yet. Click &quot;Add Permission&quot; to create one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">#</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Codename</th>
                    <th className="px-4 py-3 font-medium">Panels</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {permissions.map((permission, index) => (
                    <tr key={permission.id} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3 text-muted-foreground">{index + 1}</td>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        <span className="inline-flex items-center gap-2">
                          <KeyRound className="h-4 w-4 text-primary" />
                          {permission.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">{permission.codename}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatPanels(permission.applicable_panels)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{permission.description || '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(permission.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(permission.id)} title="Edit">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleDelete(permission.id, permission.name)}
                            title="Delete"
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
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Permission' : 'Add Permission'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="perm-name">Name</Label>
              <Input
                id="perm-name"
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="perm-codename">Codename</Label>
              <Input
                id="perm-codename"
                value={form.codename}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    codename: e.target.value,
                    codenameEdited: true,
                  }))
                }
                required
              />
              <p className="text-xs text-muted-foreground">Unique identifier, e.g. users.manage</p>
            </div>

            <div className="space-y-2">
              <Label>Applicable panels *</Label>
              <p className="text-xs text-muted-foreground">
                Which role types can be assigned this permission?
              </p>
              <div className="flex flex-wrap gap-3 rounded-md border p-3">
                {PANEL_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.applicablePanels.includes(opt.value)}
                      onChange={() => togglePanel(opt.value)}
                      className="rounded border-gray-300"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="perm-description">Description</Label>
              <textarea
                id="perm-description"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                rows={3}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingId ? (
                  'Update'
                ) : (
                  'Create'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
};

export default AdminPermissions;
