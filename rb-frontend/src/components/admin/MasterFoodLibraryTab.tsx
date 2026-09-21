import { useEffect, useRef, useState } from "react";
import {
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  masterCatalogApi,
  type MasterFoodItem,
} from "@/services/masterCatalogService";
import type { FoodCategory } from "@/services/catalogService";
import type { FoodType } from "@/types/menu";
import { cn } from "@/lib/utils";

interface MasterFoodLibraryTabProps {
  categories: FoodCategory[];
}

const FOOD_TYPES: { label: string; value: FoodType; dotColor: string }[] = [
  { label: "Veg", value: "veg", dotColor: "text-emerald-600 border-emerald-600" },
  { label: "Non-Veg", value: "non_veg", dotColor: "text-red-600 border-red-600" },
  { label: "Egg", value: "egg", dotColor: "text-amber-600 border-amber-600" },
  { label: "Vegan", value: "vegan", dotColor: "text-green-600 border-green-600" },
  { label: "Jain", value: "jain", dotColor: "text-emerald-700 border-emerald-700" },
];

export function MasterFoodLibraryTab({ categories }: MasterFoodLibraryTabProps) {
  const [items, setItems] = useState<MasterFoodItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [foodTypeFilter, setFoodTypeFilter] = useState("all");

  // Create / Edit Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MasterFoodItem | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("none");
  const [foodType, setFoodType] = useState<FoodType>("veg");

  // Multi-photo management
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newImageFiles, setNewImageFiles] = useState<File[]>([]);
  const [newFilePreviews, setNewFilePreviews] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState("");

  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<MasterFoodItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadItems = async () => {
    setLoading(true);
    try {
      const res = await masterCatalogApi.listAdmin({
        q: search.trim() || undefined,
        category: categoryFilter !== "all" ? categoryFilter : undefined,
        food_type: foodTypeFilter !== "all" ? (foodTypeFilter as FoodType) : undefined,
      });
      setItems(res.data || []);
    } catch {
      toast.error("Failed to load master food items");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadItems();
    }, 200);
    return () => clearTimeout(timer);
  }, [search, categoryFilter, foodTypeFilter]);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setCategory("none");
    setFoodType("veg");
    setExistingPhotos([]);
    setNewImageFiles([]);
    setNewFilePreviews([]);
    setNewImageUrl("");
    setDescription("");
    setTags("");
    setIsActive(true);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (item: MasterFoodItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category ? String(item.category) : "none");
    setFoodType(item.food_type);

    const photosList =
      item.photos && item.photos.length > 0
        ? [...item.photos]
        : ([item.image || item.image_url].filter(Boolean) as string[]);
    setExistingPhotos(photosList);
    setNewImageFiles([]);
    setNewFilePreviews([]);
    setNewImageUrl("");

    setDescription(item.description || "");
    setTags(Array.isArray(item.tags) ? item.tags.join(", ") : "");
    setIsActive(item.is_active);
    setDialogOpen(true);
  };

  const onFilesChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const addedFiles = Array.from(files);
    setNewImageFiles((prev) => [...prev, ...addedFiles]);
    const previews = addedFiles.map((f) => URL.createObjectURL(f));
    setNewFilePreviews((prev) => [...prev, ...previews]);
  };

  const removeExistingPhoto = (index: number) => {
    setExistingPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const removeNewFile = (index: number) => {
    setNewImageFiles((prev) => prev.filter((_, i) => i !== index));
    setNewFilePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const addImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    if (existingPhotos.includes(trimmed)) {
      toast.error("Image URL already added");
      return;
    }
    setExistingPhotos((prev) => [...prev, trimmed]);
    setNewImageUrl("");
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Food item name is required");
      return;
    }

    const totalPhotosCount = existingPhotos.length + newImageFiles.length;
    if (totalPhotosCount === 0) {
      toast.error("Please add at least one photo for this food item");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", trimmedName);
      formData.append("food_type", foodType);
      if (category !== "none") {
        formData.append("category", category);
      }
      formData.append("description", description.trim());
      formData.append("is_active", String(isActive));

      // Append existing retained photos list as JSON
      formData.append("photos", JSON.stringify(existingPhotos));

      // Primary image pointer if available
      if (existingPhotos.length > 0) {
        formData.append("image_url", existingPhotos[0]);
      } else {
        formData.append("image_url", "");
      }

      // Append newly uploaded files with unique key to prevent collisions with photos JSON
      newImageFiles.forEach((file) => {
        formData.append("photos_files", file);
      });

      const tagList = tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      formData.append("tags", JSON.stringify(tagList));

      if (editing) {
        await masterCatalogApi.updateAdmin(editing.id, formData);
        toast.success("Master food item updated");
      } else {
        await masterCatalogApi.createAdmin(formData);
        toast.success("Master food item created");
      }
      setDialogOpen(false);
      void loadItems();
    } catch (err: any) {
      const serverErr =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to save master food item";
      toast.error(serverErr);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await masterCatalogApi.deleteAdmin(deleteTarget.id);
      toast.success("Food item removed from library");
      setDeleteTarget(null);
      void loadItems();
    } catch {
      toast.error("Failed to delete master food item");
    } finally {
      setDeleting(false);
    }
  };

  const toggleActive = async (item: MasterFoodItem) => {
    try {
      const formData = new FormData();
      formData.append("is_active", String(!item.is_active));
      await masterCatalogApi.updateAdmin(item.id, formData);
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, is_active: !i.is_active } : i)),
      );
      toast.success(item.is_active ? "Item deactivated" : "Item activated");
    } catch {
      toast.error("Failed to update status");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Info & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 sm:text-lg flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-orange-500" />
            Master Food Product & Image Library
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Curate standard food items with multiple photos that automatically appear when restaurant owners add items to their menu.
          </p>
        </div>
        <Button
          onClick={openCreate}
          className="gap-2 bg-orange-500 text-white hover:bg-orange-600 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Add Master Food Item
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search master items by dish name or tag (e.g. Pizza, Dosa, Burger)…"
            className="h-10 pl-9 rounded-xl border-slate-200"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Category Filter */}
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="h-10 w-full sm:w-44 rounded-xl border-slate-200">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Food Type Filter */}
        <Select value={foodTypeFilter} onValueChange={setFoodTypeFilter}>
          <SelectTrigger className="h-10 w-full sm:w-36 rounded-xl border-slate-200">
            <SelectValue placeholder="All Diet Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Diet Types</SelectItem>
            {FOOD_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Grid of Master Food Items */}
      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <ImageIcon className="h-12 w-12 text-slate-300 mb-3" />
          <h3 className="font-semibold text-slate-800">No master food items found</h3>
          <p className="mt-1 text-xs text-slate-500 max-w-sm">
            {search || categoryFilter !== "all"
              ? "Try adjusting your search or category filter."
              : "Add your first master food item to populate the platform's auto-suggestion library."}
          </p>
          <Button onClick={openCreate} className="mt-4 gap-2 bg-orange-500 text-white hover:bg-orange-600">
            <Plus className="h-4 w-4" /> Add Food Item
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const allPhotos =
              item.photos && item.photos.length > 0
                ? item.photos
                : ([item.image || item.image_url].filter(Boolean) as string[]);
            const coverUrl = allPhotos.length > 0 ? resolveMediaUrl(allPhotos[0]) : null;

            return (
              <div
                key={item.id}
                className={cn(
                  "group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-all hover:shadow-md",
                  item.is_active ? "border-slate-200" : "border-slate-200/60 opacity-60 bg-slate-50/50",
                )}
              >
                {/* Image & Photo Count Badge */}
                <div className="relative h-36 w-full overflow-hidden bg-slate-100">
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <ImageIcon className="h-8 w-8" />
                    </div>
                  )}

                  {/* Food Type Pill */}
                  <div className="absolute left-2.5 top-2.5">
                    <span
                      className={cn(
                        "inline-flex h-5 w-5 items-center justify-center rounded-sm border bg-white/95 text-[10px] shadow-sm font-bold",
                        item.food_type === "veg"
                          ? "border-emerald-600 text-emerald-600"
                          : "border-red-600 text-red-600",
                      )}
                    >
                      ●
                    </span>
                  </div>

                  {/* Multiple photos count badge */}
                  <div className="absolute bottom-2.5 right-2.5">
                    <span className="flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-xs">
                      <Layers className="h-3 w-3 text-orange-400" />
                      {allPhotos.length} photo{allPhotos.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {/* Active status pill */}
                  <div className="absolute right-2.5 top-2.5">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs",
                        item.is_active
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-600 text-white",
                      )}
                    >
                      {item.is_active ? "Active" : "Disabled"}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="flex flex-1 flex-col p-3">
                  <div className="flex items-start justify-between gap-1">
                    <h4 className="font-semibold text-slate-900 text-sm line-clamp-1" title={item.name}>
                      {item.name}
                    </h4>
                  </div>

                  <p className="text-[11px] font-medium text-orange-600 mt-0.5">
                    {item.category_name || "Uncategorized"}
                  </p>

                  {item.description ? (
                    <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                      {item.description}
                    </p>
                  ) : null}

                  {item.tags && item.tags.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          #{t}
                        </span>
                      ))}
                      {item.tags.length > 3 ? (
                        <span className="text-[10px] text-slate-400">+{item.tags.length - 3}</span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Actions footer */}
                  <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Switch
                        checked={item.is_active}
                        onCheckedChange={() => void toggleActive(item)}
                        className="scale-75 origin-left"
                      />
                      <span className="text-[11px] text-slate-400">
                        {item.is_active ? "Live" : "Off"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-600 hover:text-orange-600"
                        onClick={() => openEdit(item)}
                        title="Edit Item & Photos"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete Item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog with Multiple Photos */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-orange-500" />
              {editing ? "Edit Master Food Item" : "Add Master Food Item"}
            </DialogTitle>
            <DialogDescription>
              Upload multiple photo styles/angles for this dish. All photos will appear as options for restaurant owners.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Dish Name */}
            <div>
              <Label className="text-xs font-semibold text-slate-700">Dish / Product Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Margherita Pizza, Butter Chicken, Masala Dosa"
                className="mt-1.5 h-10 rounded-xl"
              />
            </div>

            {/* Category & Diet Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None / Any</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Food Diet Type</Label>
                <Select value={foodType} onValueChange={(v) => setFoodType(v as FoodType)}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FOOD_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Multiple Photos Gallery Management */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-700">
                  Dish Photos Gallery ({existingPhotos.length + newImageFiles.length} photo{existingPhotos.length + newImageFiles.length === 1 ? "" : "s"}) *
                </Label>
                <span className="text-[11px] text-slate-400">Add multiple variations</span>
              </div>

              {/* Photo Thumbnails Preview Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {/* Existing photos */}
                {existingPhotos.map((photoUrl, idx) => (
                  <div
                    key={`exist-${idx}`}
                    className="group relative h-24 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-2xs"
                  >
                    <img
                      src={resolveMediaUrl(photoUrl)}
                      alt={`Photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeExistingPhoto(idx)}
                      className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white opacity-90 transition-opacity hover:bg-red-600 hover:opacity-100 shadow-sm"
                      title="Remove Photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    {idx === 0 ? (
                      <div className="absolute bottom-1 left-1 rounded bg-orange-600/90 px-1 text-[9px] font-bold text-white">
                        Cover
                      </div>
                    ) : null}
                  </div>
                ))}

                {/* Newly selected file previews */}
                {newFilePreviews.map((previewUrl, idx) => (
                  <div
                    key={`new-${idx}`}
                    className="group relative h-24 overflow-hidden rounded-xl border border-orange-300 bg-orange-50/30 shadow-2xs"
                  >
                    <img
                      src={previewUrl}
                      alt={`New upload ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeNewFile(idx)}
                      className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white opacity-90 transition-opacity hover:bg-red-600 hover:opacity-100 shadow-sm"
                      title="Remove Photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <div className="absolute bottom-1 left-1 rounded bg-emerald-600/90 px-1 text-[9px] font-bold text-white">
                      New
                    </div>
                  </div>
                ))}

                {/* Upload More Box */}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-24 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-2 text-center transition-colors hover:border-orange-400 hover:bg-orange-50/30"
                >
                  <Upload className="h-5 w-5 text-slate-400 mb-1" />
                  <span className="text-[11px] font-semibold text-slate-700">Upload Photos</span>
                  <span className="text-[9px] text-slate-400">Select multiple</span>
                </button>
              </div>

              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => onFilesChange(e.target.files)}
              />

              {/* Add direct URL */}
              <div className="flex items-center gap-2 pt-1">
                <Input
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addImageUrl();
                    }
                  }}
                  placeholder="Or paste direct image URL (https://...)"
                  className="h-9 text-xs rounded-xl flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addImageUrl}
                  className="h-9 rounded-xl text-xs"
                >
                  Add URL
                </Button>
              </div>
            </div>

            {/* Description */}
            <div>
              <Label className="text-xs font-semibold text-slate-700">Description (Optional)</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief standard description of the dish…"
                className="mt-1.5 min-h-[60px] rounded-xl text-xs"
              />
            </div>

            {/* Search Tags / Keywords */}
            <div>
              <Label className="text-xs font-semibold text-slate-700">Search Tags / Keywords (Optional)</Label>
              <Input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="comma separated, e.g. cheese, crust, italian, fast food"
                className="mt-1.5 h-10 rounded-xl text-xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Helps restaurant owners find these photos even if their dish name has a slight variation.
              </p>
            </div>

            {/* Active Toggle */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">Active for Suggestions</p>
                <p className="text-[11px] text-slate-500">Enable to show these photos in owner suggestions</p>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="gap-2 rounded-xl bg-orange-500 text-white hover:bg-orange-600"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editing ? "Save Changes" : "Create Master Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-red-600">Delete Master Food Item</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <span className="font-semibold text-slate-900">"{deleteTarget?.name}"</span> from the master library? This will not affect existing restaurant menus that have already used this photo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="gap-2 rounded-xl"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Delete Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export default MasterFoodLibraryTab;
