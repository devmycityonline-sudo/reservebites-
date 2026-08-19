import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  IndianRupee,
  Layers,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";

import UploadDropzone from "@/components/panel/UploadDropzone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { FoodType, MenuCategory, MenuItem, MenuItemType } from "@/types/menu";

export type DraftComboRow = {
  tempId: string;
  component_item: number;
  quantity: number;
  variant: number | null;
};

export type ItemFormState = {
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

export const emptyItemForm = (categoryId?: number): ItemFormState => ({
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

export const itemToForm = (item: MenuItem): ItemFormState => ({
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

export const DEFAULT_EXTRAS_GROUP_NAME = "Extras";

const isExtrasGroupName = (name: string) => name.trim().toLowerCase() === "extras";

type TaxDisplay = {
  tax_category_name?: string | null;
  rate_label?: string | null;
  warning?: string | null;
};

function formatTaxBadgeLabel(taxDisplay?: TaxDisplay | null): string | null {
  if (!taxDisplay?.tax_category_name) return null;
  const nameMatch = taxDisplay.tax_category_name.match(/(\d+(?:\.\d+)?)\s*%/);
  if (nameMatch) return `Tax: ${nameMatch[1]}% GST (set automatically)`;
  const igstMatch = taxDisplay.rate_label?.match(/IGST ([\d.]+)%/);
  if (igstMatch) return `Tax: ${igstMatch[1]}% GST (set automatically)`;
  return `Tax: ${taxDisplay.tax_category_name} (set automatically)`;
}

import { FoodTypeIcon, FOOD_TYPE_OPTIONS } from "@/components/menu/FoodTypeIcon";

type DisplayVariant = { key: string; name: string; price: string; is_default: boolean };
type DisplayAddonGroup = {
  key: string;
  name: string;
  is_required: boolean;
  options: { key: string; name: string; price: string }[];
};

function parsePriceValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function isBasePriceEmptyOrZero(value: string): boolean {
  const parsed = parsePriceValue(value);
  return parsed === null || parsed === 0;
}

function cheapestVariantPrice(variants: DisplayVariant[]): number | null {
  if (variants.length === 0) return null;
  let min: number | null = null;
  for (const variant of variants) {
    const parsed = parseFloat(variant.price);
    if (!Number.isFinite(parsed)) continue;
    if (min === null || parsed < min) min = parsed;
  }
  return min;
}

type FormTab = "details" | "variants" | "addons";

type OwnerMenuItemDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: MenuItem | null;
  itemForm: ItemFormState;
  setItemForm: React.Dispatch<React.SetStateAction<ItemFormState>>;
  imageFile: File | null;
  setImageFile: (file: File | null) => void;
  selectableCategories: MenuCategory[];
  saving: boolean;
  onSave: () => void;
  displayVariants: DisplayVariant[];
  variantForm: { name: string; price: string; is_default: boolean };
  setVariantForm: React.Dispatch<
    React.SetStateAction<{ name: string; price: string; is_default: boolean }>
  >;
  onAddVariant: () => void;
  onUpdateVariant: (
    key: string,
    data: { name: string; price: string; is_default: boolean },
  ) => void | Promise<boolean>;
  onRemoveVariant: (key: string) => void;
  displayAddonGroups: DisplayAddonGroup[];
  extraForm: { name: string; price: string };
  setExtraForm: React.Dispatch<React.SetStateAction<{ name: string; price: string }>>;
  onAddExtra: () => void;
  groupForm: { name: string; is_required: boolean };
  setGroupForm: React.Dispatch<React.SetStateAction<{ name: string; is_required: boolean }>>;
  onAddAddonGroup: () => void;
  onRemoveAddonGroup: (key: string) => void;
  optionForms: Record<string, { name: string; price: string }>;
  setOptionForms: React.Dispatch<React.SetStateAction<Record<string, { name: string; price: string }>>>;
  onAddAddonOption: (groupKey: string) => void;
  onUpdateAddonOption: (
    groupKey: string,
    optionKey: string,
    data: { name: string; price: string },
  ) => void | Promise<boolean>;
  onRemoveAddonOption: (groupKey: string, optionKey: string) => void;
  itemType: MenuItemType;
  setItemType: (type: MenuItemType) => void;
  comboRows: DraftComboRow[];
  setComboRows: React.Dispatch<React.SetStateAction<DraftComboRow[]>>;
  standardMenuItems: MenuItem[];
  categoryNameById: Record<number, string>;
};

const SectionCard = ({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={cn("rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm", className)}>
    <div className="mb-4">
      <h3 className="text-sm font-bold text-slate-800">{title}</h3>
      {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
    </div>
    {children}
  </section>
);

const Field = ({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) => (
  <div className="space-y-1.5">
    <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
      {label}
      {required ? <span className="text-red-500"> *</span> : null}
    </Label>
    {children}
    {hint ? <p className="text-[11px] text-slate-400">{hint}</p> : null}
  </div>
);

const OwnerMenuItemDialog = ({
  open,
  onOpenChange,
  editingItem,
  itemForm,
  setItemForm,
  imageFile,
  setImageFile,
  selectableCategories,
  saving,
  onSave,
  displayVariants,
  variantForm,
  setVariantForm,
  onAddVariant,
  onUpdateVariant,
  onRemoveVariant,
  displayAddonGroups,
  extraForm,
  setExtraForm,
  onAddExtra,
  groupForm,
  setGroupForm,
  onAddAddonGroup,
  onRemoveAddonGroup,
  optionForms,
  setOptionForms,
  onAddAddonOption,
  onUpdateAddonOption,
  onRemoveAddonOption,
  itemType,
  setItemType,
  comboRows,
  setComboRows,
  standardMenuItems,
  categoryNameById,
}: OwnerMenuItemDialogProps) => {
  const [formTab, setFormTab] = useState<FormTab>("details");
  const [showAdvancedAddons, setShowAdvancedAddons] = useState(false);
  const [variantsExpanded, setVariantsExpanded] = useState(false);
  const [extrasExpanded, setExtrasExpanded] = useState(false);
  const [comboSearch, setComboSearch] = useState("");
  const [bundlePriceDraft, setBundlePriceDraft] = useState("");
  const [editingVariantKey, setEditingVariantKey] = useState<string | null>(null);
  const [editVariantDraft, setEditVariantDraft] = useState({
    name: "",
    price: "",
    is_default: false,
  });
  const [editingOptionRef, setEditingOptionRef] = useState<{
    groupKey: string;
    optionKey: string;
  } | null>(null);
  const [editOptionDraft, setEditOptionDraft] = useState({ name: "", price: "" });
  const [startingPriceSuggestionDismissed, setStartingPriceSuggestionDismissed] = useState(false);

  useEffect(() => {
    if (!open) {
      setEditingVariantKey(null);
      setEditingOptionRef(null);
      setComboSearch("");
      setVariantsExpanded(false);
      setExtrasExpanded(false);
      setStartingPriceSuggestionDismissed(false);
    }
  }, [open]);

  const previewImage = useMemo(() => {
    if (imageFile) return URL.createObjectURL(imageFile);
    return itemForm.image ? resolveMediaUrl(itemForm.image) : null;
  }, [imageFile, itemForm.image]);

  const comboBasePrice = useMemo(() => {
    return comboRows.reduce((sum, row) => {
      const item = standardMenuItems.find((entry) => entry.id === row.component_item);
      if (!item) return sum;
      const variant = row.variant ? item.variants.find((entry) => entry.id === row.variant) : null;
      const unit = variant
        ? parseFloat(variant.price)
        : parseFloat(item.discounted_price || item.base_price);
      return sum + (Number.isFinite(unit) ? unit : 0) * row.quantity;
    }, 0);
  }, [comboRows, standardMenuItems]);

  const effectiveBase =
    itemType === "combo" ? comboBasePrice : parseFloat(itemForm.base_price) || 0;

  const finalPrice = useMemo(() => {
    const disc = parseFloat(itemForm.discount_percent) || 0;
    return Math.max(0, effectiveBase * (1 - disc / 100));
  }, [effectiveBase, itemForm.discount_percent]);

  useEffect(() => {
    if (itemType === "combo" && comboBasePrice > 0) {
      const disc = parseFloat(itemForm.discount_percent) || 0;
      setBundlePriceDraft(String(Math.round(comboBasePrice * (1 - disc / 100))));
    } else if (itemType === "combo") {
      setBundlePriceDraft("");
    }
  }, [itemType, comboBasePrice]);

  const categoryName =
    selectableCategories.find((c) => String(c.id) === itemForm.category)?.name ?? "—";

  const isComboNamedCategory = useMemo(() => {
    const selected = selectableCategories.find((c) => String(c.id) === itemForm.category);
    return selected?.name.trim().toLowerCase() === "combo";
  }, [selectableCategories, itemForm.category]);

  const showComboCategoryHint = itemType === "standard" && isComboNamedCategory;

  const extrasGroup = displayAddonGroups.find((g) => isExtrasGroupName(g.name));
  const customAddonGroups = displayAddonGroups.filter((g) => !isExtrasGroupName(g.name));
  const totalAddonCount = displayAddonGroups.reduce((n, g) => n + g.options.length, 0);
  const hasVariantsOrAddons = displayVariants.length > 0 || totalAddonCount > 0;
  const hasSizeVariants = displayVariants.length > 0;
  const cheapestVariant = useMemo(
    () => cheapestVariantPrice(displayVariants),
    [displayVariants],
  );

  useEffect(() => {
    const parsed = parsePriceValue(itemForm.base_price);
    if (parsed !== null && parsed > 0) {
      setStartingPriceSuggestionDismissed(true);
    }
  }, [itemForm.base_price]);

  const showStartingPriceSuggestion =
    itemType === "standard" &&
    hasSizeVariants &&
    isBasePriceEmptyOrZero(itemForm.base_price) &&
    !startingPriceSuggestionDismissed &&
    cheapestVariant !== null;

  const previewPriceLabel = useMemo(() => {
    if (itemType === "combo") {
      return effectiveBase > 0 ? `₹${finalPrice.toFixed(0)}` : "₹—";
    }
    const baseNum = parsePriceValue(itemForm.base_price);
    if (hasSizeVariants && (baseNum === null || baseNum === 0) && cheapestVariant !== null) {
      return `From ₹${cheapestVariant.toFixed(0)}`;
    }
    if (effectiveBase > 0) {
      return `₹${finalPrice.toFixed(0)}`;
    }
    return "₹—";
  }, [
    itemType,
    effectiveBase,
    finalPrice,
    itemForm.base_price,
    hasSizeVariants,
    cheapestVariant,
  ]);

  useEffect(() => {
    if (open && hasVariantsOrAddons) {
      setVariantsExpanded(displayVariants.length > 0);
      setExtrasExpanded(totalAddonCount > 0);
    }
  }, [open, hasVariantsOrAddons, displayVariants.length, totalAddonCount]);

  const taxBadgeLabel = useMemo(() => {
    if (editingItem?.tax_display?.tax_category_name) {
      return formatTaxBadgeLabel(editingItem.tax_display as TaxDisplay);
    }
    if (itemForm.category) {
      return "Tax: set automatically from category";
    }
    return null;
  }, [editingItem, itemForm.category]);

  const comboSavings = comboBasePrice - finalPrice;
  const comboSavingsPercent =
    comboBasePrice > 0 ? Math.round((comboSavings / comboBasePrice) * 100) : 0;

  const filteredComboItems = useMemo(() => {
    const query = comboSearch.trim().toLowerCase();
    return standardMenuItems
      .filter((entry) => entry.id !== editingItem?.id)
      .filter((entry) => {
        if (!query) return true;
        const categoryLabel = (categoryNameById[entry.category] ?? "").toLowerCase();
        return entry.name.toLowerCase().includes(query) || categoryLabel.includes(query);
      });
  }, [categoryNameById, comboSearch, editingItem?.id, standardMenuItems]);

  const tabs: { id: FormTab; label: string; icon: React.ReactNode; count?: number }[] =
    itemType === "combo"
      ? [{ id: "details", label: "Meal bundle", icon: <UtensilsCrossed className="h-4 w-4" /> }]
      : hasVariantsOrAddons
        ? [
            { id: "details", label: "Item details", icon: <UtensilsCrossed className="h-4 w-4" /> },
            {
              id: "variants",
              label: "Size options",
              icon: <Layers className="h-4 w-4" />,
              count: displayVariants.length,
            },
            {
              id: "addons",
              label: "Extras",
              icon: <Package className="h-4 w-4" />,
              count: totalAddonCount,
            },
          ]
        : [{ id: "details", label: "Item details", icon: <UtensilsCrossed className="h-4 w-4" /> }];

  const addComboComponent = (menuItem: MenuItem, variantId: number | null = null) => {
    setComboRows((prev) => {
      const existing = prev.find(
        (row) => row.component_item === menuItem.id && row.variant === variantId,
      );
      if (existing) {
        return prev.map((row) =>
          row.tempId === existing.tempId ? { ...row, quantity: row.quantity + 1 } : row,
        );
      }
      return [
        ...prev,
        {
          tempId: `combo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          component_item: menuItem.id,
          quantity: 1,
          variant: variantId,
        },
      ];
    });
  };

  const updateComboRowQuantity = (tempId: string, delta: number) => {
    setComboRows((prev) =>
      prev
        .map((row) =>
          row.tempId === tempId ? { ...row, quantity: Math.max(1, row.quantity + delta) } : row,
        )
        .filter((row) => row.quantity > 0),
    );
  };

  const handleBundlePriceChange = (raw: string) => {
    setBundlePriceDraft(raw);
    const price = parseFloat(raw);
    if (!Number.isFinite(price) || comboBasePrice <= 0) return;
    const discount = Math.max(0, Math.min(100, (1 - price / comboBasePrice) * 100));
    setItemForm((form) => ({ ...form, discount_percent: discount.toFixed(2) }));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setFormTab("details");
      }}
    >
      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0">
        {/* Header — pr-12 keeps content clear of the dialog close (X) button */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-orange-50 via-white to-white px-6 py-5 pr-12">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-700">
              <Sparkles className="h-3 w-3" />
              {editingItem ? "Edit item" : "New menu item"}
            </p>
            <h2 className="mt-2 font-heading text-xl font-bold text-slate-900">
              {editingItem ? `Edit — ${editingItem.name}` : "Add menu item"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {itemType === "combo"
                ? "Combine dishes your customers already order into one meal bundle."
                : "Set pricing, food type, and optional sizes or extras."}
            </p>
            {!editingItem ? (
              <p className="mt-2 text-xs font-medium text-orange-700/90">
                Item, variants and add-ons save together when you click Create.
              </p>
            ) : null}
          </div>

          {/* Tab nav */}
          <div className="mt-5 flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
                  formTab === tab.id
                    ? "bg-orange-500 text-white shadow-md shadow-orange-200"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-orange-50 hover:text-orange-700",
                )}
              >
                {tab.icon}
                {tab.label}
                {tab.count != null && tab.count > 0 ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      formTab === tab.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600",
                    )}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Form body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {formTab === "details" ? (
              <div className="space-y-4">
                <SectionCard title="Basic information" description="Name, category and dietary type">
                  <div className="space-y-4">
                    <Field label="Item name" required>
                      <Input
                        value={itemForm.name}
                        onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="e.g. Margherita Pizza, Masala Dosa"
                        className="h-11 rounded-xl"
                      />
                    </Field>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Category"
                        required
                        hint="This decides where customers find your item"
                      >
                        <Select
                          value={itemForm.category}
                          onValueChange={(v) => setItemForm((f) => ({ ...f, category: v }))}
                        >
                          <SelectTrigger className="h-11 rounded-xl">
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            {selectableCategories.map((c) => (
                              <SelectItem key={c.id} value={String(c.id)}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {taxBadgeLabel ? (
                          <div className="pt-1">
                            <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                              {taxBadgeLabel}
                            </span>
                            {editingItem?.tax_display?.warning ? (
                              <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                                {editingItem.tax_display.warning}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </Field>
                    </div>

                    <Field label="Food type" hint="Shown to customers as veg / non-veg indicator">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                        {FOOD_TYPE_OPTIONS.map((ft) => (
                          <button
                            key={ft.value}
                            type="button"
                            onClick={() => setItemForm((f) => ({ ...f, food_type: ft.value }))}
                            className={cn(
                              "flex flex-col items-center gap-2 rounded-xl border-2 px-2 py-3 text-xs font-semibold transition-all",
                              itemForm.food_type === ft.value
                                ? "border-orange-500 bg-orange-50 text-orange-800 shadow-sm"
                                : "border-slate-200 bg-slate-50/50 text-slate-600 hover:border-slate-300 hover:bg-white",
                            )}
                          >
                            <FoodTypeIcon type={ft.value} size="md" />
                            {ft.label}
                          </button>
                        ))}
                      </div>
                    </Field>

                    <Field label="What kind of item is this?">
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={Boolean(editingItem)}
                          onClick={() => {
                            setItemType("standard");
                            setFormTab("details");
                          }}
                          className={cn(
                            "rounded-xl border-2 px-3 py-3 text-left transition-all",
                            itemType === "standard"
                              ? "border-orange-500 bg-orange-50"
                              : "border-slate-200 bg-slate-50 hover:border-slate-300",
                            editingItem && "cursor-not-allowed opacity-60",
                          )}
                        >
                          <p
                            className={cn(
                              "text-sm font-semibold",
                              itemType === "standard" ? "text-orange-800" : "text-slate-700",
                            )}
                          >
                            Single dish
                          </p>
                          <p className="mt-1 text-xs text-slate-500">One item, sold on its own.</p>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(editingItem)}
                          onClick={() => {
                            setItemType("combo");
                            setFormTab("details");
                          }}
                          className={cn(
                            "rounded-xl border-2 px-3 py-3 text-left transition-all",
                            itemType === "combo"
                              ? "border-orange-500 bg-orange-50"
                              : "border-slate-200 bg-slate-50 hover:border-slate-300",
                            editingItem && "cursor-not-allowed opacity-60",
                          )}
                        >
                          <p
                            className={cn(
                              "text-sm font-semibold",
                              itemType === "combo" ? "text-orange-800" : "text-slate-700",
                            )}
                          >
                            Meal bundle
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Multiple items sold together at one price.
                          </p>
                        </button>
                      </div>
                      {showComboCategoryHint ? (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          Heads up — 'Combo' is usually for meal bundles. Switch to 'Meal bundle'
                          below if this item is a bundle of multiple dishes.
                        </p>
                      ) : null}
                    </Field>
                  </div>
                </SectionCard>

                {itemType === "combo" ? (
                  <SectionCard
                    title="Build your meal bundle"
                    description="Tap items from your menu to include — we'll total them up for you"
                  >
                    <div className="space-y-4">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          value={comboSearch}
                          onChange={(e) => setComboSearch(e.target.value)}
                          placeholder="Search your dishes…"
                          className="h-11 rounded-xl pl-9"
                        />
                      </div>

                      {comboRows.length > 0 ? (
                        <div className="rounded-xl border border-orange-100 bg-orange-50/50 px-4 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">
                              In this bundle
                            </p>
                            <p className="text-sm font-bold text-orange-900">
                              Standalone total: ₹{comboBasePrice.toFixed(0)}
                            </p>
                          </div>
                          <ul className="mt-2 space-y-2">
                            {comboRows.map((row) => {
                              const component = standardMenuItems.find(
                                (entry) => entry.id === row.component_item,
                              );
                              const variant = row.variant
                                ? component?.variants.find((entry) => entry.id === row.variant)
                                : null;
                              const unit = variant
                                ? parseFloat(variant.price)
                                : parseFloat(
                                    component?.discounted_price || component?.base_price || "0",
                                  );
                              return (
                                <li
                                  key={row.tempId}
                                  className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-slate-800">
                                      {component?.name ?? "Item"}
                                      {variant ? ` (${variant.name})` : ""}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      ₹{Number.isFinite(unit) ? unit.toFixed(0) : "0"} each
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="icon"
                                      className="h-8 w-8 rounded-lg"
                                      onClick={() => updateComboRowQuantity(row.tempId, -1)}
                                      aria-label="Decrease quantity"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </Button>
                                    <span className="w-8 text-center text-sm font-semibold text-slate-800">
                                      {row.quantity}
                                    </span>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="icon"
                                      className="h-8 w-8 rounded-lg"
                                      onClick={() => updateComboRowQuantity(row.tempId, 1)}
                                      aria-label="Increase quantity"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-red-500 hover:bg-red-50"
                                      onClick={() =>
                                        setComboRows((prev) =>
                                          prev.filter((entry) => entry.tempId !== row.tempId),
                                        )
                                      }
                                      aria-label="Remove from bundle"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : null}

                      <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                        {filteredComboItems.length > 0 ? (
                          filteredComboItems.map((entry) => {
                            const price = parseFloat(entry.discounted_price || entry.base_price);
                            const inBundle = comboRows.some(
                              (row) => row.component_item === entry.id && row.variant === null,
                            );
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() => addComboComponent(entry)}
                                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-orange-50/60"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium text-slate-800">
                                    {entry.name}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {categoryNameById[entry.category] ?? "Uncategorized"}
                                    {entry.variants.length > 0
                                      ? ` · ${entry.variants.length} size option${
                                          entry.variants.length > 1 ? "s" : ""
                                        }`
                                      : ""}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="text-sm font-semibold text-slate-700">
                                    ₹{Number.isFinite(price) ? price.toFixed(0) : "0"}
                                  </span>
                                  {inBundle ? (
                                    <Badge className="rounded-full bg-orange-100 text-[10px] text-orange-700 hover:bg-orange-100">
                                      Added
                                    </Badge>
                                  ) : (
                                    <Plus className="h-4 w-4 text-orange-500" />
                                  )}
                                </div>
                              </button>
                            );
                          })
                        ) : (
                          <p className="px-4 py-8 text-center text-sm text-slate-500">
                            {comboSearch.trim()
                              ? "No dishes match your search."
                              : "Add single dishes to your menu first, then bundle them here."}
                          </p>
                        )}
                      </div>

                      {comboRows.length > 0 ? (
                        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                          <Field
                            label="Bundle price"
                            hint="What customers pay for the whole meal"
                          >
                            <div className="relative">
                              <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                value={bundlePriceDraft}
                                onChange={(e) => handleBundlePriceChange(e.target.value)}
                                className="h-11 rounded-xl bg-white pl-9"
                              />
                            </div>
                          </Field>
                          {comboBasePrice > 0 && finalPrice < comboBasePrice ? (
                            <p className="text-sm font-medium text-emerald-700">
                              You're offering ₹{comboSavings.toFixed(0)} off
                              {comboSavingsPercent > 0 ? ` · Save ${comboSavingsPercent}%` : ""}
                            </p>
                          ) : null}
                          {comboBasePrice > 0 && finalPrice >= comboBasePrice ? (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                              Bundle price is the same as buying items separately — customers may
                              not see a deal. Consider lowering the price.
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500">
                          Tap dishes above to start building your bundle.
                        </p>
                      )}
                    </div>
                  </SectionCard>
                ) : null}

                {itemType === "standard" ? (
                  <SectionCard
                    title="Pricing"
                    description="Base price and optional discount"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label={hasSizeVariants ? "Starting price (optional)" : "Base price"}
                        hint={
                          hasSizeVariants
                            ? "You've added sizes below — customers pick an exact size and price at checkout. This is just shown as the 'starting from' price on your menu card."
                            : undefined
                        }
                        required={!hasSizeVariants}
                      >
                        <div className="relative">
                          <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={itemForm.base_price}
                            onChange={(e) => setItemForm((f) => ({ ...f, base_price: e.target.value }))}
                            placeholder={hasSizeVariants ? "Optional" : "0"}
                            className="h-11 rounded-xl pl-9"
                          />
                        </div>
                        {showStartingPriceSuggestion ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                            <span>Use ₹{cheapestVariant!.toFixed(0)} as starting price?</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 rounded-lg px-2.5 text-[11px]"
                              onClick={() =>
                                setItemForm((f) => ({
                                  ...f,
                                  base_price: String(cheapestVariant),
                                }))
                              }
                            >
                              Use this
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 rounded-lg px-2.5 text-[11px] text-slate-500"
                              onClick={() => setStartingPriceSuggestionDismissed(true)}
                            >
                              Dismiss
                            </Button>
                          </div>
                        ) : null}
                      </Field>
                      <Field label="Discount %" hint="Leave 0 for no discount">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          value={itemForm.discount_percent}
                          onChange={(e) =>
                            setItemForm((f) => ({ ...f, discount_percent: e.target.value }))
                          }
                          className="h-11 rounded-xl"
                        />
                      </Field>
                    </div>
                    {effectiveBase > 0 ? (
                      <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3">
                        <span className="text-sm font-medium text-emerald-800">Customer pays</span>
                        <div className="text-right">
                          <p className="font-heading text-xl font-bold text-emerald-700">
                            ₹{finalPrice.toFixed(0)}
                          </p>
                          {Number(itemForm.discount_percent) > 0 ? (
                            <p className="text-xs text-emerald-600/80 line-through">
                              ₹{effectiveBase.toFixed(0)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </SectionCard>
                ) : null}

                <SectionCard title="Photo" description="High-quality images increase orders">
                  <UploadDropzone
                    label=""
                    value={imageFile}
                    existingUrl={!imageFile && itemForm.image ? resolveMediaUrl(itemForm.image) : null}
                    onChange={setImageFile}
                  />
                </SectionCard>

                <SectionCard title="More details" description="Optional — helps customers decide">
                  <div className="space-y-4">
                    <Field label="Description">
                      <Textarea
                        value={itemForm.description}
                        onChange={(e) => setItemForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Ingredients, portion size, spice level…"
                        className="min-h-[88px] rounded-xl resize-none"
                      />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Prep time (mins)">
                        <Input
                          type="number"
                          min="0"
                          value={itemForm.prep_time_minutes}
                          onChange={(e) =>
                            setItemForm((f) => ({ ...f, prep_time_minutes: e.target.value }))
                          }
                          placeholder="15"
                          className="h-11 rounded-xl"
                        />
                      </Field>
                      <Field label="Calories (kcal)">
                        <Input
                          type="number"
                          min="0"
                          value={itemForm.calories}
                          onChange={(e) => setItemForm((f) => ({ ...f, calories: e.target.value }))}
                          placeholder="350"
                          className="h-11 rounded-xl"
                        />
                      </Field>
                    </div>
                    <Field label="Tags" hint="Comma separated — e.g. bestseller, spicy, new">
                      <Input
                        value={itemForm.tags}
                        onChange={(e) => setItemForm((f) => ({ ...f, tags: e.target.value }))}
                        placeholder="bestseller, spicy, chef special"
                        className="h-11 rounded-xl"
                      />
                    </Field>
                  </div>
                </SectionCard>

                <SectionCard title="Visibility">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Available to order</p>
                        <p className="text-xs text-slate-500">Turn off when out of stock</p>
                      </div>
                      <Switch
                        checked={itemForm.is_available}
                        onCheckedChange={(v) => setItemForm((f) => ({ ...f, is_available: v }))}
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Star className="h-4 w-4 text-amber-500" />
                        <div>
                          <p className="text-sm font-semibold text-slate-800">Featured item</p>
                          <p className="text-xs text-slate-500">Highlight on menu</p>
                        </div>
                      </div>
                      <Switch
                        checked={itemForm.is_featured}
                        onCheckedChange={(v) => setItemForm((f) => ({ ...f, is_featured: v }))}
                      />
                    </label>
                  </div>
                </SectionCard>

                {itemType === "standard" && !hasVariantsOrAddons ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setVariantsExpanded((v) => !v)}
                      className="flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 transition-colors hover:border-orange-300 hover:bg-orange-50/40 hover:text-orange-800"
                    >
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 shrink-0 text-slate-400 transition-transform",
                          variantsExpanded && "rotate-90",
                        )}
                      />
                      + Add size options (e.g. Small/Medium/Large)
                    </button>
                    {variantsExpanded ? (
                      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                        <p className="mb-3 text-xs text-slate-500">
                          Optional — only if this dish comes in different sizes or portions.
                        </p>
                        <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
                          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                            <Input
                              placeholder="e.g. Regular, Large"
                              value={variantForm.name}
                              onChange={(e) => setVariantForm((f) => ({ ...f, name: e.target.value }))}
                              className="h-10 rounded-xl bg-white"
                            />
                            <div className="relative">
                              <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                              <Input
                                placeholder="Price"
                                type="number"
                                value={variantForm.price}
                                onChange={(e) =>
                                  setVariantForm((f) => ({ ...f, price: e.target.value }))
                                }
                                className="h-10 rounded-xl bg-white pl-8"
                              />
                            </div>
                            <Button
                              type="button"
                              className="h-10 rounded-xl bg-orange-500 hover:bg-orange-600"
                              onClick={onAddVariant}
                            >
                              <Plus className="mr-1 h-4 w-4" />
                              Add
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setExtrasExpanded((v) => !v)}
                      className="flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 transition-colors hover:border-orange-300 hover:bg-orange-50/40 hover:text-orange-800"
                    >
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 shrink-0 text-slate-400 transition-transform",
                          extrasExpanded && "rotate-90",
                        )}
                      />
                      + Add extras (e.g. Extra cheese)
                    </button>
                    {extrasExpanded ? (
                      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                        <p className="mb-3 text-xs text-slate-500">
                          Optional — paid add-ons customers can tick when ordering.
                        </p>
                        <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
                          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                            <Input
                              placeholder="e.g. Extra cheese, Dip"
                              value={extraForm.name}
                              onChange={(e) => setExtraForm((f) => ({ ...f, name: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") onAddExtra();
                              }}
                              className="h-10 rounded-xl bg-white"
                            />
                            <div className="relative">
                              <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                              <Input
                                placeholder="Extra price"
                                type="number"
                                min="0"
                                value={extraForm.price}
                                onChange={(e) =>
                                  setExtraForm((f) => ({ ...f, price: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") onAddExtra();
                                }}
                                className="h-10 rounded-xl bg-white pl-8"
                              />
                            </div>
                            <Button
                              type="button"
                              className="h-10 rounded-xl bg-orange-500 hover:bg-orange-600"
                              onClick={onAddExtra}
                            >
                              <Plus className="mr-1 h-4 w-4" />
                              Add
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {formTab === "variants" ? (
              <div className="space-y-4">
                <SectionCard
                  title="Size / portion variants"
                  description="e.g. Half, Full, Regular, Large — each with its own price"
                >
                  {displayVariants.length > 0 ? (
                    <div className="mb-4 overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5">Name</th>
                            <th className="px-4 py-2.5">Price</th>
                            <th className="px-4 py-2.5">Default</th>
                            <th className="px-4 py-2.5 w-24" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {displayVariants.map((variant) => {
                            const isEditing = editingVariantKey === variant.key;
                            return (
                              <tr key={variant.key} className="bg-white">
                                {isEditing ? (
                                  <>
                                    <td className="px-4 py-2">
                                      <Input
                                        value={editVariantDraft.name}
                                        onChange={(e) =>
                                          setEditVariantDraft((d) => ({
                                            ...d,
                                            name: e.target.value,
                                          }))
                                        }
                                        className="h-9 rounded-lg"
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="relative">
                                        <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                        <Input
                                          type="number"
                                          value={editVariantDraft.price}
                                          onChange={(e) =>
                                            setEditVariantDraft((d) => ({
                                              ...d,
                                              price: e.target.value,
                                            }))
                                          }
                                          className="h-9 rounded-lg pl-7"
                                        />
                                      </div>
                                    </td>
                                    <td className="px-4 py-2">
                                      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                                        <Checkbox
                                          checked={editVariantDraft.is_default}
                                          onCheckedChange={(v) =>
                                            setEditVariantDraft((d) => ({
                                              ...d,
                                              is_default: Boolean(v),
                                            }))
                                          }
                                        />
                                        Default
                                      </label>
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-emerald-600 hover:bg-emerald-50"
                                          onClick={() => {
                                            void (async () => {
                                              const ok = await onUpdateVariant(
                                                variant.key,
                                                editVariantDraft,
                                              );
                                              if (ok !== false) setEditingVariantKey(null);
                                            })();
                                          }}
                                          aria-label="Save variant"
                                        >
                                          <Check className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-slate-500 hover:bg-slate-100"
                                          onClick={() => setEditingVariantKey(null)}
                                          aria-label="Cancel edit"
                                        >
                                          <X className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </td>
                                  </>
                                ) : (
                                  <>
                                    <td className="px-4 py-3 font-medium text-slate-800">
                                      {variant.name}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">₹{variant.price}</td>
                                    <td className="px-4 py-3">
                                      {variant.is_default ? (
                                        <Badge className="rounded-full bg-orange-100 text-orange-700 hover:bg-orange-100">
                                          Default
                                        </Badge>
                                      ) : (
                                        <span className="text-slate-400">—</span>
                                      )}
                                    </td>
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                          onClick={() => {
                                            setEditingOptionRef(null);
                                            setEditingVariantKey(variant.key);
                                            setEditVariantDraft({
                                              name: variant.name,
                                              price: String(variant.price),
                                              is_default: variant.is_default,
                                            });
                                          }}
                                          aria-label="Edit variant"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600"
                                          onClick={() => onRemoveVariant(variant.key)}
                                          aria-label="Delete variant"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="mb-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
                      <Layers className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">No variants yet</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Add sizes or portions if this item has multiple options
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-orange-700">
                      Add variant
                    </p>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                      <Input
                        placeholder="e.g. Regular, Large"
                        value={variantForm.name}
                        onChange={(e) => setVariantForm((f) => ({ ...f, name: e.target.value }))}
                        className="h-10 rounded-xl bg-white"
                      />
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                          placeholder="Price"
                          type="number"
                          value={variantForm.price}
                          onChange={(e) => setVariantForm((f) => ({ ...f, price: e.target.value }))}
                          className="h-10 rounded-xl bg-white pl-8"
                        />
                      </div>
                      <Button
                        type="button"
                        className="h-10 rounded-xl bg-orange-500 hover:bg-orange-600"
                        onClick={onAddVariant}
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        Add
                      </Button>
                    </div>
                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                      <Checkbox
                        checked={variantForm.is_default}
                        onCheckedChange={(v) =>
                          setVariantForm((f) => ({ ...f, is_default: Boolean(v) }))
                        }
                      />
                      Set as default variant
                    </label>
                  </div>
                </SectionCard>
              </div>
            ) : null}

            {formTab === "addons" ? (
              <div className="space-y-4">
                <SectionCard
                  title="Extras"
                  description="Like PetPooja — add paid extras directly. Customers see these under “Extras” when ordering."
                >
                  {extrasGroup && extrasGroup.options.length > 0 ? (
                    <div className="mb-4 overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5">Extra name</th>
                            <th className="px-4 py-2.5">Price</th>
                            <th className="w-24 px-4 py-2.5" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {extrasGroup.options.map((opt) => {
                            const isEditing =
                              editingOptionRef?.groupKey === extrasGroup.key &&
                              editingOptionRef?.optionKey === opt.key;
                            return (
                              <tr key={opt.key} className="bg-white">
                                {isEditing ? (
                                  <>
                                    <td className="px-4 py-2">
                                      <Input
                                        value={editOptionDraft.name}
                                        onChange={(e) =>
                                          setEditOptionDraft((d) => ({
                                            ...d,
                                            name: e.target.value,
                                          }))
                                        }
                                        className="h-9 rounded-lg"
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="relative">
                                        <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                        <Input
                                          type="number"
                                          min="0"
                                          value={editOptionDraft.price}
                                          onChange={(e) =>
                                            setEditOptionDraft((d) => ({
                                              ...d,
                                              price: e.target.value,
                                            }))
                                          }
                                          className="h-9 rounded-lg pl-7"
                                        />
                                      </div>
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-emerald-600 hover:bg-emerald-50"
                                          onClick={() => {
                                            void (async () => {
                                              const ok = await onUpdateAddonOption(
                                                extrasGroup.key,
                                                opt.key,
                                                editOptionDraft,
                                              );
                                              if (ok !== false) setEditingOptionRef(null);
                                            })();
                                          }}
                                          aria-label="Save extra"
                                        >
                                          <Check className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-slate-500 hover:bg-slate-100"
                                          onClick={() => setEditingOptionRef(null)}
                                          aria-label="Cancel edit"
                                        >
                                          <X className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </td>
                                  </>
                                ) : (
                                  <>
                                    <td className="px-4 py-3 font-medium text-slate-800">
                                      {opt.name}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">
                                      {Number(opt.price) > 0 ? `+₹${opt.price}` : "Free"}
                                    </td>
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-slate-500 hover:bg-slate-100"
                                          onClick={() => {
                                            setEditingVariantKey(null);
                                            setEditingOptionRef({
                                              groupKey: extrasGroup.key,
                                              optionKey: opt.key,
                                            });
                                            setEditOptionDraft({
                                              name: opt.name,
                                              price: String(opt.price),
                                            });
                                          }}
                                          aria-label="Edit extra"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-red-500 hover:bg-red-50"
                                          onClick={() =>
                                            onRemoveAddonOption(extrasGroup.key, opt.key)
                                          }
                                          aria-label="Delete extra"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="mb-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
                      <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">No extras yet</p>
                      <p className="mt-1 text-xs text-slate-400">
                        e.g. Extra cheese ₹30, Dip ₹20, Coke ₹40
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-orange-700">
                      Add extra
                    </p>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                      <Input
                        placeholder="e.g. Extra cheese, Dip, Coke"
                        value={extraForm.name}
                        onChange={(e) => setExtraForm((f) => ({ ...f, name: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") onAddExtra();
                        }}
                        className="h-10 rounded-xl bg-white"
                      />
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                          placeholder="Extra price"
                          type="number"
                          min="0"
                          value={extraForm.price}
                          onChange={(e) => setExtraForm((f) => ({ ...f, price: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") onAddExtra();
                          }}
                          className="h-10 rounded-xl bg-white pl-8"
                        />
                      </div>
                      <Button
                        type="button"
                        className="h-10 rounded-xl bg-orange-500 hover:bg-orange-600"
                        onClick={onAddExtra}
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        Add
                      </Button>
                    </div>
                  </div>
                </SectionCard>

                {/* Advanced: choice sections */}
                <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-4 py-3.5 text-left"
                    onClick={() => setShowAdvancedAddons((v) => !v)}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-800">Choice sections (advanced)</p>
                      <p className="text-xs text-slate-500">
                        Only if customer must pick one — e.g. “Choose bread”, “Select dip”
                      </p>
                    </div>
                    <ChevronDown
                      className={cn(
                        "h-5 w-5 shrink-0 text-slate-400 transition-transform",
                        showAdvancedAddons && "rotate-180",
                      )}
                    />
                  </button>

                  {showAdvancedAddons ? (
                    <div className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-3">
                      {customAddonGroups.length > 0 ? (
                        customAddonGroups.map((group) => (
                          <div
                            key={group.key}
                            className="rounded-xl border border-slate-100 bg-slate-50/50 p-3"
                          >
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-slate-800">{group.name}</p>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "mt-1 rounded-full text-[10px]",
                                    group.is_required
                                      ? "border-red-200 bg-red-50 text-red-700"
                                      : "border-slate-200 text-slate-600",
                                  )}
                                >
                                  {group.is_required ? "Must pick one" : "Optional — pick one"}
                                </Badge>
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-red-500 hover:bg-red-50"
                                onClick={() => onRemoveAddonGroup(group.key)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            {group.options.length > 0 ? (
                              <div className="mb-3 space-y-1.5">
                                {group.options.map((opt) => {
                                  const isEditing =
                                    editingOptionRef?.groupKey === group.key &&
                                    editingOptionRef?.optionKey === opt.key;
                                  if (isEditing) {
                                    return (
                                      <div
                                        key={opt.key}
                                        className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2"
                                      >
                                        <Input
                                          value={editOptionDraft.name}
                                          onChange={(e) =>
                                            setEditOptionDraft((d) => ({
                                              ...d,
                                              name: e.target.value,
                                            }))
                                          }
                                          className="h-9 min-w-[8rem] flex-1 rounded-lg"
                                        />
                                        <div className="relative w-28">
                                          <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                          <Input
                                            type="number"
                                            min="0"
                                            value={editOptionDraft.price}
                                            onChange={(e) =>
                                              setEditOptionDraft((d) => ({
                                                ...d,
                                                price: e.target.value,
                                              }))
                                            }
                                            className="h-9 rounded-lg pl-7"
                                          />
                                        </div>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-emerald-600"
                                          onClick={() => {
                                            void (async () => {
                                              const ok = await onUpdateAddonOption(
                                                group.key,
                                                opt.key,
                                                editOptionDraft,
                                              );
                                              if (ok !== false) setEditingOptionRef(null);
                                            })();
                                          }}
                                          aria-label="Save option"
                                        >
                                          <Check className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8 text-slate-500"
                                          onClick={() => setEditingOptionRef(null)}
                                          aria-label="Cancel edit"
                                        >
                                          <X className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <div
                                      key={opt.key}
                                      className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm"
                                    >
                                      <span className="font-medium text-slate-700">{opt.name}</span>
                                      <div className="flex items-center gap-2">
                                        <span className="text-slate-500">
                                          {Number(opt.price) > 0 ? `+₹${opt.price}` : "Free"}
                                        </span>
                                        <button
                                          type="button"
                                          className="text-xs font-medium text-slate-500 hover:text-slate-800"
                                          onClick={() => {
                                            setEditingVariantKey(null);
                                            setEditingOptionRef({
                                              groupKey: group.key,
                                              optionKey: opt.key,
                                            });
                                            setEditOptionDraft({
                                              name: opt.name,
                                              price: String(opt.price),
                                            });
                                          }}
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          className="text-xs font-medium text-red-500"
                                          onClick={() => onRemoveAddonOption(group.key, opt.key)}
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : null}

                            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                              <Input
                                placeholder="Choice name"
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
                                className="h-9 rounded-lg bg-white text-sm"
                              />
                              <Input
                                placeholder="Price"
                                type="number"
                                value={optionForms[group.key]?.price ?? ""}
                                onChange={(e) =>
                                  setOptionForms((prev) => ({
                                    ...prev,
                                    [group.key]: {
                                      name: prev[group.key]?.name ?? "",
                                      price: e.target.value,
                                    },
                                  }))
                                }
                                className="h-9 rounded-lg bg-white text-sm"
                              />
                              <Button
                                size="sm"
                                type="button"
                                className="h-9 rounded-lg"
                                onClick={() => onAddAddonOption(group.key)}
                              >
                                Add
                              </Button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">
                          No choice sections yet. Use this only when the customer must pick from a
                          named group.
                        </p>
                      )}

                      <div className="rounded-xl border border-dashed border-slate-200 p-4">
                        <Field label="New choice section">
                          <Input
                            placeholder='e.g. "Choose your bread", "Select dip"'
                            value={groupForm.name}
                            onChange={(e) => setGroupForm((f) => ({ ...f, name: e.target.value }))}
                            className="h-10 rounded-xl"
                          />
                        </Field>
                        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                          <Checkbox
                            checked={groupForm.is_required}
                            onCheckedChange={(v) =>
                              setGroupForm((f) => ({ ...f, is_required: Boolean(v) }))
                            }
                          />
                          Customer must pick one option
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-3 h-9 rounded-xl"
                          onClick={onAddAddonGroup}
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          Add choice section
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Live preview sidebar */}
          <aside className="hidden w-72 shrink-0 border-l border-slate-100 bg-slate-50/80 p-5 lg:block">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Live preview</p>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="aspect-[4/3] bg-slate-100">
                {previewImage ? (
                  <img src={previewImage} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-300">
                    <UtensilsCrossed className="h-10 w-10" />
                  </div>
                )}
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900 line-clamp-2">
                    {itemForm.name || "Item name"}
                  </p>
                  <FoodTypeIcon type={itemForm.food_type} size="xs" />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{categoryName}</p>
                <p className="mt-2 font-heading text-lg font-bold text-orange-600">
                  {previewPriceLabel}
                  {Number(itemForm.discount_percent) > 0 && effectiveBase > 0 ? (
                    <span className="ml-1.5 text-sm font-normal text-slate-400 line-through">
                      ₹{effectiveBase.toFixed(0)}
                    </span>
                  ) : null}
                </p>
                {itemType === "combo" && comboRows.length > 0 ? (
                  <ul className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                    {comboRows.map((row) => {
                      const component = standardMenuItems.find((entry) => entry.id === row.component_item);
                      return (
                        <li key={row.tempId}>
                          {row.quantity > 1 ? `${row.quantity}× ` : ""}
                          {component?.name ?? "Item"}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {itemForm.description ? (
                  <p className="mt-2 line-clamp-3 text-xs text-slate-500">{itemForm.description}</p>
                ) : null}
                {itemForm.tags ? (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {itemForm.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .slice(0, 4)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {!itemForm.is_available ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Out of stock
                    </Badge>
                  ) : null}
                  {itemForm.is_featured ? (
                    <Badge className="bg-amber-100 text-[10px] text-amber-800 hover:bg-amber-100">
                      Featured
                    </Badge>
                  ) : null}
                  {displayVariants.length > 0 ? (
                    <Badge variant="outline" className="text-[10px]">
                      {displayVariants.length} variants
                    </Badge>
                  ) : null}
                  {totalAddonCount > 0 ? (
                    <Badge variant="outline" className="text-[10px]">
                      {totalAddonCount} extras
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-6 py-4">
          <p className="text-xs text-slate-500">
            {editingItem
              ? "Changes apply immediately after save."
              : "Variants & add-ons are saved together with the item."}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              className="min-w-[120px] rounded-xl bg-orange-500 hover:bg-orange-600"
              disabled={saving}
              onClick={onSave}
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-2 h-4 w-4" />
              )}
              {editingItem ? "Save changes" : "Create item"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OwnerMenuItemDialog;
