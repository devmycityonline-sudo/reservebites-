import { useCallback, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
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
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
  FileUp,
  Clock3,
  Flame,
  Search,
  Tag,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

import OwnerMenuItemDialog, {
  DEFAULT_EXTRAS_GROUP_NAME,
  emptyItemForm,
  itemToForm,
  type DraftComboRow,
  type ItemFormState,
} from "@/components/menu/OwnerMenuItemDialog";
import { FoodTypeIcon, FOOD_TYPE_LABELS } from "@/components/menu/FoodTypeIcon";
import {
  ALL_MENU_ITEMS_CATEGORY_ID,
  MenuCategoryPicker,
} from "@/components/menu/MenuCategoryPicker";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { confirmAction } from "@/components/ui/ConfirmDialog";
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
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { getMenuItemPriceDisplay } from "@/lib/menuItemDisplayPrice";
import { filterCategoriesByMenuSearch, filterMenuItemsBySearch } from "@/lib/menuItemSearch";
import { buildMenuItemBasePricePayload } from "@/lib/menuItemPayload";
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
  updateAddOnOption,
  updateMenuCategory,
  updateMenuItem,
  updateMenuItemVariant,
  uploadMenuItemImage,
  importMenuFromBranch,
} from "@/services/menuService";
import { categoryApi, categoryRequestApi, type CategoryRequestOwnerRow, type FoodCategory } from "@/services/catalogService";
import type {
  AddOnGroup,
  MenuCategory,
  MenuItem,
  MenuItemImportResult,
  MenuItemType,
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

const formatCurrency = (value: number) => `₹${Math.round(value)}`;

const parsePrice = (value: string | number | null | undefined): number => {
  const parsed = Number.parseFloat(String(value ?? 0));
  return Number.isFinite(parsed) ? parsed : 0;
};

type ComboMetrics = {
  componentTotal: number;
  sellingPrice: number;
  delta: number;
  deltaPercent: number;
  isDiscount: boolean;
};

const getComboMetrics = (item: MenuItem): ComboMetrics | null => {
  if (item.item_type !== "combo") return null;
  const componentTotal = (item.combo_components ?? []).reduce(
    (sum, row) => sum + parsePrice(row.line_total),
    0,
  );
  const sellingPrice = parsePrice(item.discounted_price ?? item.base_price);
  const delta = componentTotal - sellingPrice;
  const deltaPercent = componentTotal > 0 ? (Math.abs(delta) / componentTotal) * 100 : 0;
  return {
    componentTotal,
    sellingPrice,
    delta,
    deltaPercent,
    isDiscount: delta >= 0,
  };
};

const getImageGallery = (item: MenuItem): string[] => {
  const raw = (item.image ?? "").trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((entry) => String(entry)).filter(Boolean);
      }
    } catch {
      // Fallback to single URL parsing.
    }
  }
  if (raw.includes(",")) {
    const split = raw
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (split.length > 1) return split;
  }
  return [raw];
};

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
  reorderDisabled?: boolean;
  categoryLabel?: string;
  onOpenDetails: (item: MenuItem) => void;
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
  reorderDisabled = false,
  categoryLabel,
  onOpenDetails,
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

  const foodTypeLabel = FOOD_TYPE_LABELS[item.food_type];
  const comboMetrics = getComboMetrics(item);
  const priceDisplay = getMenuItemPriceDisplay({
    item_type: item.item_type,
    base_price: item.base_price,
    discounted_price: item.discounted_price,
    discount_percent: item.discount_percent,
    variants: item.variants,
  });
  const canReorder = !reorderDisabled;

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      whileHover={isDragging ? undefined : { y: -2 }}
      className={
        "rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm transition-shadow duration-200 hover:shadow-md hover:shadow-orange-100/50 " +
        (isDragging ? "z-10 opacity-80 shadow-lg" : "")
      }
    >
      <div className="flex gap-2.5">
        {canReorder ? (
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="mt-1 inline-flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Drag to reorder ${item.name}`}
            disabled={reordering}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : null}

        <button type="button" className="shrink-0" onClick={() => onOpenDetails(item)}>
          <img
            src={getMenuItemImage(item.image)}
            alt={item.name}
            className="h-16 w-16 rounded-lg object-cover sm:h-[4.5rem] sm:w-[4.5rem]"
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <button
                type="button"
                className="line-clamp-1 text-left text-sm font-semibold text-slate-800 hover:text-orange-600"
                onClick={() => onOpenDetails(item)}
              >
                {item.name}
              </button>
              {categoryLabel ? (
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {categoryLabel}
                </p>
              ) : null}
              <p className="mt-0.5 text-xs font-medium text-slate-600">
                {priceDisplay.primary}
                {priceDisplay.strikethrough ? (
                  <span className="ml-1 font-normal line-through text-slate-400">{priceDisplay.strikethrough}</span>
                ) : null}
                <span className="ml-1.5 font-normal text-slate-400">
                  · {item.variants?.length ?? 0} var
                </span>
              </p>
            </div>
            <FoodTypeIcon type={item.food_type} size="sm" title={foodTypeLabel} />
          </div>

          {item.description ? (
            <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{item.description}</p>
          ) : null}

          {item.item_type === "combo" ? (
            <div className="mt-1.5 rounded-md border border-orange-100 bg-orange-50/60 px-2 py-1 text-[10px] text-orange-800">
              <div className="flex items-center justify-between gap-2">
                <Badge className="h-4 rounded-full bg-orange-500 px-1.5 text-[9px] text-white hover:bg-orange-500">
                  Combo
                </Badge>
                <span className="font-semibold">{formatCurrency(comboMetrics?.sellingPrice ?? 0)}</span>
              </div>
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <label className="mr-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
              <Checkbox checked={item.is_available} onCheckedChange={() => onToggleStock(item)} />
              In stock
            </label>
            <Button
              size="sm"
              variant="outline"
              className="h-7 rounded-md px-2 text-xs"
              onClick={() => onEdit(item)}
            >
              <PenLine className="mr-1 h-3 w-3" /> Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 rounded-md px-2 text-xs text-red-600 hover:bg-red-50"
              onClick={() => onDelete(item)}
              aria-label={`Delete ${item.name}`}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
            {canReorder && index > 0 ? (
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-7 rounded-md p-0"
                disabled={reordering}
                onClick={() => onMoveUp(index)}
                aria-label="Move up"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {canReorder && index < itemCount - 1 ? (
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-7 rounded-md p-0"
                disabled={reordering}
                onClick={() => onMoveDown(index)}
                aria-label="Move down"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

type OwnerMenuManagementProps = {
  embeddedInStaffPanel?: boolean;
};

const OwnerMenuManagement = ({ embeddedInStaffPanel = false }: OwnerMenuManagementProps) => {
  const ownerBranch = useBranchContext();
  const staffBranch = useStaffBranchIds();
  const staffPanel = useStaffPanelProps('Menu Management');
  const branchId = embeddedInStaffPanel ? staffBranch.branchId : ownerBranch.branchId;
  const ownerCtx = useOwnerPanelContext(embeddedInStaffPanel);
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
  const [branchItems, setBranchItems] = useState<MenuItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<number>(ALL_MENU_ITEMS_CATEGORY_ID);
  const [menuSearchQuery, setMenuSearchQuery] = useState("");
  const deferredMenuSearch = useDeferredValue(menuSearchQuery);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(emptyItemForm());
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false);
  const [editingCustomCategory, setEditingCustomCategory] = useState<MenuCategory | null>(null);
  const [categoryNameInput, setCategoryNameInput] = useState("");
  const [categoryHsnInput, setCategoryHsnInput] = useState("");
  const [categoryRequests, setCategoryRequests] = useState<CategoryRequestOwnerRow[]>([]);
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
  const [itemType, setItemType] = useState<MenuItemType>("standard");
  const [comboRows, setComboRows] = useState<DraftComboRow[]>([]);
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const standardMenuItems = useMemo(
    () => branchItems.filter((item) => item.item_type !== "combo" && item.is_active),
    [branchItems],
  );

  const categoryNameById = useMemo(
    () =>
      categories.reduce<Record<number, string>>((acc, category) => {
        acc[category.id] = category.name;
        return acc;
      }, {}),
    [categories],
  );

  const comboPreviewBase = useMemo(
    () =>
      comboRows.reduce((sum, row) => {
        const item = standardMenuItems.find((entry) => entry.id === row.component_item);
        if (!item) return sum;
        const variant = row.variant ? item.variants.find((entry) => entry.id === row.variant) : null;
        const unit = variant
          ? parseFloat(variant.price)
          : parseFloat(item.discounted_price || item.base_price);
        return sum + (Number.isFinite(unit) ? unit : 0) * row.quantity;
      }, 0),
    [comboRows, standardMenuItems],
  );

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
    () => categories.filter((c) => c.food_category_id == null),
    [categories],
  );

  const pendingOrRejectedRequests = useMemo(
    () => categoryRequests.filter((request) => request.status === "pending" || request.status === "rejected"),
    [categoryRequests],
  );

  const isCategoryRequestMode = useMemo(() => {
    if (editingCustomCategory) return false;
    const trimmed = categoryNameInput.trim();
    if (!trimmed) return false;
    const normalized = trimmed.toLowerCase();
    return !globalCategories.some((category) => category.name.trim().toLowerCase() === normalized);
  }, [categoryNameInput, editingCustomCategory, globalCategories]);

  const selectableCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories],
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) ?? null,
    [categories, activeCategoryId],
  );

  const viewAllItems = activeCategoryId === ALL_MENU_ITEMS_CATEGORY_ID;
  const isSearchActive = deferredMenuSearch.trim().length > 0;
  const activeBranchItems = useMemo(
    () => branchItems.filter((item) => item.is_active),
    [branchItems],
  );

  const visibleCategories = useMemo(
    () =>
      filterCategoriesByMenuSearch(
        selectableCategories,
        activeBranchItems,
        deferredMenuSearch,
        categoryNameById,
      ),
    [selectableCategories, activeBranchItems, deferredMenuSearch, categoryNameById],
  );

  const displayItems = useMemo(() => {
    let pool = isSearchActive ? activeBranchItems : items;
    if (isSearchActive && !viewAllItems) {
      pool = pool.filter((item) => item.category === activeCategoryId);
    }
    return filterMenuItemsBySearch(pool, deferredMenuSearch, categoryNameById);
  }, [
    isSearchActive,
    activeBranchItems,
    items,
    viewAllItems,
    activeCategoryId,
    deferredMenuSearch,
    categoryNameById,
  ]);

  const showCategoryOnCards = viewAllItems || isSearchActive;
  const reorderDisabled = viewAllItems || isSearchActive;

  const selectedCategoryLabel = useMemo(() => {
    if (viewAllItems) return "All menu items";
    return activeCategory?.name ?? "Category";
  }, [viewAllItems, activeCategory?.name]);

  const categoryItemCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const item of branchItems) {
      if (!item.is_active) continue;
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [branchItems]);

  const totalActiveItemCount = useMemo(
    () => branchItems.filter((item) => item.is_active).length,
    [branchItems],
  );

  const importableBranches = useMemo(() => {
    const branches = ownerCtx?.activeRestaurant?.branches ?? [];
    return branches.filter((b) => b.id !== branchId);
  }, [branchId, ownerCtx?.activeRestaurant?.branches]);

  useEffect(() => {
    setCategories([]);
    setItems([]);
    setBranchItems([]);
    setActiveCategoryId(ALL_MENU_ITEMS_CATEGORY_ID);
    setMenuSearchQuery("");
    setItemModalOpen(false);
    setEditingItem(null);
  }, [branchId]);

  const loadCategories = useCallback(async () => {
    if (!branchId) return;
    setLoadingCategories(true);
    try {
      const [globalRes, branchData, requestsRes] = await Promise.all([
        categoryApi.list(),
        getMenuCategories(branchId),
        categoryRequestApi.listForBranch(branchId),
      ]);
      setGlobalCategories(globalRes.data);
      setCategories(branchData);
      setCategoryRequests(requestsRes.data);
      setActiveCategoryId((prev) => {
        if (prev === ALL_MENU_ITEMS_CATEGORY_ID) return prev;
        if (prev && branchData.some((c) => c.id === prev && c.is_active)) return prev;
        return ALL_MENU_ITEMS_CATEGORY_ID;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load categories");
    } finally {
      setLoadingCategories(false);
    }
  }, [branchId]);

  const loadItems = useCallback(async () => {
    if (!branchId) {
      setItems([]);
      return;
    }
    if (activeCategoryId === ALL_MENU_ITEMS_CATEGORY_ID) {
      setLoadingItems(true);
      try {
        const data = await getMenuItems(branchId);
        setItems(data);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load menu items");
      } finally {
        setLoadingItems(false);
      }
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

  const loadBranchItems = useCallback(async () => {
    if (!branchId) {
      setBranchItems([]);
      return;
    }
    try {
      const data = await getMenuItems(branchId);
      setBranchItems(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load branch menu items");
    }
  }, [branchId]);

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

  useEffect(() => {
    void loadBranchItems();
  }, [loadBranchItems]);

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
    if (!branchId) return;

    // Admin/platform categories (FoodCategory list) + restaurant-owned custom categories.
    const platformToUpdate = displayCategories.filter((category) => category.enabled !== isActive);
    const customToUpdate = categories.filter(
      (category) => category.food_category_id == null && Boolean(category.is_active) !== isActive,
    );

    if (platformToUpdate.length === 0 && customToUpdate.length === 0) {
      toast.success(isActive ? "All categories are already enabled" : "All categories are already disabled");
      return;
    }

    // Flip every branch category switch immediately (admin-linked + restaurant custom).
    setCategories((prev) => prev.map((category) => ({ ...category, is_active: isActive })));

    setSaving(true);
    try {
      const results = await Promise.allSettled([
        ...platformToUpdate.map((category) =>
          toggleMenuGlobalCategory(branchId, category.foodCategoryId, isActive),
        ),
        ...customToUpdate.map((category) =>
          updateMenuCategory(branchId, category.id, { is_active: isActive }),
        ),
      ]);

      const failed = results.filter((result) => result.status === "rejected");
      await loadCategories();

      if (failed.length > 0) {
        const firstError = failed[0];
        const message =
          firstError.status === "rejected" && firstError.reason instanceof Error
            ? firstError.reason.message
            : "Some categories could not be updated";
        toast.error(message);
        return;
      }

      if (!isActive) {
        setActiveCategoryId(ALL_MENU_ITEMS_CATEGORY_ID);
      }
      toast.success(
        isActive
          ? `All categories enabled (${platformToUpdate.length + customToUpdate.length})`
          : `All categories disabled (${platformToUpdate.length + customToUpdate.length})`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
      await loadCategories();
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
        setActiveCategoryId(ALL_MENU_ITEMS_CATEGORY_ID);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    }
  };

  const openAddCustomCategory = () => {
    setEditingCustomCategory(null);
    setCategoryNameInput("");
    setCategoryHsnInput("");
    setCategoryDialogOpen(true);
  };

  const openEditCustomCategory = (category: MenuCategory) => {
    setEditingCustomCategory(category);
    setCategoryNameInput(category.name);
    setCategoryHsnInput("");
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
      toast.error(`"${trimmed}" already exists. Pick a different name or enable it from Manage categories.`);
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
      } else if (isCategoryRequestMode) {
        await categoryRequestApi.create({
          requested_name: trimmed,
          requested_hsn: categoryHsnInput.trim(),
          branch_id: branchId,
        });
        toast.success("Category request submitted for admin review");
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
      if (activeCategoryId === deleteCategoryId) setActiveCategoryId(ALL_MENU_ITEMS_CATEGORY_ID);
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
        setActiveCategoryId(ALL_MENU_ITEMS_CATEGORY_ID);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    }
  };

  const openCreateItem = () => {
    setEditingItem(null);
    setItemType("standard");
    setComboRows([]);
    const prefillCategory =
      activeCategoryId && activeCategoryId !== ALL_MENU_ITEMS_CATEGORY_ID ? activeCategoryId : undefined;
    setItemForm(emptyItemForm(prefillCategory));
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
    setItemType(item.item_type ?? "standard");
    setComboRows(
      (item.combo_components ?? []).map((component) => ({
        tempId: newTempId(),
        component_item: component.component_item,
        quantity: component.quantity,
        variant: component.variant ?? null,
      })),
    );
    setItemForm(itemToForm(item));
    setImageFile(null);
    setPendingVariants([]);
    setPendingAddonGroups([]);
    setOptionForms({});
    setExtraForm({ name: "", price: "" });
    setItemModalOpen(true);
    await loadItemExtras(item.id);
  };

  const openItemDetail = (item: MenuItem) => {
    setDetailItem(item);
    setDetailOpen(true);
  };

  const handleEditFromDetail = async () => {
    if (!detailItem) return;
    setDetailOpen(false);
    await openEditItem(detailItem);
  };

  const saveItem = async () => {
    if (!branchId) return;
    if (!itemForm.name.trim() || !itemForm.category) {
      toast.error("Name and category are required");
      return;
    }
    const hasSizeVariants = editingItem ? variants.length > 0 : pendingVariants.length > 0;
    if (itemType === "standard") {
      if (!hasSizeVariants) {
        const baseNum = parseFloat(itemForm.base_price.trim());
        if (!itemForm.base_price.trim() || !Number.isFinite(baseNum) || baseNum <= 0) {
          toast.error("Base price is required.");
          return;
        }
      }
    }
    if (itemType === "combo" && comboRows.length === 0) {
      toast.error("Add at least one combo component");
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
        item_type: itemType,
        ...buildMenuItemBasePricePayload({
          itemType,
          basePriceInput: itemForm.base_price,
          hasSizeVariants: itemType === "standard" ? hasSizeVariants : false,
          comboPreviewBase,
        }),
        discount_percent: itemForm.discount_percent || "0",
        is_available: itemForm.is_available,
        is_featured: itemForm.is_featured,
        prep_time_minutes: itemForm.prep_time_minutes ? Number(itemForm.prep_time_minutes) : null,
        calories: itemForm.calories ? Number(itemForm.calories) : null,
        tags: itemForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        ...(itemType === "combo"
          ? {
              components: comboRows.map((row, index) => ({
                component_item: row.component_item,
                quantity: row.quantity,
                variant: row.variant,
                sort_order: index,
              })),
            }
          : {}),
      };

      if (editingItem) {
        await updateMenuItem(branchId, editingItem.id, payload);
        toast.success("Item updated");
      } else {
        const created = await createMenuItem(branchId, payload);
        if (itemType === "standard") {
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
        }
        toast.success("Item created");
      }
      setItemModalOpen(false);
      setImageFile(null);
      setPendingVariants([]);
      setPendingAddonGroups([]);
      setComboRows([]);
      setItemType("standard");
      await loadItems();
      await loadBranchItems();
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save item");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!branchId) return;
    const ok = await confirmAction({
      title: `Delete "${item.name}"?`,
      description: 'This menu item will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteMenuItem(branchId, item.id);
      toast.success("Item deleted");
      await loadItems();
      await loadBranchItems();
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
      await loadBranchItems();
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
      await loadBranchItems();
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
    if (reorderDisabled) return;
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
    const ok = await confirmAction({
      title: 'Delete this variant?',
      description: 'This variant will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteMenuItemVariant(editingItem.id, variantId);
      await loadItemExtras(editingItem.id);
      toast.success("Variant deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete variant");
    }
  };

  const updateVariant = async (
    variantKey: string,
    data: { name: string; price: string; is_default: boolean },
  ): Promise<boolean> => {
    if (!data.name.trim() || !data.price) {
      toast.error("Variant name and price are required");
      return false;
    }
    if (!editingItem) {
      setPendingVariants((prev) =>
        prev.map((v) =>
          v.tempId === variantKey
            ? {
                ...v,
                name: data.name.trim(),
                price: data.price,
                is_default: data.is_default,
              }
            : data.is_default
              ? { ...v, is_default: false }
              : v,
        ),
      );
      toast.success("Variant updated");
      return true;
    }
    try {
      await updateMenuItemVariant(editingItem.id, Number(variantKey), {
        name: data.name.trim(),
        price: data.price,
        is_default: data.is_default,
      });
      await loadItemExtras(editingItem.id);
      toast.success("Variant updated");
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update variant");
      return false;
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
    const ok = await confirmAction({
      title: 'Delete this add-on group?',
      description: 'This group and its options will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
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
    const ok = await confirmAction({
      title: 'Delete this option?',
      description: 'This add-on option will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteAddOnOption(Number(groupKey), Number(optionKey));
      await loadItemExtras(editingItem.id);
      toast.success("Option deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete option");
    }
  };

  const updateAddonOption = async (
    groupKey: string,
    optionKey: string,
    data: { name: string; price: string },
  ): Promise<boolean> => {
    if (!data.name.trim()) {
      toast.error("Option name is required");
      return false;
    }
    if (!editingItem) {
      setPendingAddonGroups((prev) =>
        prev.map((group) =>
          group.tempId === groupKey
            ? {
                ...group,
                options: group.options.map((opt) =>
                  opt.tempId === optionKey
                    ? { ...opt, name: data.name.trim(), price: data.price || "0" }
                    : opt,
                ),
              }
            : group,
        ),
      );
      toast.success("Option updated");
      return true;
    }
    try {
      await updateAddOnOption(Number(groupKey), Number(optionKey), {
        name: data.name.trim(),
        price: data.price || "0",
      });
      await loadItemExtras(editingItem.id);
      toast.success("Option updated");
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update option");
      return false;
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

  const renderLayout = (children: ReactNode) =>
    embeddedInStaffPanel ? (
      <RestaurantPanelLayout {...staffPanel}>{children}</RestaurantPanelLayout>
    ) : (
      <OwnerPanelLayout>{children}</OwnerPanelLayout>
    );

  if (embeddedInStaffPanel && !staffBranch.isReady) {
    return (
      <RestaurantPanelLayout {...staffPanel}>
        <AppPageTransition>
          <StaffBranchBlockingView context={staffBranch.ctx} />
        </AppPageTransition>
      </RestaurantPanelLayout>
    );
  }

  if (!branchId) {
    return renderLayout(
      <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
        {embeddedInStaffPanel
          ? "Select a branch to manage the menu."
          : "Select a branch from the header switcher to manage the menu."}
      </div>,
    );
  }

  return renderLayout(
    <>
      <motion.div
        className="space-y-4"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="rounded-2xl border border-orange-100/70 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800 sm:text-2xl">Menu Management</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-600">
                  <Sparkles className="h-3 w-3" />
                  Builder
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                Categories, prices, and availability for this branch.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-xl"
                onClick={() => setManageCategoriesOpen(true)}
              >
                Manage categories
              </Button>
              {!embeddedInStaffPanel ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl"
                  disabled={!branchId || importableBranches.length === 0}
                  onClick={openImportDialog}
                >
                  Import from branch
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-xl"
                onClick={() => {
                  setImportFile(null);
                  setImportResult(null);
                  setImportModalOpen(true);
                }}
              >
                <FileUp className="mr-1 h-4 w-4" /> Import CSV
              </Button>
              <Button
                size="sm"
                className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                disabled={selectableCategories.length === 0}
                onClick={openCreateItem}
              >
                <Plus className="mr-1 h-4 w-4" /> Add Item
              </Button>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 sm:px-5">
            <MenuCategoryPicker
              categories={visibleCategories}
              activeCategoryId={activeCategoryId}
              onSelectCategory={setActiveCategoryId}
              itemCountByCategoryId={categoryItemCounts}
              totalItemCount={totalActiveItemCount}
              searchQuery={menuSearchQuery}
              onSearchChange={setMenuSearchQuery}
              loading={loadingCategories || loadingItems}
            />
            {!loadingItems ? (
              <p className="mt-1.5 text-[11px] text-slate-500">
                {isSearchActive ? (
                  <>
                    {displayItems.length} product{displayItems.length === 1 ? "" : "s"} ·{" "}
                    {visibleCategories.length} categor{visibleCategories.length === 1 ? "y" : "ies"} ·{" "}
                    {selectedCategoryLabel}
                  </>
                ) : (
                  <>
                    {displayItems.length} item{displayItems.length === 1 ? "" : "s"} · {selectedCategoryLabel}
                  </>
                )}
              </p>
            ) : null}
          </div>
        </div>

        <div>
            {loadingItems ? (
              <div className="flex min-h-[200px] items-center justify-center rounded-2xl bg-white shadow-sm">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : displayItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-8 py-12 text-center shadow-sm">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50">
                  {isSearchActive ? (
                    <Search className="h-7 w-7 text-orange-500" />
                  ) : (
                    <Plus className="h-7 w-7 text-orange-500" />
                  )}
                </div>
                <p className="font-semibold text-slate-800">
                  {isSearchActive
                    ? `No results for "${menuSearchQuery.trim()}"`
                    : viewAllItems
                      ? "No menu items yet"
                      : `No items in ${activeCategory?.name}`}
                </p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  {isSearchActive
                    ? "Try another dish name, tag, or category — or clear search to browse normally."
                    : "Add your first dish with pricing, variants and add-ons."}
                </p>
                {isSearchActive ? (
                  <Button
                    variant="outline"
                    className="mt-5 rounded-xl"
                    onClick={() => setMenuSearchQuery("")}
                  >
                    Clear search
                  </Button>
                ) : (
                  <Button
                    className="mt-5 rounded-xl bg-orange-500 hover:bg-orange-600"
                    onClick={openCreateItem}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add first item
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {isSearchActive ? (
                  <p className="text-xs text-slate-500">
                    Search results — pick a category above to narrow, or clear search to browse all.
                  </p>
                ) : !viewAllItems && displayItems.length > 1 ? (
                  <p className="text-xs text-slate-500">
                    Drag the grip to reorder. Use ↑↓ for keyboard accessibility.
                  </p>
                ) : viewAllItems ? (
                  <p className="text-xs text-slate-500">
                    All items — select one category to reorder within it.
                  </p>
                ) : null}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
                  <SortableContext items={displayItems.map((item) => item.id)} strategy={rectSortingStrategy}>
                    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {displayItems.map((item, index) => (
                        <SortableMenuItemCard
                          key={item.id}
                          item={item}
                          index={index}
                          itemCount={displayItems.length}
                          reordering={saving}
                          reorderDisabled={reorderDisabled}
                          categoryLabel={
                            showCategoryOnCards ? categoryNameById[item.category] ?? "Uncategorized" : undefined
                          }
                          onOpenDetails={openItemDetail}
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
        onUpdateVariant={(key, data) => updateVariant(key, data)}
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
        onUpdateAddonOption={(groupKey, optionKey, data) =>
          updateAddonOption(groupKey, optionKey, data)
        }
        onRemoveAddonOption={(groupKey, optionKey) => void removeAddonOption(groupKey, optionKey)}
        itemType={itemType}
        setItemType={setItemType}
        comboRows={comboRows}
        setComboRows={setComboRows}
        standardMenuItems={standardMenuItems}
        categoryNameById={categoryNameById}
      />

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
          {detailItem ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {detailItem.name}
                  {detailItem.item_type === "combo" ? (
                    <Badge className="rounded-full bg-orange-500 text-white hover:bg-orange-500">Combo</Badge>
                  ) : null}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-5 py-2">
                <div className="grid gap-4 md:grid-cols-[220px_1fr]">
                  <div className="space-y-2">
                    {getImageGallery(detailItem).length > 0 ? (
                      getImageGallery(detailItem).map((url, idx) => (
                        <img
                          key={`${url}-${idx}`}
                          src={getMenuItemImage(url)}
                          alt={`${detailItem.name} ${idx + 1}`}
                          className="h-32 w-full rounded-xl object-cover"
                        />
                      ))
                    ) : (
                      <div className="flex h-32 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <FoodTypeIcon type={detailItem.food_type} size="sm" />
                      <span className="text-sm text-slate-600">{FOOD_TYPE_LABELS[detailItem.food_type]}</span>
                      <Badge variant={detailItem.is_available ? "outline" : "secondary"}>
                        {detailItem.is_available ? "In stock" : "Out of stock"}
                      </Badge>
                      <Badge variant={detailItem.is_active ? "outline" : "secondary"}>
                        {detailItem.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    {(() => {
                      const detailPrice = getMenuItemPriceDisplay({
                        item_type: detailItem.item_type,
                        base_price: detailItem.base_price,
                        discounted_price: detailItem.discounted_price,
                        discount_percent: detailItem.discount_percent,
                        variants: detailItem.variants,
                      });
                      return (
                        <p className="text-lg font-semibold text-slate-800">
                          {detailPrice.primary}
                          {detailPrice.strikethrough ? (
                            <span className="ml-2 text-sm font-normal text-slate-400 line-through">
                              {detailPrice.strikethrough}
                            </span>
                          ) : null}
                        </p>
                      );
                    })()}
                    {detailItem.description ? (
                      <p className="text-sm text-slate-600">{detailItem.description}</p>
                    ) : (
                      <p className="text-sm text-slate-400">No description provided.</p>
                    )}
                    <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        Prep: {detailItem.prep_time_minutes ?? "—"} mins
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3.5 w-3.5" />
                        Calories: {detailItem.calories ?? "—"}
                      </span>
                    </div>
                    {(detailItem.tags ?? []).length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {detailItem.tags.map((tagValue) => (
                          <span
                            key={tagValue}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                          >
                            <Tag className="h-3 w-3" />
                            {tagValue}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {detailItem.item_type === "combo" ? (
                  <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/50 p-4">
                    <p className="text-sm font-semibold text-orange-800">Combo component breakdown</p>
                    <div className="overflow-x-auto rounded-lg border border-orange-200 bg-white">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-orange-50 text-xs uppercase tracking-wide text-orange-700">
                          <tr>
                            <th className="px-3 py-2">Component</th>
                            <th className="px-3 py-2">Qty</th>
                            <th className="px-3 py-2">Variant</th>
                            <th className="px-3 py-2 text-right">Unit</th>
                            <th className="px-3 py-2 text-right">Line total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(detailItem.combo_components ?? []).map((row) => (
                            <tr key={row.id} className="border-t border-orange-100">
                              <td className="px-3 py-2 font-medium text-slate-700">{row.component_name}</td>
                              <td className="px-3 py-2 text-slate-600">{row.quantity}</td>
                              <td className="px-3 py-2 text-slate-600">{row.variant_name || "Base"}</td>
                              <td className="px-3 py-2 text-right text-slate-700">
                                {formatCurrency(parsePrice(row.unit_price))}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-700">
                                {formatCurrency(parsePrice(row.line_total))}
                              </td>
                            </tr>
                          ))}
                          <tr className="border-t border-orange-200 bg-orange-50/60 font-semibold">
                            <td className="px-3 py-2 text-orange-900" colSpan={4}>
                              Component total
                            </td>
                            <td className="px-3 py-2 text-right text-orange-900">
                              {formatCurrency(getComboMetrics(detailItem)?.componentTotal ?? 0)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    {(() => {
                      const comboMetrics = getComboMetrics(detailItem);
                      if (!comboMetrics) return null;
                      return (
                        <p className="text-sm font-medium text-orange-900">
                          Component total: {formatCurrency(comboMetrics.componentTotal)} | Combo price:{" "}
                          {formatCurrency(comboMetrics.sellingPrice)} |{" "}
                          {comboMetrics.isDiscount ? "You offer" : "Markup is"}{" "}
                          {formatCurrency(Math.abs(comboMetrics.delta))} ({comboMetrics.deltaPercent.toFixed(1)}
                          % {comboMetrics.isDiscount ? "off combined price" : "above combined price"})
                        </p>
                      );
                    })()}
                  </div>
                ) : null}

                {detailItem.variants.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="mb-2 text-sm font-semibold text-slate-800">Variants</p>
                    <div className="space-y-1.5 text-sm text-slate-700">
                      {detailItem.variants.map((variant) => (
                        <div key={variant.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                          <span>
                            {variant.name} {variant.is_default ? "(Default)" : ""}
                          </span>
                          <span>{formatCurrency(parsePrice(variant.price))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {detailItem.addon_groups.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="mb-2 text-sm font-semibold text-slate-800">Add-on groups</p>
                    <div className="space-y-3">
                      {detailItem.addon_groups.map((group) => (
                        <div key={group.id} className="rounded-lg bg-slate-50 p-3">
                          <p className="text-sm font-medium text-slate-800">
                            {group.name} ({group.is_required ? "Required" : "Optional"})
                          </p>
                          <div className="mt-1 space-y-1 text-sm text-slate-600">
                            {group.options.map((option) => (
                              <div key={option.id} className="flex items-center justify-between">
                                <span>{option.name}</span>
                                <span>{parsePrice(option.price) > 0 ? `+${formatCurrency(parsePrice(option.price))}` : "Free"}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDetailOpen(false)}>
                  Close
                </Button>
                <Button className="bg-orange-500 text-white hover:bg-orange-600" onClick={() => void handleEditFromDetail()}>
                  <PenLine className="mr-1.5 h-4 w-4" />
                  Edit
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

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

      <Dialog open={manageCategoriesOpen} onOpenChange={setManageCategoriesOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage categories</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-500">
            Turn categories on or off, add your own, or edit names. Only active categories appear in the
            category bar above.
          </p>
          <div className="flex flex-wrap gap-2 py-1">
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg"
              disabled={
                saving || (displayCategories.length === 0 && customCategories.length === 0)
              }
              onClick={() => void bulkSetCategories(true)}
            >
              Enable all
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg"
              disabled={
                saving || (displayCategories.length === 0 && customCategories.length === 0)
              }
              onClick={() => void bulkSetCategories(false)}
            >
              Disable all
            </Button>
            <Button
              size="sm"
              className="ml-auto rounded-lg bg-orange-500 text-white hover:bg-orange-600"
              onClick={openAddCustomCategory}
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> Add category
            </Button>
          </div>
          <div className="space-y-2">
            {loadingCategories ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : displayCategories.length === 0 && customCategories.length === 0 && pendingOrRejectedRequests.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No categories yet.</p>
            ) : (
              <>
                {displayCategories.map((category) => (
                  <div
                    key={`platform-${category.foodCategoryId}`}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5"
                  >
                    <img
                      src={category.image ? resolveMediaUrl(category.image) : CATEGORY_PLACEHOLDER}
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-lg object-cover"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium capitalize text-slate-800">
                      {category.name}
                    </span>
                    <Switch
                      checked={category.enabled}
                      onCheckedChange={(checked) => void toggleCategoryActive(category, checked)}
                      aria-label={`${category.enabled ? "Disable" : "Enable"} ${category.name}`}
                    />
                  </div>
                ))}
                {customCategories.map((category) => (
                  <div
                    key={category.id}
                    className="flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{category.name}</span>
                    <Switch
                      checked={category.is_active}
                      onCheckedChange={(checked) => void toggleCustomCategoryActive(category, checked)}
                      aria-label={`${category.is_active ? "Disable" : "Enable"} ${category.name}`}
                    />
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-orange-600"
                      onClick={() => openEditCustomCategory(category)}
                      aria-label={`Edit ${category.name}`}
                    >
                      <PenLine className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500"
                      onClick={() => setDeleteCategoryId(category.id)}
                      aria-label={`Delete ${category.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {pendingOrRejectedRequests.map((request) => (
                  <div
                    key={`request-${request.id}`}
                    className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-white px-3 py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium capitalize text-slate-800">
                      {request.requested_name}
                    </span>
                    {request.status === "pending" ? (
                      <Badge variant="secondary" className="shrink-0 bg-amber-50 text-amber-800 hover:bg-amber-50">
                        Pending review
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="shrink-0 bg-red-50 text-red-700 hover:bg-red-50">
                        Rejected{request.admin_note ? ` — ${request.admin_note}` : ""}
                      </Badge>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCustomCategory ? "Edit category" : isCategoryRequestMode ? "Request category" : "Add category"}</DialogTitle>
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
            {isCategoryRequestMode && !editingCustomCategory ? (
              <>
                <Label htmlFor="category-hsn">HSN code (optional)</Label>
                <Input
                  id="category-hsn"
                  value={categoryHsnInput}
                  onChange={(e) => setCategoryHsnInput(e.target.value)}
                  placeholder="e.g. 996331"
                />
                <p className="text-xs text-slate-500">
                  This name is not on the platform catalog yet. Submit a request for admin approval.
                </p>
              </>
            ) : null}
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
              {editingCustomCategory ? "Save" : isCategoryRequestMode ? "Request category" : "Add"}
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
              This will permanently delete the category and all items in it.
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

      {!embeddedInStaffPanel ? (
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
      ) : null}
    </>,
  );
};

export default OwnerMenuManagement;
