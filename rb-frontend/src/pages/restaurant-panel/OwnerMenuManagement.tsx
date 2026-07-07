import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Loader2, PenLine, Plus, Sparkles, Trash2, FileUp } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

import OwnerMenuItemDialog, {
  DEFAULT_EXTRAS_GROUP_NAME,
  emptyItemForm,
  itemToForm,
  type ItemFormState,
} from "@/components/menu/OwnerMenuItemDialog";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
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
import { useBranchContext } from "@/hooks/useBranchContext";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { useOwnerPanelContext } from "@/context/OwnerPanelContext";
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
  getAddOnGroups,
  getMenuCategories,
  getMenuItems,
  getMenuItemVariants,
  importMenuItemsCsv,
  toggleMenuGlobalCategory,
  toggleMenuItemAvailability,
  updateMenuCategory,
  updateMenuItem,
  uploadMenuItemImage,
  importMenuFromBranch,
} from "@/services/menuService";
import { categoryApi, type FoodCategory } from "@/services/catalogService";
import type {
  AddOnGroup,
  FoodType,
  MenuCategory,
  MenuItem,
  MenuItemImportResult,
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

const FOOD_TYPES: { value: FoodType; label: string; dot: string }[] = [
  { value: "veg", label: "Veg", dot: "bg-emerald-600" },
  { value: "non_veg", label: "Non-Veg", dot: "bg-red-600" },
  { value: "egg", label: "Egg", dot: "bg-amber-500" },
  { value: "jain", label: "Jain", dot: "bg-lime-600" },
  { value: "vegan", label: "Vegan", dot: "bg-green-700" },
];

const foodTypeDot = (foodType: FoodType) =>
  FOOD_TYPES.find((f) => f.value === foodType)?.dot ?? "bg-slate-400";

type DisplayCategory = {
  foodCategoryId: number;
  name: string;
  image: string | null;
  menuCategoryId: number | null;
  enabled: boolean;
};

const CATEGORY_PLACEHOLDER =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";

const SAMPLE_MENU_CSV = `category,item_name,price,description,food_type,image_url,available,discount_percent,featured,prep_time_minutes,calories,tags
Starters,Paneer Tikka,249,Smoky cottage cheese,veg,,yes,0,no,20,320,spicy
Starters,Veg Spring Roll,149,Crispy rolls,veg,,yes,10,no,,,crispy
Main Course,Butter Chicken,329,Creamy tomato gravy,non_veg,,yes,0,yes,25,450,bestseller
Beverages,Masala Chai,49,,veg,,yes,0,no,,,
Bad Row,,not-a-price,invalid,veg,,yes,0,no,,,`;

function downloadSampleMenuCsv() {
  const blob = new Blob([SAMPLE_MENU_CSV], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "menu-import-sample.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

type SortableMenuItemCardProps = {
  item: MenuItem;
  index: number;
  itemCount: number;
  reordering: boolean;
  onEdit: (item: MenuItem) => void;
  onDelete: (item: MenuItem) => void;
  onToggleStock: (item: MenuItem) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
};

function SortableMenuItemCard({
  item,
  index,
  itemCount,
  reordering,
  onEdit,
  onDelete,
  onToggleStock,
  onMoveUp,
  onMoveDown,
}: SortableMenuItemCardProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      whileHover={isDragging ? undefined : { y: -4 }}
      className={
        "rounded-2xl bg-white p-3 shadow-sm transition-shadow duration-300 hover:shadow-lg hover:shadow-orange-100/60 " +
        (isDragging ? "z-10 opacity-80 shadow-lg" : "")
      }
    >
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="inline-flex cursor-grab items-center gap-1 rounded-lg px-1 py-0.5 text-xs text-slate-500 hover:bg-slate-100 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={`Drag to reorder ${item.name}`}
          disabled={reordering}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
          <span className="hidden sm:inline">Drag</span>
        </button>
      </div>
      <img
        src={getMenuItemImage(item.image)}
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
          <Checkbox checked={item.is_available} onCheckedChange={() => onToggleStock(item)} />
          In stock
        </label>
        <span className="text-slate-500">{item.variants?.length ?? 0} variants</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        <Button size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => onEdit(item)}>
          <PenLine className="mr-1 h-3.5 w-3.5" /> Edit
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-lg text-red-600 hover:bg-red-50"
          onClick={() => onDelete(item)}
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
        </Button>
        {index > 0 ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-lg"
            disabled={reordering}
            onClick={() => onMoveUp(index)}
          >
            Move Up
          </Button>
        ) : null}
        {index < itemCount - 1 ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-lg"
            disabled={reordering}
            onClick={() => onMoveDown(index)}
          >
            Move Down
          </Button>
        ) : null}
      </div>
    </motion.div>
  );
}

