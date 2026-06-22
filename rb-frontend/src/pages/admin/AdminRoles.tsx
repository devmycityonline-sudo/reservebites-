import { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import {
  formatDate,
  permissionsApi,
  rolesApi,
  type Permission,
  type Role,
  ApiRequestError,
} from '@/lib/api';

type RoleForm = {
  name: string;
  panel: string;
  description: string;
  permissionIds: number[];
};

const emptyForm = (): RoleForm => ({
  name: '',
  panel: '',
  description: '',
  permissionIds: [],
});

const AdminRoles = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<RoleForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await rolesApi.list();
      setRoles(data);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load roles';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPermissions = useCallback(async () => {
    try {
      const data = await permissionsApi.list();
      setAllPermissions(data);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load permissions';
      toast.error(message);
    }
  }, []);

  useEffect(() => {
    fetchRoles();
    fetchPermissions();
  }, [fetchRoles, fetchPermissions]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = async (id: number) => {
    try {
      const role = await rolesApi.get(id);
      setEditingId(id);
      setForm({
        name: role.name,
        panel: role.panel || '',
        description: role.description || '',
        permissionIds: role.permissions.map((p) => p.id),
      });
      setModalOpen(true);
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

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        panel: form.panel.trim() || undefined,
        description: form.description.trim() || undefined,
      };

      if (editingId) {
        await rolesApi.update(editingId, payload);
        await rolesApi.assignPermissions(editingId, form.permissionIds);
        toast.success('Role updated successfully');
      } else {
        await rolesApi.create({
          ...payload,
          permission_ids: form.permissionIds,
        });
        toast.success('Role created successfully');
      }

      setModalOpen(false);
      await fetchRoles();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to save role';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    if (!window.confirm(`Delete role "${name}"?`)) return;

    try {
      await rolesApi.delete(id);
      toast.success('Role deleted successfully');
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
      <div className="bg-white p-4">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-gray-900">Roles</h1>
          <button
            type="button"
            onClick={openCreate}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Add Role
          </button>
        </div>

        {loading && <p className="py-8 text-center text-sm text-gray-500">Loading roles...</p>}

        {!loading && error && (
          <p className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        )}

        {!loading && !error && roles.length === 0 && (
          <p className="py-8 text-center text-sm text-gray-500">No roles found. Click &quot;Add Role&quot; to create one.</p>
        )}

        {!loading && roles.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-200 text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="border border-gray-200 px-3 py-2 font-medium">#</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Name</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Slug</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Panel</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Permissions Count</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Users</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Created At</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((role, index) => (
                  <tr key={role.id} className="hover:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-2">{index + 1}</td>
                    <td className="border border-gray-200 px-3 py-2">{role.name}</td>
                    <td className="border border-gray-200 px-3 py-2">{role.slug}</td>
                    <td className="border border-gray-200 px-3 py-2">{role.panel || '—'}</td>
                    <td className="border border-gray-200 px-3 py-2">{role.permissions.length}</td>
                    <td className="border border-gray-200 px-3 py-2">{role.user_count}</td>
                    <td className="border border-gray-200 px-3 py-2">{formatDate(role.created_at)}</td>
                    <td className="border border-gray-200 px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => openEdit(role.id)}
                          className="rounded border border-blue-200 p-1 text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => handleDelete(role.id, role.name)}
                          className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-base font-semibold text-gray-900">
              {editingId ? 'Edit Role' : 'Add Role'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm text-gray-700">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm text-gray-700">Panel</label>
                <input
                  type="text"
                  value={form.panel}
                  onChange={(e) => setForm((prev) => ({ ...prev, panel: e.target.value }))}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm text-gray-700">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-700">Permissions</label>
                {allPermissions.length === 0 ? (
                  <p className="text-sm text-gray-500">No permissions available. Create permissions first.</p>
                ) : (
                  <div className="max-h-40 space-y-2 overflow-y-auto rounded border border-gray-200 p-3">
                    {allPermissions.map((permission) => (
                      <label key={permission.id} className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={form.permissionIds.includes(permission.id)}
                          onChange={() => togglePermission(permission.id)}
                          className="rounded border-gray-300"
                        />
                        <span>{permission.name}</span>
                        <span className="text-xs text-gray-400">({permission.codename})</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded border border-gray-800 bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPanelLayout>
  );
};

export default AdminRoles;
