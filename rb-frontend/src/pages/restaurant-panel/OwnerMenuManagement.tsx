import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, PenLine, Plus, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  createAddOnGroup,
  createAddOnOption,
  createMenuCategory,
  createMenuItem,
  createMenuItemVariant,
  deleteAddOnGroup,
  deleteAddOnOption,
  deleteMenuItem,
  deleteMenuItemVariant,
  deleteMenuCategory,
  getActiveBranchId,
  getAddOnGroups,
  getMenuCategories,
  getMenuItems,
  getMenuItemVariants,
  reorderMenuCategories,
  toggleMenuItemAvailability,
  updateMenuCategory,
  updateMenuItem,
  uploadMenuItemImage,
} from "@/services/menuService";
import type {
  AddOnGroup,
  FoodType,
  MenuCategory,
  MenuItem,
  MenuItemVariant,
} from "@/types/menu";

type DraftVariant = {
  tempId: string;
  name: string;
  price: string;
  is_default: boolean;
};

type DraftAddonOption = {
  tempId: string;
  name: string;
  price: string;
};

type DraftAddonGroup = {
  tempId: string;
  name: string;
  is_required: boolean;
  min_select: number;
  max_select: number;
  options: DraftAddonOption[];
};

const newTempId = () => `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const PLACEHOLDER_IMAGE =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&q=80&auto=format&fit=crop";

const FOOD_TYPES: { value: FoodType; label: string; dot: string }[] = [
  { value: "veg", label: "Veg", dot: "bg-emerald-600" },
  { value: "non_veg", label: "Non-Veg", dot: "bg-red-600" },
  { value: "egg", label: "Egg", dot: "bg-amber-500" },
  { value: "jain", label: "Jain", dot: "bg-lime-600" },
  { value: "vegan", label: "Vegan", dot: "bg-green-700" },
];

const foodTypeDot = (foodType: FoodType) =>
  FOOD_TYPES.find((f) => f.value === foodType)?.dot ?? "bg-slate-400";

type ItemFormState = {
  name: string;
  description: string;
  image: string;
  food_type: FoodType;
  base_price: string;
  discount_percent: string;
  category: string;
  is_available: boolean;
  is_featured: boolean;
  prep_time_minutes: string;
  calories: string;
  tags: string;
};

const emptyItemForm = (categoryId?: number): ItemFormState => ({
  name: "",
  description: "",
  image: "",
  food_type: "veg",
  base_price: "",
  discount_percent: "0",
  category: categoryId ? String(categoryId) : "",
  is_available: true,
  is_featured: false,
  prep_time_minutes: "",
  calories: "",
  tags: "",
});

const itemToForm = (item: MenuItem): ItemFormState => ({
  name: item.name,
  description: item.description,
  image: item.image,
  food_type: item.food_type,
  base_price: item.base_price,
  discount_percent: item.discount_percent,
  category: String(item.category),
  is_available: item.is_available,
  is_featured: item.is_featured,
  prep_time_minutes: item.prep_time_minutes != null ? String(item.prep_time_minutes) : "",
  calories: item.calories != null ? String(item.calories) : "",
  tags: (item.tags || []).join(", "),
});

const OwnerMenuManagement = () => {
  const branchId = getActiveBranchId();

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(emptyItemForm());
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [categoryNameInput, setCategoryNameInput] = useState("");
  const [deleteCategoryId, setDeleteCategoryId] = useState<number | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);

  const [variants, setVariants] = useState<MenuItemVariant[]>([]);
  const [addonGroups, setAddonGroups] = useState<AddOnGroup[]>([]);
  const [pendingVariants, setPendingVariants] = useState<DraftVariant[]>([]);
  const [pendingAddonGroups, setPendingAddonGroups] = useState<DraftAddonGroup[]>([]);
  const [variantForm, setVariantForm] = useState({ name: "", price: "", is_default: false });
  const [groupForm, setGroupForm] = useState({ name: "", is_required: false, min_select: "0", max_select: "1" });
  const [optionForms, setOptionForms] = useState<Record<string, { name: string; price: string }>>({});

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) ?? null,
    [categories, activeCategoryId],
  );

  const loadCategories = useCallback(async () => {
    if (!branchId) return;
    setLoadingCategories(true);
    try {
      const data = await getMenuCategories(branchId);
      setCategories(data);
      setActiveCategoryId((prev) => {
        if (prev && data.some((c) => c.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load categories");
    } finally {
      setLoadingCategories(false);
    }
  }, [branchId]);

  const loadItems = useCallback(async () => {
    if (!branchId || !activeCategoryId) {
      setItems([]);
      return;
    }
    setLoadingItems(true);
    try {
      const data = await getMenuItems(branchId, { category: activeCategoryId });
      setItems(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load menu items");
    } finally {
      setLoadingItems(false);
    }
  }, [branchId, activeCategoryId]);

  const loadItemExtras = useCallback(async (itemId: number) => {
    try {
      const [v, g] = await Promise.all([getMenuItemVariants(itemId), getAddOnGroups(itemId)]);
      setVariants(v);
      setAddonGroups(g);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load variants / add-ons");
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const bulkSetCategories = async (isActive: boolean) => {
    if (!branchId || categories.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        categories.map((c) => updateMenuCategory(branchId, c.id, { is_active: isActive })),
      );
      toast.success(isActive ? "All categories enabled" : "All categories disabled");
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setSaving(false);
    }
  };

  const openCreateItem = () => {
    setEditingItem(null);
    setItemForm(emptyItemForm(activeCategoryId ?? undefined));
    setImageFile(null);
    setVariants([]);
    setAddonGroups([]);
    setPendingVariants([]);
    setPendingAddonGroups([]);
    setOptionForms({});
    setItemModalOpen(true);
  };

  const openEditItem = async (item: MenuItem) => {
    setEditingItem(item);
    setItemForm(itemToForm(item));
    setImageFile(null);
    setPendingVariants([]);
    setPendingAddonGroups([]);
    setOptionForms({});
    setItemModalOpen(true);
    await loadItemExtras(item.id);
  };

  const saveItem = async () => {
    if (!branchId) return;
    if (!itemForm.name.trim() || !itemForm.base_price || !itemForm.category) {
      toast.error("Name, price, and category are required");
      return;
    }

    setSaving(true);
    try {
      let imageUrl = itemForm.image.trim();
      if (imageFile) {
        const uploaded = await uploadMenuItemImage(branchId, imageFile);
        imageUrl = uploaded.url;
      }

      const payload = {
        category: Number(itemForm.category),
        name: itemForm.name.trim(),
        description: itemForm.description.trim(),
        image: imageUrl,
        food_type: itemForm.food_type,
        base_price: itemForm.base_price,
        discount_percent: itemForm.discount_percent || "0",
        is_available: itemForm.is_available,
        is_featured: itemForm.is_featured,
        prep_time_minutes: itemForm.prep_time_minutes ? Number(itemForm.prep_time_minutes) : null,
        calories: itemForm.calories ? Number(itemForm.calories) : null,
        tags: itemForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editingItem) {
        await updateMenuItem(branchId, editingItem.id, payload);
        toast.success("Item updated");
      } else {
        const created = await createMenuItem(branchId, payload);
        for (const variant of pendingVariants) {
          await createMenuItemVariant(created.id, {
            name: variant.name,
            price: variant.price,
            is_default: variant.is_default,
          });
        }
        for (const group of pendingAddonGroups) {
          const savedGroup = await createAddOnGroup(created.id, {
            name: group.name,
            is_required: group.is_required,
            min_select: group.min_select,
            max_select: group.max_select,
          });
          for (const option of group.options) {
            await createAddOnOption(savedGroup.id, {
              name: option.name,
              price: option.price || "0",
            });
          }
        }
        toast.success("Item created");
      }
      setItemModalOpen(false);
      setImageFile(null);
      setPendingVariants([]);
      setPendingAddonGroups([]);
      await loadItems();
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save item");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!branchId) return;
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      await deleteMenuItem(branchId, item.id);
      toast.success("Item deleted");
      await loadItems();
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete item");
    }
  };

  const handleToggleStock = async (item: MenuItem) => {
    if (!branchId) return;
    try {
      await toggleMenuItemAvailability(branchId, item.id);
      await loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update availability");
    }
  };

  const moveItem = async (index: number, direction: -1 | 1) => {
    if (!branchId) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const current = items[index];
    const swap = items[targetIndex];
    setSaving(true);
    try {
      await Promise.all([
        updateMenuItem(branchId, current.id, { sort_order: swap.sort_order }),
        updateMenuItem(branchId, swap.id, { sort_order: current.sort_order }),
      ]);
      await loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reorder items");
    } finally {
      setSaving(false);
    }
  };

  const moveCategory = async (index: number, direction: -1 | 1) => {
    if (!branchId) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const payload = reordered.map((c, i) => ({ id: c.id, sort_order: i }));

    try {
      await reorderMenuCategories(branchId, payload);
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reorder categories");
    }
  };

  const openAddCategory = () => {
    setEditingCategory(null);
    setCategoryNameInput("");
    setCategoryDialogOpen(true);
  };

  const openEditCategory = (category: MenuCategory) => {
    setEditingCategory(category);
    setCategoryNameInput(category.name);
    setCategoryDialogOpen(true);
  };

  const submitCategory = async () => {
    if (!branchId) return;
    const trimmed = categoryNameInput.trim();
    if (!trimmed) {
      toast.error("Category name is required");
      return;
    }
    if (
      categories.some(
        (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase() && c.id !== editingCategory?.id,
      )
    ) {
      toast.error(`Category "${trimmed}" already exists`);
      return;
    }

    setCategorySaving(true);
    try {
      if (editingCategory) {
        await updateMenuCategory(branchId, editingCategory.id, { name: trimmed });
        toast.success("Category renamed");
      } else {
        const created = await createMenuCategory(branchId, { name: trimmed, is_active: true });
        toast.success("Category created");
        setActiveCategoryId(created.id);
      }
      setCategoryDialogOpen(false);
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save category");
    } finally {
      setCategorySaving(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!branchId || deleteCategoryId == null) return;
    setCategorySaving(true);
    try {
      await deleteMenuCategory(branchId, deleteCategoryId);
      toast.success("Category deleted");
      if (activeCategoryId === deleteCategoryId) setActiveCategoryId(null);
      setDeleteCategoryId(null);
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category");
    } finally {
      setCategorySaving(false);
    }
  };

  const toggleCategoryActive = async (category: MenuCategory, isActive: boolean) => {
    if (!branchId) return;
    try {
      await updateMenuCategory(branchId, category.id, { is_active: isActive });
      setCategories((prev) =>
        prev.map((c) => (c.id === category.id ? { ...c, is_active: isActive } : c)),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    }
  };

  const addVariant = async () => {
    if (!variantForm.name.trim() || !variantForm.price) {
      toast.error("Variant name and price are required");
      return;
    }
    if (!editingItem) {
      setPendingVariants((prev) => [
        ...prev,
        {
          tempId: newTempId(),
          name: variantForm.name.trim(),
          price: variantForm.price,
          is_default: variantForm.is_default,
        },
      ]);
      setVariantForm({ name: "", price: "", is_default: false });
      toast.success("Variant added");
      return;
    }
    try {
      await createMenuItemVariant(editingItem.id, {
        name: variantForm.name.trim(),
        price: variantForm.price,
        is_default: variantForm.is_default,
      });
      setVariantForm({ name: "", price: "", is_default: false });
      await loadItemExtras(editingItem.id);
      toast.success("Variant added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add variant");
    }
  };

  const removeVariant = async (variantKey: string) => {
    if (!editingItem) {
      setPendingVariants((prev) => prev.filter((v) => v.tempId !== variantKey));
      return;
    }
    const variantId = Number(variantKey);
    if (!window.confirm("Delete this variant?")) return;
    try {
      await deleteMenuItemVariant(editingItem.id, variantId);
      await loadItemExtras(editingItem.id);
      toast.success("Variant deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete variant");
    }
  };

  const addAddonGroup = async () => {
    if (!groupForm.name.trim()) {
      toast.error("Group name is required");
      return;
    }
    if (!editingItem) {
      const tempId = newTempId();
      setPendingAddonGroups((prev) => [
        ...prev,
        {
          tempId,
          name: groupForm.name.trim(),
          is_required: groupForm.is_required,
          min_select: Number(groupForm.min_select) || 0,
          max_select: Number(groupForm.max_select) || 1,
          options: [],
        },
      ]);
      setGroupForm({ name: "", is_required: false, min_select: "0", max_select: "1" });
      toast.success("Add-on group added");
      return;
    }
    try {
      await createAddOnGroup(editingItem.id, {
        name: groupForm.name.trim(),
        is_required: groupForm.is_required,
        min_select: Number(groupForm.min_select) || 0,
        max_select: Number(groupForm.max_select) || 1,
      });
      setGroupForm({ name: "", is_required: false, min_select: "0", max_select: "1" });
      await loadItemExtras(editingItem.id);
      toast.success("Add-on group created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create add-on group");
    }
  };

  const removeAddonGroup = async (groupKey: string) => {
    if (!editingItem) {
      setPendingAddonGroups((prev) => prev.filter((g) => g.tempId !== groupKey));
      setOptionForms((prev) => {
        const next = { ...prev };
        delete next[groupKey];
        return next;
      });
      return;
    }
    if (!window.confirm("Delete this add-on group and its options?")) return;
    try {
      await deleteAddOnGroup(editingItem.id, Number(groupKey));
      await loadItemExtras(editingItem.id);
      toast.success("Add-on group deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete add-on group");
    }
  };

  const addAddonOption = async (groupKey: string) => {
    const form = optionForms[groupKey];
    if (!form?.name.trim()) {
      toast.error("Option name is required");
      return;
    }
    if (!editingItem) {
      setPendingAddonGroups((prev) =>
        prev.map((group) =>
          group.tempId === groupKey
            ? {
                ...group,
                options: [
                  ...group.options,
                  {
                    tempId: newTempId(),
                    name: form.name.trim(),
                    price: form.price || "0",
                  },
                ],
              }
            : group,
        ),
      );
      setOptionForms((prev) => ({ ...prev, [groupKey]: { name: "", price: "" } }));
      toast.success("Option added");
      return;
    }
    try {
      await createAddOnOption(Number(groupKey), { name: form.name.trim(), price: form.price || "0" });
      setOptionForms((prev) => ({ ...prev, [groupKey]: { name: "", price: "" } }));
      await loadItemExtras(editingItem.id);
      toast.success("Option added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add option");
    }
  };

  const removeAddonOption = async (groupKey: string, optionKey: string) => {
    if (!editingItem) {
      setPendingAddonGroups((prev) =>
        prev.map((group) =>
          group.tempId === groupKey
            ? { ...group, options: group.options.filter((opt) => opt.tempId !== optionKey) }
            : group,
        ),
      );
      return;
    }
    if (!window.confirm("Delete this option?")) return;
    try {
      await deleteAddOnOption(Number(groupKey), Number(optionKey));
      await loadItemExtras(editingItem.id);
      toast.success("Option deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete option");
    }
  };

  const displayVariants = editingItem
    ? variants.map((v) => ({
        key: String(v.id),
        name: v.name,
        price: v.price,
        is_default: v.is_default,
      }))
    : pendingVariants.map((v) => ({
        key: v.tempId,
        name: v.name,
        price: v.price,
        is_default: v.is_default,
      }));

  const displayAddonGroups = editingItem
    ? addonGroups.map((g) => ({
        key: String(g.id),
        name: g.name,
        is_required: g.is_required,
        options: (g.options || []).map((opt) => ({
          key: String(opt.id),
          name: opt.name,
          price: opt.price,
        })),
      }))
    : pendingAddonGroups.map((g) => ({
        key: g.tempId,
        name: g.name,
        is_required: g.is_required,
        options: g.options.map((opt) => ({
          key: opt.tempId,
          name: opt.name,
          price: opt.price,
        })),
      }));

  if (!branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a branch from the header switcher to manage the menu.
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">Menu Management</h1>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={saving || categories.length === 0}
              onClick={() => void bulkSetCategories(true)}
            >
              Bulk Enable
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={saving || categories.length === 0}
              onClick={() => void bulkSetCategories(false)}
            >
              Bulk Disable
            </Button>
            <Button
              className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
              disabled={!activeCategoryId}
              onClick={openCreateItem}
            >
              <Plus className="mr-1 h-4 w-4" /> Add Item
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
          <div className="rounded-2xl bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-800">Categories</p>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={openAddCategory}>
                <Plus className="mr-1 h-3 w-3" /> Add
              </Button>
            </div>

            {loadingCategories ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : categories.length === 0 ? (
              <p className="px-2 py-4 text-sm text-slate-500">No categories yet. Add one to get started.</p>
            ) : (
              <div className="space-y-1">
                {categories.map((category, index) => (
                  <div key={category.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveCategoryId(category.id)}
                      className={
                        "min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-left text-sm transition-all duration-300 " +
                        (activeCategoryId === category.id
                          ? "bg-orange-50 text-orange-600 shadow-sm"
                          : "text-slate-600 hover:bg-slate-100")
                      }
                    >
                      <span className="truncate">{category.name}</span>
                    </button>
                    <Switch
                      checked={category.is_active}
                      onCheckedChange={(checked) => void toggleCategoryActive(category, checked)}
                      aria-label={`${category.is_active ? "Disable" : "Enable"} ${category.name}`}
                      className="shrink-0 scale-90"
                    />
                    <div className="flex flex-col">
                      <button
                        type="button"
                        className="text-[10px] text-slate-400 hover:text-orange-600 disabled:opacity-30"
                        disabled={index === 0}
                        onClick={() => void moveCategory(index, -1)}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        className="text-[10px] text-slate-400 hover:text-orange-600 disabled:opacity-30"
                        disabled={index === categories.length - 1}
                        onClick={() => void moveCategory(index, 1)}
                      >
                        ▼
                      </button>
                    </div>
                    <button
                      type="button"
                      className="text-slate-400 hover:text-orange-600"
                      onClick={() => openEditCategory(category)}
                      aria-label={`Edit ${category.name}`}
                    >
                      <PenLine className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="text-slate-400 hover:text-red-500"
                      onClick={() => setDeleteCategoryId(category.id)}
                      aria-label={`Delete ${category.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            {loadingItems ? (
              <div className="flex min-h-[240px] items-center justify-center rounded-2xl bg-white shadow-sm">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : !activeCategoryId ? (
              <div className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm">
                Select or create a category to view items.
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm">
                No items in {activeCategory?.name}. Click &quot;Add Item&quot; to create one.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item, index) => (
                  <motion.div
                    key={item.id}
                    whileHover={{ y: -4 }}
                    className="rounded-2xl bg-white p-3 shadow-sm transition-shadow duration-300 hover:shadow-lg hover:shadow-orange-100/60"
                  >
                    <img
                      src={item.image || PLACEHOLDER_IMAGE}
                      alt={item.name}
                      className="h-36 w-full rounded-xl object-cover"
                    />
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          ₹{item.discounted_price ?? item.base_price}
                          {Number(item.discount_percent) > 0 ? (
                            <span className="ml-1 line-through text-slate-400">₹{item.base_price}</span>
                          ) : null}
                        </p>
                      </div>
                      <span className={"mt-1 inline-flex h-3 w-3 rounded-full " + foodTypeDot(item.food_type)} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.description}</p>

                    <div className="mt-2 flex items-center justify-between text-xs">
                      <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                        <Checkbox
                          checked={item.is_available}
                          onCheckedChange={() => void handleToggleStock(item)}
                        />
                        In stock
                      </label>
                      <span className="text-slate-500">{item.variants?.length ?? 0} variants</span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg"
                        onClick={() => void openEditItem(item)}
                      >
                        <PenLine className="mr-1 h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg text-red-600 hover:bg-red-50"
                        onClick={() => void handleDeleteItem(item)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
                      </Button>
                      {index > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg"
                          onClick={() => void moveItem(index, -1)}
                        >
                          Move Up
                        </Button>
                      ) : null}
                      {index < items.length - 1 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg"
                          onClick={() => void moveItem(index, 1)}
                        >
                          Move Down
                        </Button>
                      ) : null}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto rounded-2xl border-slate-200">
          <DialogHeader>
            <DialogTitle>{editingItem ? "Edit Menu Item" : "Add Menu Item"}</DialogTitle>
          </DialogHeader>

          <Tabs defaultValue="details">
            <TabsList className="mb-4">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="variants">Variants</TabsTrigger>
              <TabsTrigger value="addons">Add-ons</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Name</Label>
                  <Input
                    value={itemForm.name}
                    onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Item name"
                  />
                </div>
                <div>
                  <Label>Base price (₹)</Label>
                  <Input
                    type="number"
                    value={itemForm.base_price}
                    onChange={(e) => setItemForm((f) => ({ ...f, base_price: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Discount %</Label>
                  <Input
                    type="number"
                    value={itemForm.discount_percent}
                    onChange={(e) => setItemForm((f) => ({ ...f, discount_percent: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Category</Label>
                  <Select
                    value={itemForm.category}
                    onValueChange={(v) => setItemForm((f) => ({ ...f, category: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Food type</Label>
                  <Select
                    value={itemForm.food_type}
                    onValueChange={(v) => setItemForm((f) => ({ ...f, food_type: v as FoodType }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FOOD_TYPES.map((ft) => (
                        <SelectItem key={ft.value} value={ft.value}>
                          {ft.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <UploadDropzone label="Item image" value={imageFile} onChange={setImageFile} />
                  {!imageFile && itemForm.image ? (
                    <img
                      src={itemForm.image}
                      alt="Current item"
                      className="mt-2 h-28 w-full rounded-xl object-cover"
                    />
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <Label>Description</Label>
                  <Textarea
                    value={itemForm.description}
                    onChange={(e) => setItemForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Prep time (mins)</Label>
                  <Input
                    type="number"
                    value={itemForm.prep_time_minutes}
                    onChange={(e) => setItemForm((f) => ({ ...f, prep_time_minutes: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Calories</Label>
                  <Input
                    type="number"
                    value={itemForm.calories}
                    onChange={(e) => setItemForm((f) => ({ ...f, calories: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Tags (comma separated)</Label>
                  <Input
                    value={itemForm.tags}
                    onChange={(e) => setItemForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="bestseller, spicy, new"
                  />
                </div>
                <div className="flex items-center gap-4 sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={itemForm.is_available}
                      onCheckedChange={(v) => setItemForm((f) => ({ ...f, is_available: Boolean(v) }))}
                    />
                    Available
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={itemForm.is_featured}
                      onCheckedChange={(v) => setItemForm((f) => ({ ...f, is_featured: Boolean(v) }))}
                    />
                    Featured
                  </label>
                </div>
              </div>
              {!editingItem ? (
                <p className="text-xs text-slate-500">
                  Variants and add-ons can be configured on the other tabs — everything saves when you click Save Item.
                </p>
              ) : null}
            </TabsContent>

            <TabsContent value="variants" className="space-y-4">
              {displayVariants.map((variant) => (
                <div
                  key={variant.key}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
                >
                  <span>
                    {variant.name} — ₹{variant.price}
                    {variant.is_default ? " (default)" : ""}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => void removeVariant(variant.key)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {displayVariants.length === 0 ? (
                <p className="text-sm text-slate-500">No variants yet. Add sizes or portions below.</p>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  placeholder="Variant name"
                  value={variantForm.name}
                  onChange={(e) => setVariantForm((f) => ({ ...f, name: e.target.value }))}
                />
                <Input
                  placeholder="Price"
                  type="number"
                  value={variantForm.price}
                  onChange={(e) => setVariantForm((f) => ({ ...f, price: e.target.value }))}
                />
                <Button onClick={() => void addVariant()}>Add variant</Button>
              </div>
            </TabsContent>

            <TabsContent value="addons" className="space-y-4">
              {displayAddonGroups.map((group) => (
                <div key={group.key} className="rounded-xl border border-slate-100 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-medium text-slate-800">
                      {group.name}
                      {group.is_required ? " (required)" : ""}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      onClick={() => void removeAddonGroup(group.key)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="space-y-1 pl-2">
                    {group.options.map((opt) => (
                      <div key={opt.key} className="flex items-center justify-between text-sm text-slate-600">
                        <span>
                          {opt.name} — ₹{opt.price}
                        </span>
                        <button
                          type="button"
                          className="text-xs text-red-500"
                          onClick={() => void removeAddonOption(group.key, opt.key)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <Input
                      placeholder="Option name"
                      value={optionForms[group.key]?.name ?? ""}
                      onChange={(e) =>
                        setOptionForms((prev) => ({
                          ...prev,
                          [group.key]: {
                            name: e.target.value,
                            price: prev[group.key]?.price ?? "",
                          },
                        }))
                      }
                    />
                    <Input
                      placeholder="Price"
                      type="number"
                      value={optionForms[group.key]?.price ?? ""}
                      onChange={(e) =>
                        setOptionForms((prev) => ({
                          ...prev,
                          [group.key]: { name: prev[group.key]?.name ?? "", price: e.target.value },
                        }))
                      }
                    />
                    <Button size="sm" onClick={() => void addAddonOption(group.key)}>
                      Add option
                    </Button>
                  </div>
                </div>
              ))}
              {displayAddonGroups.length === 0 ? (
                <p className="text-sm text-slate-500">No add-on groups yet.</p>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Group name (e.g. Extra Toppings)"
                  value={groupForm.name}
                  onChange={(e) => setGroupForm((f) => ({ ...f, name: e.target.value }))}
                />
                <Button onClick={() => void addAddonGroup()}>Add group</Button>
              </div>
            </TabsContent>
          </Tabs>

          <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setItemModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-orange-500 text-white hover:bg-orange-600"
              disabled={saving}
              onClick={() => void saveItem()}
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Item
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCategory ? "Rename category" : "Add category"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="category-name">Category name</Label>
            <Input
              id="category-name"
              value={categoryNameInput}
              onChange={(e) => setCategoryNameInput(e.target.value)}
              placeholder="e.g. Starters, Desserts"
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitCategory();
              }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCategoryDialogOpen(false)} disabled={categorySaving}>
              Cancel
            </Button>
            <Button
              className="bg-orange-500 text-white hover:bg-orange-600"
              disabled={categorySaving}
              onClick={() => void submitCategory()}
            >
              {categorySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingCategory ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteCategoryId != null}
        onOpenChange={(open) => {
          if (!open) setDeleteCategoryId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete category?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the category and all items in it. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={categorySaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={categorySaving}
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteCategory();
              }}
            >
              {categorySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </OwnerPanelLayout>
  );
};

export default OwnerMenuManagement;