const OwnerMenuManagement = () => {
  const { branchId } = useBranchContext();
  const ownerCtx = useOwnerPanelContext(true);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [globalCategories, setGlobalCategories] = useState<FoodCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(emptyItemForm());
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCustomCategory, setEditingCustomCategory] = useState<MenuCategory | null>(null);
  const [categoryNameInput, setCategoryNameInput] = useState("");
  const [deleteCategoryId, setDeleteCategoryId] = useState<number | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importSourceBranchId, setImportSourceBranchId] = useState<number | null>(null);
  const [importOverwrite, setImportOverwrite] = useState(false);
  const [importingMenu, setImportingMenu] = useState(false);

  const [variants, setVariants] = useState<MenuItemVariant[]>([]);
  const [addonGroups, setAddonGroups] = useState<AddOnGroup[]>([]);
  const [pendingVariants, setPendingVariants] = useState<DraftVariant[]>([]);
  const [pendingAddonGroups, setPendingAddonGroups] = useState<DraftAddonGroup[]>([]);
  const [variantForm, setVariantForm] = useState({ name: "", price: "", is_default: false });
  const [groupForm, setGroupForm] = useState({ name: "", is_required: false });
  const [extraForm, setExtraForm] = useState({ name: "", price: "" });
  const [optionForms, setOptionForms] = useState<Record<string, { name: string; price: string }>>({});

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<MenuItemImportResult | null>(null);

  const displayCategories = useMemo<DisplayCategory[]>(() => {
    return globalCategories.map((globalCategory) => {
      const branchCategory = categories.find((c) => c.food_category_id === globalCategory.id);
      return {
        foodCategoryId: globalCategory.id,
        name: globalCategory.name,
        image: globalCategory.image,
        menuCategoryId: branchCategory?.id ?? null,
        enabled: Boolean(branchCategory?.is_active),
      };
    });
  }, [globalCategories, categories]);

  const customCategories = useMemo(
    () => categories.filter((c) => !c.food_category_id && !c.is_platform),
    [categories],
  );

  const selectableCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories],
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) ?? null,
    [categories, activeCategoryId],
  );

  const importableBranches = useMemo(() => {
    const branches = ownerCtx?.activeRestaurant?.branches ?? [];
    return branches.filter((b) => b.id !== branchId);
  }, [ownerCtx?.activeRestaurant?.branches, branchId]);

  useEffect(() => {
    setCategories([]);
    setItems([]);
    setActiveCategoryId(null);
    setItemModalOpen(false);
    setEditingItem(null);
  }, [branchId]);

  const loadCategories = useCallback(async () => {
    if (!branchId) return;
    setLoadingCategories(true);
    try {
      const [globalRes, branchData] = await Promise.all([
        categoryApi.list(),
        getMenuCategories(branchId),
      ]);
      setGlobalCategories(globalRes.data);
      setCategories(branchData);
      setActiveCategoryId((prev) => {
        if (prev && branchData.some((c) => c.id === prev && c.is_active)) return prev;
        return branchData.find((c) => c.is_active)?.id ?? null;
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

  const handleImportCsv = async () => {
    if (!branchId || !importFile) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await importMenuItemsCsv(branchId, importFile);
      setImportResult(result);
      if (result.imported > 0) {
        await loadCategories();
        await loadItems();
      }
      if (result.failed === 0) {
        toast.success(`Imported ${result.imported} item(s)`);
      } else if (result.imported > 0) {
        toast.warning(`Imported ${result.imported}; ${result.failed} row(s) failed`);
      } else {
        toast.error("No items were imported");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const bulkSetCategories = async (isActive: boolean) => {
    if (!branchId || displayCategories.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        displayCategories.map((category) =>
          toggleMenuGlobalCategory(branchId, category.foodCategoryId, isActive),
        ),
      );
      toast.success(isActive ? "All categories enabled" : "All categories disabled");
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setSaving(false);
    }
  };

  const toggleCategoryActive = async (category: DisplayCategory, isActive: boolean) => {
    if (!branchId) return;
    try {
      const updated = await toggleMenuGlobalCategory(branchId, category.foodCategoryId, isActive);
      await loadCategories();
      if (isActive) {
        setActiveCategoryId(updated.id);
      } else if (activeCategoryId === category.menuCategoryId) {
        setActiveCategoryId(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    }
  };

  const openAddCustomCategory = () => {
    setEditingCustomCategory(null);
    setCategoryNameInput("");
    setCategoryDialogOpen(true);
  };

  const openEditCustomCategory = (category: MenuCategory) => {
    setEditingCustomCategory(category);
    setCategoryNameInput(category.name);
    setCategoryDialogOpen(true);
  };

  const submitCustomCategory = async () => {
    if (!branchId) return;
    const trimmed = categoryNameInput.trim();
    if (!trimmed) {
      toast.error("Category name is required");
      return;
    }
    const normalized = trimmed.toLowerCase();
    if (globalCategories.some((c) => c.name.trim().toLowerCase() === normalized)) {
      toast.error(`"${trimmed}" is a platform category. Enable it from Platform Categories instead.`);
      return;
    }
    if (
      categories.some(
        (c) => c.name.trim().toLowerCase() === normalized && c.id !== editingCustomCategory?.id,
      )
    ) {
      toast.error(`Category "${trimmed}" already exists on this menu`);
      return;
    }

    setCategorySaving(true);
    try {
      if (editingCustomCategory) {
        await updateMenuCategory(branchId, editingCustomCategory.id, { name: trimmed });
        toast.success("Category updated");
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

  const confirmDeleteCustomCategory = async () => {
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

  const toggleCustomCategoryActive = async (category: MenuCategory, isActive: boolean) => {
    if (!branchId) return;
    try {
      await updateMenuCategory(branchId, category.id, { is_active: isActive });
      setCategories((prev) =>
        prev.map((c) => (c.id === category.id ? { ...c, is_active: isActive } : c)),
      );
      if (!isActive && activeCategoryId === category.id) {
        setActiveCategoryId(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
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
    setExtraForm({ name: "", price: "" });
    setItemModalOpen(true);
  };

  const openImportDialog = () => {
    setImportSourceBranchId(importableBranches[0]?.id ?? null);
    setImportOverwrite(false);
    setImportDialogOpen(true);
  };

  const confirmImportMenu = async () => {
    if (!branchId || !importSourceBranchId) return;
    setImportingMenu(true);
    try {
      const result = await importMenuFromBranch(branchId, importSourceBranchId, importOverwrite);
      toast.success(
        `Imported menu. ${result.created_items} created, ${result.updated_items} updated.`,
      );
      setImportDialogOpen(false);
      await loadCategories();
      await loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import menu");
    } finally {
      setImportingMenu(false);
    }
  };

  const openEditItem = async (item: MenuItem) => {
    setEditingItem(item);
    setItemForm(itemToForm(item));
    setImageFile(null);
    setPendingVariants([]);
    setPendingAddonGroups([]);
    setOptionForms({});
    setExtraForm({ name: "", price: "" });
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

  const persistItemOrder = async (orderedItems: MenuItem[]) => {
    if (!branchId) return;
    const updates = orderedItems
      .map((item, index) => ({ item, sort_order: index }))
      .filter(({ item, sort_order }) => item.sort_order !== sort_order);
    if (updates.length === 0) return;

    setSaving(true);
    try {
      await Promise.all(
        updates.map(({ item, sort_order }) => updateMenuItem(branchId, item.id, { sort_order })),
      );
      setItems(
        orderedItems.map((item, index) => ({
          ...item,
          sort_order: index,
        })),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reorder items");
      await loadItems();
    } finally {
      setSaving(false);
    }
  };

  const handleItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((item) => item.id === active.id);
    const newIndex = items.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);
    void persistItemOrder(reordered);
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

  const isExtrasGroupName = (name: string) => name.trim().toLowerCase() === "extras";

  const ensureExtrasGroup = async (): Promise<string> => {
    if (editingItem) {
      const existing = addonGroups.find((g) => isExtrasGroupName(g.name));
      if (existing) return String(existing.id);
      const created = await createAddOnGroup(editingItem.id, {
        name: DEFAULT_EXTRAS_GROUP_NAME,
        is_required: false,
        min_select: 0,
        max_select: 1,
      });
      await loadItemExtras(editingItem.id);
      return String(created.id);
    }

    const existing = pendingAddonGroups.find((g) => isExtrasGroupName(g.name));
    if (existing) return existing.tempId;

    const tempId = newTempId();
    setPendingAddonGroups((prev) => [
      ...prev,
      {
        tempId,
        name: DEFAULT_EXTRAS_GROUP_NAME,
        is_required: false,
        min_select: 0,
        max_select: 1,
        options: [],
      },
    ]);
    return tempId;
  };

  const addExtra = async () => {
    if (!extraForm.name.trim()) {
      toast.error("Extra name is required");
      return;
    }
    try {
      const groupKey = await ensureExtrasGroup();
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
                      name: extraForm.name.trim(),
                      price: extraForm.price || "0",
                    },
                  ],
                }
              : group,
          ),
        );
      } else {
        await createAddOnOption(Number(groupKey), {
          name: extraForm.name.trim(),
          price: extraForm.price || "0",
        });
        await loadItemExtras(editingItem.id);
      }
      setExtraForm({ name: "", price: "" });
      toast.success("Extra added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add extra");
    }
  };

  const addAddonGroup = async () => {
    if (!groupForm.name.trim()) {
      toast.error("Section name is required");
      return;
    }
    if (isExtrasGroupName(groupForm.name)) {
      toast.error(`Use the Extras section above for simple add-ons. "${DEFAULT_EXTRAS_GROUP_NAME}" is reserved.`);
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
          min_select: groupForm.is_required ? 1 : 0,
          max_select: 1,
          options: [],
        },
      ]);
      setGroupForm({ name: "", is_required: false });
      toast.success("Add-on group added");
      return;
    }
    try {
      await createAddOnGroup(editingItem.id, {
        name: groupForm.name.trim(),
        is_required: groupForm.is_required,
        min_select: groupForm.is_required ? 1 : 0,
        max_select: 1,
      });
      setGroupForm({ name: "", is_required: false });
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
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-100/70 bg-white p-5 shadow-sm">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-600">
              <Sparkles className="h-3 w-3" />
              Menu builder
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-800">Menu Management</h1>
            <p className="mt-1 text-sm text-slate-500">
              Organize categories, add items, set prices and availability.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!branchId || importableBranches.length === 0}
              onClick={openImportDialog}
            >
              Import from branch
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={saving || displayCategories.length === 0}
              onClick={() => void bulkSetCategories(true)}
            >
              Bulk Enable
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={saving || displayCategories.length === 0}
              onClick={() => void bulkSetCategories(false)}
            >
              Bulk Disable
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setImportFile(null);
                setImportResult(null);
                setImportModalOpen(true);
              }}
            >
              <FileUp className="mr-1 h-4 w-4" /> Import CSV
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
          <div className="space-y-3">
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <div className="mb-2">
                <p className="text-sm font-bold text-slate-800">Platform Categories</p>
                <p className="text-[11px] text-slate-500 mt-1">Managed by admin. Enable or disable only.</p>
              </div>

              {loadingCategories ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
                </div>
              ) : displayCategories.length === 0 ? (
                <p className="px-2 py-4 text-sm text-slate-500">No platform categories yet.</p>
              ) : (
                <div className="space-y-1">
                  {displayCategories.map((category) => (
                    <div key={category.foodCategoryId} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!category.enabled || !category.menuCategoryId}
                        onClick={() => category.menuCategoryId && setActiveCategoryId(category.menuCategoryId)}
                        className={
                          "min-w-0 flex-1 flex items-center gap-2 truncate rounded-xl px-2 py-2 text-left text-sm transition-all duration-300 disabled:opacity-50 " +
                          (category.menuCategoryId && activeCategoryId === category.menuCategoryId
                            ? "bg-orange-50 text-orange-600 shadow-sm"
                            : "text-slate-600 hover:bg-slate-100")
                        }
                      >
                        <img
                          src={category.image ? resolveMediaUrl(category.image) : CATEGORY_PLACEHOLDER}
                          alt={category.name}
                          className="h-8 w-8 rounded-full object-cover shrink-0"
                        />
                        <span className="truncate capitalize">{category.name}</span>
                      </button>
                      <Switch
                        checked={category.enabled}
                        onCheckedChange={(checked) => void toggleCategoryActive(category, checked)}
                        aria-label={`${category.enabled ? "Disable" : "Enable"} ${category.name}`}
                        className="shrink-0 scale-90"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-800">Your Categories</p>
                  <p className="text-[11px] text-slate-500 mt-1">Custom categories for your menu.</p>
                </div>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={openAddCustomCategory}>
                  <Plus className="mr-1 h-3 w-3" /> Add
                </Button>
              </div>

              {loadingCategories ? null : customCategories.length === 0 ? (
                <p className="px-2 py-4 text-sm text-slate-500">No custom categories yet.</p>
              ) : (
                <div className="space-y-1">
                  {customCategories.map((category) => (
                    <div key={category.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!category.is_active}
                        onClick={() => setActiveCategoryId(category.id)}
                        className={
                          "min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-left text-sm transition-all duration-300 disabled:opacity-50 " +
                          (activeCategoryId === category.id
                            ? "bg-orange-50 text-orange-600 shadow-sm"
                            : "text-slate-600 hover:bg-slate-100")
                        }
                      >
                        <span className="truncate">{category.name}</span>
                      </button>
                      <Switch
                        checked={category.is_active}
                        onCheckedChange={(checked) => void toggleCustomCategoryActive(category, checked)}
                        aria-label={`${category.is_active ? "Disable" : "Enable"} ${category.name}`}
                        className="shrink-0 scale-90"
                      />
                      <button
                        type="button"
                        className="text-slate-400 hover:text-orange-600"
                        onClick={() => openEditCustomCategory(category)}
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
          </div>

          <div>
            {loadingItems ? (
              <div className="flex min-h-[240px] items-center justify-center rounded-2xl bg-white shadow-sm">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : !activeCategoryId ? (
              <div className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm">
                Enable a category from the list to add menu items.
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-8 py-16 text-center shadow-sm">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50">
                  <Plus className="h-7 w-7 text-orange-500" />
                </div>
                <p className="font-semibold text-slate-800">No items in {activeCategory?.name}</p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  Add your first dish with pricing, variants and add-ons.
                </p>
                <Button
                  className="mt-5 rounded-xl bg-orange-500 hover:bg-orange-600"
                  onClick={openCreateItem}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add first item
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {items.length > 1 ? (
                  <p className="text-xs text-slate-500">
                    Drag items by the grip handle to reorder. On mobile, touch and hold the grip, then drag.
                    Move Up/Down buttons remain for keyboard accessibility.
                  </p>
                ) : null}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
                  <SortableContext items={items.map((item) => item.id)} strategy={rectSortingStrategy}>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {items.map((item, index) => (
                        <SortableMenuItemCard
                          key={item.id}
                          item={item}
                          index={index}
                          itemCount={items.length}
                          reordering={saving}
                          onEdit={openEditItem}
                          onDelete={(entry) => void handleDeleteItem(entry)}
                          onToggleStock={(entry) => void handleToggleStock(entry)}
                          onMoveUp={(itemIndex) => void moveItem(itemIndex, -1)}
                          onMoveDown={(itemIndex) => void moveItem(itemIndex, 1)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <OwnerMenuItemDialog
        open={itemModalOpen}
        onOpenChange={setItemModalOpen}
        editingItem={editingItem}
        itemForm={itemForm}
        setItemForm={setItemForm}
        imageFile={imageFile}
        setImageFile={setImageFile}
        selectableCategories={selectableCategories}
        saving={saving}
        onSave={() => void saveItem()}
        displayVariants={displayVariants}
        variantForm={variantForm}
        setVariantForm={setVariantForm}
        onAddVariant={() => void addVariant()}
        onRemoveVariant={(key) => void removeVariant(key)}
        displayAddonGroups={displayAddonGroups}
        extraForm={extraForm}
        setExtraForm={setExtraForm}
        onAddExtra={() => void addExtra()}
        groupForm={groupForm}
        setGroupForm={setGroupForm}
        onAddAddonGroup={() => void addAddonGroup()}
        onRemoveAddonGroup={(key) => void removeAddonGroup(key)}
        optionForms={optionForms}
        setOptionForms={setOptionForms}
        onAddAddonOption={(key) => void addAddonOption(key)}
        onRemoveAddonOption={(groupKey, optionKey) => void removeAddonOption(groupKey, optionKey)}
      />

      <Dialog
        open={importModalOpen}
        onOpenChange={(open) => {
          setImportModalOpen(open);
          if (!open) {
            setImportFile(null);
            setImportResult(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import menu from CSV</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-600">
              Upload a CSV with columns{" "}
              <span className="font-medium">category, item_name, price</span> (required). Optional:
              description, food_type, image_url, available, discount_percent, featured,
              prep_time_minutes, calories, tags. Max 500 rows.
            </p>
            <button
              type="button"
              className="text-sm font-medium text-orange-600 hover:text-orange-700 hover:underline"
              onClick={downloadSampleMenuCsv}
            >
              Download sample CSV
            </button>
            <div className="space-y-2">
              <Label htmlFor="menu-import-file">CSV file</Label>
              <Input
                id="menu-import-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] ?? null);
                  setImportResult(null);
                }}
              />
              {importFile ? (
                <p className="text-xs text-slate-500">Selected: {importFile.name}</p>
              ) : null}
            </div>
            {importResult ? (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="font-medium text-slate-800">Import results</p>
                <p className="text-slate-600">
                  <span className="font-semibold text-emerald-700">{importResult.imported}</span> imported,{" "}
                  <span className="font-semibold text-red-700">{importResult.failed}</span> failed,{" "}
                  <span className="font-semibold text-slate-800">{importResult.categories_created}</span>{" "}
                  categories created
                </p>
                {importResult.errors.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-slate-600">
                        <tr>
                          <th className="px-2 py-1.5 font-medium">Row</th>
                          <th className="px-2 py-1.5 font-medium">Item</th>
                          <th className="px-2 py-1.5 font-medium">Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importResult.errors.map((error) => (
                          <tr key={`${error.row}-${error.message}`} className="border-t border-slate-100">
                            <td className="px-2 py-1.5 align-top text-slate-500">{error.row}</td>
                            <td className="px-2 py-1.5 align-top">
                              <div className="font-medium text-slate-800">{error.item_name || "—"}</div>
                              {error.category ? (
                                <div className="text-slate-500">{error.category}</div>
                              ) : null}
                            </td>
                            <td className="px-2 py-1.5 align-top text-red-700">{error.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportModalOpen(false)} disabled={importing}>
              {importResult ? "Close" : "Cancel"}
            </Button>
            <Button
              className="bg-orange-500 text-white hover:bg-orange-600"
              disabled={!importFile || importing}
              onClick={() => void handleImportCsv()}
            >
              {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCustomCategory ? "Edit custom category" : "Add custom category"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="category-name">Category name</Label>
            <Input
              id="category-name"
              value={categoryNameInput}
              onChange={(e) => setCategoryNameInput(e.target.value)}
              placeholder="e.g. Chef Specials, Combos"
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitCustomCategory();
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
              onClick={() => void submitCustomCategory()}
            >
              {categorySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingCustomCategory ? "Save" : "Add"}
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
            <AlertDialogTitle>Delete custom category?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the category and all items in it. Platform categories cannot be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={categorySaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={categorySaving}
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteCustomCategory();
              }}
            >
              {categorySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import menu from another branch</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label htmlFor="import-source-branch">Source branch</Label>
            <select
              id="import-source-branch"
              value={importSourceBranchId ?? ""}
              onChange={(e) => setImportSourceBranchId(Number(e.target.value))}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {importableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city || "—"})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={importOverwrite}
                onCheckedChange={(checked) => setImportOverwrite(Boolean(checked))}
              />
              Replace this branch menu before import
            </label>
            <p className="text-xs text-slate-500">
              If unchecked, items are merged by category and item name.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportDialogOpen(false)} disabled={importingMenu}>
              Cancel
            </Button>
            <Button
              className="bg-orange-500 text-white hover:bg-orange-600"
              disabled={importingMenu || !importSourceBranchId}
              onClick={() => void confirmImportMenu()}
            >
              {importingMenu ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Import menu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

export default OwnerMenuManagement;
