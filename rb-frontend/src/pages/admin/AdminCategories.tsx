import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { categoryApi, type FoodCategory } from "@/services/catalogService";

const PLACEHOLDER_IMG =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";

function categoryNameTaken(categories: FoodCategory[], name: string, editingId?: number) {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return categories.some(
    (category) => category.name.trim().toLowerCase() === normalized && category.id !== editingId,
  );
}

function categoryApiErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  const data = error.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    const record = data as {
      name?: string | string[];
      error?: string;
      message?: string;
      detail?: string;
    };
    if (record.error?.trim()) return record.error;
    if (record.message?.trim()) return record.message;
    if (record.name) {
      if (Array.isArray(record.name) && record.name[0]) return String(record.name[0]);
      if (typeof record.name === "string" && record.name.trim()) return record.name;
    }
    if (record.detail?.trim()) return record.detail;
  }
  return fallback;
}

export default function AdminCategories() {
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FoodCategory | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadCategories = async () => {
    try {
      const { data } = await categoryApi.list();
      setCategories(data);
    } catch {
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setNameError("");
    setImageFile(null);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (category: FoodCategory) => {
    setEditing(category);
    setName(category.name);
    setImageFile(null);
    setPreview(category.image);
    setDialogOpen(true);
  };

  const onFileChange = (file: File | null) => {
    setImageFile(file);
    if (file) {
      setPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Category name is required");
      toast.error("Category name is required");
      return;
    }
    if (categoryNameTaken(categories, trimmedName, editing?.id)) {
      setNameError("A category with this name already exists");
      toast.error("A category with this name already exists");
      return;
    }
    if (!editing && !imageFile) {
      toast.error("Category image is required");
      return;
    }
    setNameError("");
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", trimmedName);
      if (imageFile) formData.append("image", imageFile);

      if (editing) {
        await categoryApi.update(editing.id, formData);
        toast.success("Category updated");
      } else {
        await categoryApi.create(formData);
        toast.success("Category created");
      }
      setDialogOpen(false);
      resetForm();
      await loadCategories();
    } catch (error) {
      const message = categoryApiErrorMessage(
        error,
        editing ? "Failed to update category" : "Failed to create category",
      );
      if (message.toLowerCase().includes("name")) {
        setNameError(message);
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category: FoodCategory) => {
    const ok = await confirmAction({
      title: `Delete category "${category.name}"?`,
      description: 'This category will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await categoryApi.delete(category.id);
      toast.success("Category deleted");
      await loadCategories();
    } catch {
      toast.error("Failed to delete category");
    }
  };

  const handleToggleDisabled = async (category: FoodCategory, enabled: boolean) => {
    setTogglingId(category.id);
    try {
      const formData = new FormData();
      formData.append("name", category.name);
      formData.append("is_disabled", enabled ? "false" : "true");
      await categoryApi.update(category.id, formData);
      setCategories((prev) =>
        prev.map((row) => (row.id === category.id ? { ...row, is_disabled: !enabled } : row)),
      );
      toast.success(enabled ? "Category enabled" : "Category disabled");
    } catch {
      toast.error("Failed to update category status");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <AdminPanelLayout pageTitle="Categories">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Category Management</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Categories appear on the homepage &quot;What&apos;s on your mind?&quot; section. Disabled categories are hidden from customers and owners cannot enable them.
            </p>
          </div>
          <Button onClick={openCreate} className="bg-[#E8471A] hover:bg-[#d03d16] text-white">
            <Plus className="h-4 w-4 mr-2" />
            Add Category
          </Button>
        </div>

        <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : categories.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">No categories yet. Add your first one.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Image</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Name</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Enabled</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <img
                        src={category.image ? resolveMediaUrl(category.image) : PLACEHOLDER_IMG}
                        alt={category.name}
                        className="h-12 w-12 rounded-full object-cover border"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <span className={category.is_disabled ? "text-muted-foreground line-through" : ""}>
                        {category.name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Switch
                        checked={!category.is_disabled}
                        disabled={togglingId === category.id}
                        onCheckedChange={(checked) => void handleToggleDisabled(category, checked)}
                        aria-label={`${category.is_disabled ? "Enable" : "Disable"} ${category.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => openEdit(category)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => void handleDelete(category)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Category" : "Add Category"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="category-name">Category Name</Label>
              <Input
                id="category-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError("");
                }}
                placeholder="e.g. Pizza"
                className={`mt-1 ${nameError ? "border-red-500" : ""}`}
              />
              {nameError ? <p className="mt-1 text-xs text-red-500">{nameError}</p> : null}
            </div>
            <div>
              <Label>Category Image</Label>
              <div className="mt-2 flex items-center gap-4">
                <img
                  src={preview ? resolveMediaUrl(preview) : PLACEHOLDER_IMG}
                  alt="Preview"
                  className="h-16 w-16 rounded-full object-cover border"
                />
                <Input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="bg-[#E8471A] hover:bg-[#d03d16] text-white"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
