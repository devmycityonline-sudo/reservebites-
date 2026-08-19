import { useEffect, useMemo, useState } from "react";
import { Heart, Minus, Plus, Share2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { getSavedCustomization, saveCustomization } from "@/lib/itemCustomizationMemory";
import { getMenuItemImage, MENU_ITEM_IMAGE_FALLBACK } from "@/lib/menuItemImage";
import type { APIMenuItem, AddToCartPayload } from "@/types/customer";
import { MAX_ITEM_QUANTITY } from "@/lib/constants";

type InitialCustomization = {
  variant_id?: number | null;
  selected_addons?: number[];
  special_instructions?: string;
  quantity?: number;
};

type Props = {
  item: APIMenuItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: number | null;
  serviceType: AddToCartPayload["service_type"];
  onConfirm: (payload: AddToCartPayload) => Promise<void>;
  initialValues?: InitialCustomization;
  /** When false, open with menu defaults instead of local saved customization. */
  prefillFromMemory?: boolean;
  confirmLabel?: string;
  browseOnly?: boolean;
  onBrowseAction?: () => void;
  browseActionLabel?: string;
  showFavoriteActions?: boolean;
  isFavorited?: boolean;
  favoriteLoading?: boolean;
  onFavoriteToggle?: () => void;
  onShare?: () => void;
};

function parsePrice(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function computeUnitPrice(item: APIMenuItem, variantId: number | null, addonIds: number[]): number {
  const variant = item.variants.find((v) => v.id === variantId);
  const base = variant ? parsePrice(variant.price) : parsePrice(item.discounted_price || item.base_price);

  let addonsTotal = 0;
  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        addonsTotal += parsePrice(option.price);
      }
    }
  }
  return base + addonsTotal;
}

