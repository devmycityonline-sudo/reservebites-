import { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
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
};

const emptyForm = (): PermissionForm => ({
  name: '',
  codename: '',
  description: '',
  codenameEdited: false,
});

const AdminPermissions = () => {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<PermissionForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const fetchPermissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await permissionsApi.list();
      setPermissions(data);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to load permissions';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setModalOpen(true);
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
      });
      setModalOpen(true);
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

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        codename: form.codename.trim(),
        description: form.description.trim() || undefined,
      };

      if (editingId) {
        await permissionsApi.update(editingId, payload);
        toast.success('Permission updated successfully');
      } else {
        await permissionsApi.create(payload);
        toast.success('Permission created successfully');
      }

      setModalOpen(false);
      await fetchPermissions();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to save permission';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    if (!window.confirm(`Delete permission "${name}"?`)) return;

    try {
      await permissionsApi.delete(id);
      toast.success('Permission deleted successfully');
      await fetchPermissions();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Failed to delete permission';
      toast.error(message);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="bg-white p-4">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-gray-900">Permissions</h1>
          <button
            type="button"
            onClick={openCreate}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Add Permission
          </button>
        </div>

        {loading && <p className="py-8 text-center text-sm text-gray-500">Loading permissions...</p>}

        {!loading && error && (
          <p className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        )}

        {!loading && !error && permissions.length === 0 && (
          <p className="py-8 text-center text-sm text-gray-500">No permissions found. Click &quot;Add Permission&quot; to create one.</p>
        )}

        {!loading && permissions.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-200 text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="border border-gray-200 px-3 py-2 font-medium">#</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Name</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Codename</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Description</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Created At</th>
                  <th className="border border-gray-200 px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {permissions.map((permission, index) => (
                  <tr key={permission.id} className="hover:bg-gray-50">
                    <td className="border border-gray-200 px-3 py-2">{index + 1}</td>
                    <td className="border border-gray-200 px-3 py-2">{permission.name}</td>
                    <td className="border border-gray-200 px-3 py-2">{permission.codename}</td>
                    <td className="border border-gray-200 px-3 py-2">{permission.description || '—'}</td>
                    <td className="border border-gray-200 px-3 py-2">{formatDate(permission.created_at)}</td>
                    <td className="border border-gray-200 px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => openEdit(permission.id)}
                          className="rounded border border-blue-200 p-1 text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => handleDelete(permission.id, permission.name)}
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
          <div className="w-full max-w-md border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-base font-semibold text-gray-900">
              {editingId ? 'Edit Permission' : 'Add Permission'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm text-gray-700">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm text-gray-700">Codename</label>
                <input
                  type="text"
                  value={form.codename}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      codename: e.target.value,
                      codenameEdited: true,
                    }))
                  }
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
                  required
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

export default AdminPermissions;
