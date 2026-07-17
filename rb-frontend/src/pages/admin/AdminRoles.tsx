import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, Shield, Trash2 } from 'lucide-react';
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
  rolesApi,
  type Permission,
  type Role,
} from '@/lib/api';

type RoleForm = {
  name: string;
  panel: string;
  description: string;
  permissionIds: number[];
};

const PANEL_OPTIONS = [
  { value: '', label: 'Select panel…' },
  { value: 'admin', label: 'Admin — platform management' },
  { value: 'restaurant', label: 'Restaurant — partner & staff panel' },
  { value: 'delivery', label: 'Delivery — agent app' },
  { value: 'customer', label: 'Customer — ordering app' },
];

const emptyForm = (): RoleForm => ({
  name: '',
  panel: '',
  description: '',
  permissionIds: [],
});

const AdminRoles = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [panelPermissions, setPanelPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<RoleForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    try {
      const data = await rolesApi.list();
      setRoles(data);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load roles';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPanelPermissions = useCallback(async (panel: string, keepIds: number[] = []) => {
    if (!panel) {
      setPanelPermissions([]);
      return;
    }
    setLoadingPermissions(true);
    try {
      const data = await permissionsApi.list(panel);
      setPanelPermissions(data);
      const allowed = new Set(data.map((p) => p.id));
      setForm((prev) => ({
        ...prev,
        permissionIds: keepIds.filter((id) => allowed.has(id)),
      }));
    } catch {
      toast.error('Failed to load permissions for this panel');
      setPanelPermissions([]);
    } finally {
      setLoadingPermissions(false);
    }
  }, []);

  useEffect(() => {
    void fetchRoles();
  }, [fetchRoles]);

  const handlePanelChange = (panel: string) => {
    setForm((prev) => ({
      ...prev,
      panel,
      permissionIds: [],
    }));
    void loadPanelPermissions(panel, []);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setPanelPermissions([]);
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = async (id: number) => {
    try {
      const role = await rolesApi.get(id);
      const permissionIds = role.permissions.map((p) => p.id);
      setEditingId(id);
      setForm({
        name: role.name,
        panel: role.panel || '',
        description: role.description || '',
        permissionIds,
      });
      setDialogOpen(true);
      if (role.panel) {
        await loadPanelPermissions(role.panel, permissionIds);
      }
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load role';
      toast.error(message);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!form.panel) {
      toast.error('Select a panel first — permissions depend on the role type');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        panel: form.panel,
        description: form.description.trim() || undefined,
      };

      if (editingId) {
        await rolesApi.update(editingId, payload);
        await rolesApi.assignPermissions(editingId, form.permissionIds);
        toast.success('Role updated');
      } else {
        await rolesApi.create({
          ...payload,
          permission_ids: form.permissionIds,
        });
        toast.success('Role created');
      }

      setDialogOpen(false);
      resetForm();
      await fetchRoles();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to save role';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    const ok = await confirmAction({
      title: `Delete role "${name}"?`,
      description: 'This role will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;

    try {
      await rolesApi.delete(id);
      toast.success('Role deleted');
      await fetchRoles();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to delete role';
      toast.error(message);
    }
  };

  const togglePermission = (id: number) => {
    setForm((prev) => ({
      ...prev,
      permissionIds: prev.permissionIds.includes(id)
        ? prev.permissionIds.filter((pid) => pid !== id)
        : [...prev.permissionIds, id],
    }));
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Roles</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage platform roles and assign permissions to each role.
            </p>
          </div>
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Role
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading roles...
            </div>
          ) : roles.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No roles yet. Click &quot;Add Role&quot; to create one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">#</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Slug</th>
                    <th className="px-4 py-3 font-medium">Panel</th>
                    <th className="px-4 py-3 font-medium">Permissions</th>
                    <th className="px-4 py-3 font-medium">Users</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {roles.map((role, index) => (
                    <tr key={role.id} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3 text-muted-foreground">{index + 1}</td>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        <span className="inline-flex items-center gap-2">
                          <Shield className="h-4 w-4 text-primary" />
                          {role.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">{role.slug}</td>
                      <td className="px-4 py-3 capitalize">{role.panel || '—'}</td>
                      <td className="px-4 py-3">{role.permissions.length}</td>
                      <td className="px-4 py-3">{role.user_count}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(role.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(role.id)} title="Edit">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleDelete(role.id, role.name)}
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
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Role' : 'Add Role'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-name">Name</Label>
              <Input
                id="role-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="role-panel">Panel *</Label>
              <select
                id="role-panel"
                value={form.panel}
                onChange={(e) => handlePanelChange(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                required
              >
                {PANEL_OPTIONS.map((opt) => (
                  <option key={opt.value || 'none'} value={opt.value} disabled={!opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Only permissions relevant to this panel will be shown below.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="role-description">Description</Label>
              <textarea
                id="role-description"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                rows={3}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label>Permissions</Label>
              {!form.panel ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Select a panel above to see available permissions.
                </p>
              ) : loadingPermissions ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading permissions…
                </div>
              ) : panelPermissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No permissions defined for this panel yet.
                </p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                  {panelPermissions.map((permission) => (
                    <label key={permission.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.permissionIds.includes(permission.id)}
                        onChange={() => togglePermission(permission.id)}
                        className="rounded border-gray-300"
                      />
                      <span className="font-medium">{permission.name}</span>
                      <span className="text-xs text-muted-foreground">({permission.codename})</span>
                    </label>
                  ))}
                </div>
              )}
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

export default AdminRoles;