const MenuItemCustomizeSheet = ({
  item,
  open,
  onOpenChange,
  branchId,
  serviceType,
  onConfirm,
  initialValues,
  prefillFromMemory = true,
  confirmLabel,
  browseOnly = false,
  onBrowseAction,
  browseActionLabel,
  showFavoriteActions = false,
  isFavorited = false,
  favoriteLoading = false,
  onFavoriteToggle,
  onShare,
}: Props) => {
  const [variantId, setVariantId] = useState<string>("");
  const [selectedAddons, setSelectedAddons] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isCombo = item?.item_type === "combo";
  const showCustomizationPicker = !browseOnly && !isCombo;

  useEffect(() => {
    if (!item || !open) return;

    if (isCombo) {
      setVariantId("");
      setSelectedAddons([]);
      setSpecialInstructions(initialValues?.special_instructions?.trim() ?? "");
      setQuantity(Math.min(MAX_ITEM_QUANTITY, Math.max(1, initialValues?.quantity ?? 1)));
      return;
    }

    const stored =
      !initialValues && prefillFromMemory ? getSavedCustomization(item.id) : null;
    const saved = initialValues
      ? {
          variant_id: initialValues.variant_id ?? null,
          selected_addons: initialValues.selected_addons ?? [],
          special_instructions: initialValues.special_instructions ?? "",
        }
      : stored;

    const defaultVariant =
      (saved?.variant_id
        ? item.variants.find((v) => v.id === saved.variant_id)
        : null) ??
      item.variants.find((v) => v.is_default) ??
      item.variants[0];

    setVariantId(defaultVariant ? String(defaultVariant.id) : "");
    setSelectedAddons(saved?.selected_addons ?? []);
    setSpecialInstructions(
      (initialValues?.special_instructions ?? saved?.special_instructions ?? "").trim(),
    );
    setQuantity(Math.min(MAX_ITEM_QUANTITY, Math.max(1, initialValues?.quantity ?? 1)));
  }, [item, open, initialValues, prefillFromMemory, isCombo]);

  const unitPrice = useMemo(() => {
    if (!item) return 0;
    if (isCombo) return parsePrice(item.discounted_price || item.base_price);
    const vId = variantId ? Number(variantId) : null;
    return computeUnitPrice(item, vId, selectedAddons);
  }, [item, isCombo, variantId, selectedAddons]);

  const lineTotal = unitPrice * quantity;

  const toggleAddon = (groupId: number, optionId: number, maxSelect: number, checked: boolean) => {
    if (!item) return;
    const group = item.addon_groups.find((g) => g.id === groupId);
    if (!group) return;

    const groupOptionIds = group.options.map((o) => o.id);
    const currentInGroup = selectedAddons.filter((id) => groupOptionIds.includes(id));

    if (checked) {
      if (maxSelect === 1) {
        setSelectedAddons((prev) => [...prev.filter((id) => !groupOptionIds.includes(id)), optionId]);
        return;
      }
      if (currentInGroup.length >= maxSelect) {
        toast.error(`You can pick at most ${maxSelect} from ${group.name}`);
        return;
      }
      setSelectedAddons((prev) => [...prev, optionId]);
    } else {
      setSelectedAddons((prev) => prev.filter((id) => id !== optionId));
    }
  };

  const handleAddonOptionClick = (
    groupId: number,
    optionId: number,
    maxSelect: number,
    isChecked: boolean,
  ) => {
    if (isChecked) {
      toggleAddon(groupId, optionId, maxSelect, false);
    } else {
      toggleAddon(groupId, optionId, maxSelect, true);
    }
  };

  const handleVariantClick = (id: number) => {
    if (!item || item.variants.length === 0) return;
    setVariantId(String(id));
  };

  const validate = (): boolean => {
    if (!item) return false;
    if (isCombo) return true;
    if (item.variants.length > 0 && !variantId) {
      toast.error("Please select a size / variant");
      return false;
    }
    for (const group of item.addon_groups) {
      const groupOptionIds = group.options.map((o) => o.id);
      const picked = selectedAddons.filter((id) => groupOptionIds.includes(id)).length;
      if (group.is_required && picked < Math.max(1, group.min_select)) {
        toast.error(`Please select ${group.name}`);
        return false;
      }
      if (picked < group.min_select) {
        toast.error(`Select at least ${group.min_select} option(s) for ${group.name}`);
        return false;
      }
    }
    return true;
  };

  const handleAdd = async () => {
    if (!item || !branchId) return;
    if (!validate()) return;

    setSubmitting(true);
    try {
      const vId = variantId ? Number(variantId) : null;
      const instructions = specialInstructions.trim();
      await onConfirm({
        branch_id: branchId,
        menu_item_id: item.id,
        variant_id: vId,
        quantity,
        selected_addons: selectedAddons,
        special_instructions: instructions,
        service_type: serviceType,
      });
      saveCustomization(item.id, {
        variant_id: vId,
        selected_addons: selectedAddons,
        special_instructions: instructions,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (!item) return null;

  const addButtonLabel =
    submitting ? "Adding..." : confirmLabel ?? `Add to cart \u2014 \u20B9${lineTotal.toFixed(0)}`;

  const heroIconBtn =
    "h-9 w-9 rounded-full border-0 bg-black/40 text-white shadow-md backdrop-blur-sm hover:bg-black/55";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" showClose={false}>
        <div className="relative -mx-6 -mt-6 mb-4 overflow-hidden rounded-t-lg">
          <img
            src={getMenuItemImage(item.image)}
            alt={item.name}
            className="h-44 w-full object-cover sm:h-52"
            onError={(e) => {
              if (e.currentTarget.src !== MENU_ITEM_IMAGE_FALLBACK) {
                e.currentTarget.src = MENU_ITEM_IMAGE_FALLBACK;
              }
            }}
          />
          <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
            {showFavoriteActions && onShare ? (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className={heroIconBtn}
                onClick={onShare}
                aria-label="Share item"
              >
                <Share2 className="h-4 w-4 shrink-0 stroke-[2]" aria-hidden />
              </Button>
            ) : null}
            {showFavoriteActions && onFavoriteToggle ? (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className={cn(heroIconBtn, isFavorited && "text-orange-300")}
                onClick={onFavoriteToggle}
                disabled={favoriteLoading}
                aria-label={isFavorited ? "Remove from saved restaurants" : "Save restaurant"}
              >
                <Heart
                  className={cn("h-4 w-4 shrink-0 stroke-[2]", isFavorited && "fill-current")}
                  aria-hidden
                />
              </Button>
            ) : null}
            <DialogClose asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className={heroIconBtn}
                aria-label="Close"
              >
                <X className="h-4 w-4 shrink-0 stroke-[2]" aria-hidden />
              </Button>
            </DialogClose>
          </div>
        </div>

        <DialogHeader>
          <DialogTitle>{item.name}</DialogTitle>
          <DialogDescription>
            {browseOnly
              ? item.description || "Menu details \u2014 order with staff when dining in"
              : isCombo
                ? "Fixed combo \u2014 includes the items below"
                : item.description || "Choose options and add to your order"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {isCombo && item.combo_components?.length ? (
            <section className="rounded-xl border border-orange-100 bg-orange-50/50 p-3">
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Includes</h3>
              <ul className="space-y-1 text-sm text-slate-600">
                {item.combo_components.map((component) => (
                  <li key={`${component.component_item}-${component.variant ?? "base"}`}>
                    {component.quantity > 1 ? `${component.quantity}\u00D7 ` : ""}
                    {component.component_name}
                    {component.variant_name ? ` (${component.variant_name})` : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {showCustomizationPicker && item.variants.length > 0 ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Choose size</h3>
              <div className="space-y-2">
                {item.variants.map((variant) => {
                  const selected = variantId === String(variant.id);
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => handleVariantClick(variant.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between rounded-xl border p-3 text-left transition-colors",
                        selected && "border-[#f05a28] bg-orange-50",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                            selected ? "border-[#f05a28] bg-[#f05a28]" : "border-slate-300 bg-white",
                          )}
                          aria-hidden
                        >
                          {selected ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                        </span>
                        <span className="text-sm font-medium">{variant.name}</span>
                      </div>
                      <span className="text-base font-bold">
                        {"\u20B9"}
                        {parsePrice(variant.price).toFixed(0)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {showCustomizationPicker
            ? item.addon_groups.map((group) => (
                <section key={group.id}>
                  <div className="mb-2">
                    <h3 className="text-sm font-semibold">
                      {group.name}
                      {group.is_required ? <span className="text-red-500"> *</span> : null}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {group.max_select === 1
                        ? "Pick one"
                        : `Pick ${group.min_select}\u2013${group.max_select}`}
                    </p>
                  </div>
                  <div className="space-y-2">
                    {group.options.map((option) => {
                      const checked = selectedAddons.includes(option.id);
                      const useRadio = group.max_select === 1;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() =>
                            handleAddonOptionClick(group.id, option.id, group.max_select, checked)
                          }
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between rounded-xl border p-3 text-left transition-colors",
                            checked && "border-[#f05a28] bg-orange-50",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            {useRadio ? (
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                                  checked ? "border-[#f05a28] bg-[#f05a28]" : "border-slate-300 bg-white",
                                )}
                                aria-hidden
                              >
                                {checked ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                              </span>
                            ) : (
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(v) =>
                                  toggleAddon(group.id, option.id, group.max_select, Boolean(v))
                                }
                                onClick={(e) => e.stopPropagation()}
                              />
                            )}
                            <span className="text-sm">{option.name}</span>
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {parsePrice(option.price) > 0
                              ? `+\u20B9${parsePrice(option.price).toFixed(0)}`
                              : "Free"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))
            : null}

          {showCustomizationPicker ? (
            <section className="space-y-2">
              <Label htmlFor="cooking-request" className="text-sm font-semibold text-slate-800">
                Add a cooking request (optional)
              </Label>
              <Textarea
                id="cooking-request"
                value={specialInstructions}
                onChange={(event) => setSpecialInstructions(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="E.g. less spicy, no onion, well done..."
                className="resize-none rounded-xl"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                The restaurant will try its best to accommodate your request. Refunds or cancellations
                may not be possible once the order is placed.
              </p>
            </section>
          ) : null}

          {!browseOnly ? (
            <section className="rounded-xl border bg-muted/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Quantity</span>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-6 text-center font-bold">{quantity}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className={cn("h-8 w-8", quantity >= MAX_ITEM_QUANTITY && "cursor-not-allowed opacity-50")}
                    disabled={quantity >= MAX_ITEM_QUANTITY}
                    onClick={() => setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {quantity >= MAX_ITEM_QUANTITY ? (
                <p className="mt-1 text-xs text-muted-foreground">Maximum {MAX_ITEM_QUANTITY} per order</p>
              ) : null}
            </section>
          ) : (
            <section className="rounded-xl border bg-muted/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Price</span>
                <span className="text-sm font-bold">
                  {"\u20B9"}
                  {lineTotal.toFixed(0)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Browse only \u2014 book a table or order with staff for dine-in
              </p>
            </section>
          )}
        </div>

        <DialogFooter>
          {browseOnly ? (
            <>
              {onBrowseAction ? (
                <Button
                  className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={() => {
                    onOpenChange(false);
                    onBrowseAction();
                  }}
                >
                  {browseActionLabel ?? "Book Table"}
                </Button>
              ) : null}
              <Button
                variant={onBrowseAction ? "outline" : "default"}
                className={cn(
                  "w-full",
                  !onBrowseAction && "bg-[#f05a28] text-white hover:bg-[#d94f21]",
                )}
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
            </>
          ) : (
            <Button
              className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
              onClick={() => void handleAdd()}
              disabled={submitting}
            >
              {addButtonLabel}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default MenuItemCustomizeSheet;
