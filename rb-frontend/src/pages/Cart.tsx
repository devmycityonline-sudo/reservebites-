import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Check, Loader2, Minus, Plus, SlidersHorizontal, Tag, Trash2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import { FoodTypeIcon } from "@/components/menu/FoodTypeIcon";
import { CartItemThumbnail } from "@/components/cart/CartItemThumbnail";
import { useCartContext } from "@/components/cart/CartContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { CartOfferPicker } from "@/components/offers/CartOfferPicker";
import { offerApi } from "@/services/offerService";
import { publicApi } from "@/services/customerApi";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import type { APIMenuItem, CartItemAPI, CartServiceType } from "@/types/customer";
import type { Offer } from "@/types/offer";
import { toApiServiceType } from "@/types/offer";
import { resolveCartCheckoutPath } from "@/lib/cartCheckoutRouting";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { menuItemNeedsCustomization } from "@/lib/menuItemCart";
import {
  formatAppliedOfferSummary,
  buildCartEligibilityContext,
  buildItemNameLookup,
  buildItemNameLookupFromOffers,
  collectOfferReferencedItemIds,
  enrichOfferWithItemNames,
  formatOfferApplyError,
  normalizeMenuItemId,
  shouldShowOfferApplyBanner,
} from "@/lib/offerEligibility";
import { clearPendingOffer, getPendingOffer } from "@/lib/offerNavigation";
import { consumeReorderSkippedNotice, formatReorderSkippedMessage } from "@/lib/reorderNotice";

const OFFER_CELEBRATE_MS = 1000;

const Cart = () => {
  const navigate = useNavigate();
  const {
    cart,
    items,
    restaurantId,
    restaurantName,
    mode,
    updateQuantity,
    removeItem,
    addItem,
    loading,
    appliedOffer,
    applyOffer,
    clearAppliedOffer,
    getOrderTotals,
  } = useCartContext();

  const [coupon, setCoupon] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [availableOffers, setAvailableOffers] = useState<Offer[]>([]);
  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [customizeCartItem, setCustomizeCartItem] = useState<CartItemAPI | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuByItemId, setMenuByItemId] = useState<Map<number, APIMenuItem>>(new Map());
  const [offerItemNames, setOfferItemNames] = useState<Map<number, string>>(new Map());
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);
  const [offerCelebrate, setOfferCelebrate] = useState(false);

  const hasMountedOfferRef = useRef(false);
  const prevAppliedOfferCodeRef = useRef<string | null>(null);
  const celebrateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    subtotal,
    deliveryFee,
    packagingFee,
    platformFee,
    taxAmount,
    discount,
    total,
    freeDelivery,
    taxUnavailable,
    taxPending,
    taxError,
  } = getOrderTotals();

  const cartMenuItemIds = useMemo(
    () => [...new Set(items.map((item) => item.menu_item))].sort((a, b) => a - b).join(","),
    [items],
  );

  const offerReferencedItemIds = useMemo(
    () => collectOfferReferencedItemIds(availableOffers),
    [availableOffers],
  );
  const offerReferencedItemIdsKey = offerReferencedItemIds.join(",");

  const itemNameLookup = useMemo(
    () =>
      buildItemNameLookup([
        buildItemNameLookupFromOffers(availableOffers),
        [...offerItemNames.entries()],
        [...menuByItemId.entries()].map(([id, item]) => [id, item.name] as const),
        items.map((item) => [item.menu_item, item.menu_item_name] as const),
      ]),
    [availableOffers, offerItemNames, menuByItemId, items],
  );

  const offersForPicker = useMemo(
    () => availableOffers.map((offer) => enrichOfferWithItemNames(offer, itemNameLookup)),
    [availableOffers, itemNameLookup],
  );

  useEffect(() => {
    const notice = consumeReorderSkippedNotice();
    if (notice) {
      setReorderNotice(formatReorderSkippedMessage(notice));
    }
  }, []);

  useEffect(() => {
    if (appliedOffer?.code) {
      setCoupon(appliedOffer.code);
    }
  }, [appliedOffer?.code]);

  useEffect(() => {
    if (!restaurantId) {
      setAvailableOffers([]);
      return;
    }
    const serviceType = toApiServiceType(cart?.service_type ?? mode ?? undefined);
    const branchId = cart?.branch ?? undefined;
    offerApi
      .listPublic(restaurantId, serviceType, branchId)
      .then((res) => setAvailableOffers(res.data))
      .catch(() => setAvailableOffers([]));
  }, [restaurantId, cart?.service_type, cart?.branch, mode]);

  useEffect(() => {
    if (!cart?.branch || items.length === 0) {
      setMenuByItemId(new Map());
      return;
    }
    let cancelled = false;
    publicApi
      .getPublicBranchMenu(cart.branch)
      .then((res) => {
        if (cancelled) return;
        const next = new Map<number, APIMenuItem>();
        for (const category of res.data) {
          for (const menuItem of category.items ?? []) {
            const id = normalizeMenuItemId(menuItem.id);
            if (id != null) next.set(id, menuItem);
          }
        }
        setMenuByItemId(next);
      })
      .catch(() => {
        if (!cancelled) setMenuByItemId(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [cart?.branch, cartMenuItemIds, items.length]);

  useEffect(() => {
    if (!cart?.branch || offerReferencedItemIds.length === 0) {
      setOfferItemNames(new Map());
      return;
    }
    let cancelled = false;
    publicApi
      .getPublicBranchMenuItemLabels(cart.branch, offerReferencedItemIds)
      .then((res) => {
        if (cancelled) return;
        const next = new Map<number, string>();
        for (const row of res.data.items ?? []) {
          const id = normalizeMenuItemId(row.id);
          const name = row.name?.trim();
          if (id != null && name) next.set(id, name);
        }
        setOfferItemNames(next);
      })
      .catch(() => {
        if (!cancelled) setOfferItemNames(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [cart?.branch, offerReferencedItemIdsKey]);

  const triggerOfferCelebration = (code: string, savings: number) => {
    setOfferCelebrate(true);
    if (celebrateTimeoutRef.current) {
      clearTimeout(celebrateTimeoutRef.current);
    }
    celebrateTimeoutRef.current = setTimeout(() => {
      setOfferCelebrate(false);
      celebrateTimeoutRef.current = null;
    }, OFFER_CELEBRATE_MS);

    const roundedSavings = Math.round(savings);
    toast.success(
      roundedSavings > 0
        ? `🎉 Offer applied! You saved ₹${roundedSavings}`
        : `🎉 Offer ${code} applied!`,
      { duration: 2800 },
    );
  };

  useEffect(() => {
    const nextCode = appliedOffer?.code ?? null;

    if (!hasMountedOfferRef.current) {
      hasMountedOfferRef.current = true;
      prevAppliedOfferCodeRef.current = nextCode;
      return;
    }

    const prevCode = prevAppliedOfferCodeRef.current;
    if (nextCode && !prevCode) {
      triggerOfferCelebration(nextCode, appliedOffer?.discountAmount ?? discount);
    }

    prevAppliedOfferCodeRef.current = nextCode;
  }, [appliedOffer, discount]);

  useEffect(() => {
    return () => {
      if (celebrateTimeoutRef.current) {
        clearTimeout(celebrateTimeoutRef.current);
      }
    };
  }, []);

  /** Resolves explicit Apply error copy; does not toast (callers toast once). */
  const resolveOfferApplyFailureMessage = (code: string, error?: string): string | null => {
    const message = formatOfferApplyError(error);
    const offer = offersForPicker.find((row) => row.code.toUpperCase() === code.trim().toUpperCase());
    const cartContext = buildCartEligibilityContext(items, subtotal);
    if (!shouldShowOfferApplyBanner(message, offer, cartContext)) return null;
    return message;
  };

  useEffect(() => {
    const pending = getPendingOffer();
    if (!pending || !restaurantId || appliedOffer) return;
    if (pending.restaurantId !== restaurantId || items.length === 0) return;
    void applyOffer(pending.code).then(() => {
      clearPendingOffer();
      // Prefill coupon so a failed auto-apply remains retryable via Apply — no error toast.
      setCoupon(pending.code);
    });
  }, [restaurantId, items.length, appliedOffer, applyOffer]);

  const handleApplyCoupon = async () => {
    if (appliedOffer) {
      clearAppliedOffer();
      setCoupon("");
      toast.success("Coupon removed");
      return;
    }
    if (!coupon.trim()) {
      toast.error("Enter a coupon code");
      return;
    }
    setCouponLoading(true);
    try {
      const result = await applyOffer(coupon.trim());
      if (!result.ok) {
        const message = resolveOfferApplyFailureMessage(coupon.trim(), result.error);
        if (message) toast.error(message);
        return;
      }
    } finally {
      setCouponLoading(false);
    }
  };

  const handleUseOfferCode = async (code: string) => {
    setCoupon(code);
    setCouponLoading(true);
    try {
      const result = await applyOffer(code);
      if (!result.ok) {
        const message = resolveOfferApplyFailureMessage(code, result.error);
        if (message) toast.error(message);
        return;
      }
    } finally {
      setCouponLoading(false);
    }
  };

  const handlePlaceOrder = () => {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    navigate(resolveCartCheckoutPath(mode, cart?.restaurant?.slug));
  };

  const openCustomize = async (cartItem: CartItemAPI) => {
    if (!cart?.branch) {
      toast.error("Cannot customize this item");
      return;
    }
    const cached = menuByItemId.get(cartItem.menu_item);
    if (cached) {
      if (!menuItemNeedsCustomization(cached)) return;
      setCustomizeCartItem(cartItem);
      setCustomizeItem(cached);
      setCustomizeOpen(true);
      return;
    }
    setMenuLoading(true);
    setCustomizeCartItem(cartItem);
    try {
      const res = await publicApi.getPublicBranchMenu(cart.branch);
      const menuItem = filterMenuCategoriesWithItems(res.data)
        .flatMap((cat) => cat.items)
        .find((item) => item.id === cartItem.menu_item);
      if (!menuItem) {
        toast.error("Menu item not found");
        return;
      }
      if (!menuItemNeedsCustomization(menuItem)) return;
      setMenuByItemId((prev) => new Map(prev).set(menuItem.id, menuItem));
      setCustomizeItem(menuItem);
      setCustomizeOpen(true);
    } catch {
      toast.error("Failed to load item options");
    } finally {
      setMenuLoading(false);
    }
  };

  const handleCustomizeConfirm = async (payload: Parameters<typeof addItem>[0]) => {
    if (!customizeCartItem || !customizeItem || !cart?.restaurant) return;
    const addonLabels: string[] = [];
    for (const group of customizeItem.addon_groups) {
      for (const opt of group.options) {
        if ((payload.selected_addons ?? []).includes(opt.id)) addonLabels.push(opt.name);
      }
    }
    const variant = customizeItem.variants.find((v) => v.id === payload.variant_id);
    await removeItem(customizeCartItem.id);
    await addItem(payload, {
      menu_item_name: customizeItem.name,
      menu_item_image: customizeItem.image,
      variant_name: variant?.name ?? null,
      unit_price: customizeCartItem.unit_price,
      addon_labels: addonLabels,
      restaurant: cart.restaurant,
    });
    toast.success("Item updated");
  };

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-heading font-bold">Your Cart</h1>
            {restaurantName && (
              <p className="text-sm text-muted-foreground">from {restaurantName}</p>
            )}
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted-foreground">Loading cart...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-5xl mb-4">🛒</p>
            <h2 className="font-heading font-semibold text-xl mb-2">Your cart is empty</h2>
            <p className="text-muted-foreground mb-4">Add delicious items from restaurants</p>
            <Link to="/">
              <Button className="gradient-primary text-primary-foreground">Browse Restaurants</Button>
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-4">
              {reorderNotice ? (
                <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p>{reorderNotice}</p>
                </div>
              ) : null}

              <div className="bg-card rounded-xl border divide-y">
                {items.map((cartItem) => {
                  const menuMeta = menuByItemId.get(cartItem.menu_item);
                  const showCustomize = menuMeta ? menuItemNeedsCustomization(menuMeta) : false;

                  return (
                  <div key={cartItem.id} className="flex gap-3 p-4">
                    <CartItemThumbnail
                      image={cartItem.menu_item_image || menuMeta?.image}
                      name={cartItem.menu_item_name}
                      foodType={menuMeta?.food_type}
                      size="md"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          {menuMeta?.food_type ? (
                            <FoodTypeIcon type={menuMeta.food_type} size="xs" className="mt-0.5" />
                          ) : null}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-snug">{cartItem.menu_item_name}</p>
                            {cartItem.variant_name ? (
                              <p className="text-xs text-muted-foreground">{cartItem.variant_name}</p>
                            ) : null}
                            {cartItem.addon_labels?.length > 0 ? (
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {cartItem.addon_labels.join(", ")}
                              </p>
                            ) : null}
                            {cartItem.combo_components?.length ? (
                              <ul className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">
                                {cartItem.combo_components.map((component) => (
                                  <li key={`${component.component_item}-${component.variant ?? "base"}`}>
                                    {component.quantity > 1 ? `${component.quantity}× ` : ""}
                                    {component.component_name}
                                    {component.variant_name ? ` (${component.variant_name})` : ""}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {showCustomize ? (
                              <button
                                type="button"
                                className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#f05a28] hover:underline"
                                disabled={menuLoading}
                                onClick={() => void openCustomize(cartItem)}
                              >
                                <SlidersHorizontal className="h-3 w-3" />
                                Customise
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center">
                        <p className="text-sm font-bold tabular-nums">₹{formatMoneyAmount(cartItem.item_total)}</p>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-2 rounded-lg border bg-background px-2 py-1">
                            <button
                              type="button"
                              className="rounded p-0.5 hover:bg-muted"
                              onClick={() => void updateQuantity(cartItem.id, cartItem.quantity - 1)}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center text-sm font-bold tabular-nums">
                              {cartItem.quantity}
                            </span>
                            <button
                              type="button"
                              className="rounded p-0.5 hover:bg-muted"
                              onClick={() => void updateQuantity(cartItem.id, cartItem.quantity + 1)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void removeItem(cartItem.id)}
                            className="rounded p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="bg-card rounded-xl border p-4 space-y-4 sticky top-20">
                <div>
                  <h3 className="font-heading font-semibold text-sm mb-2 flex items-center gap-2">
                    <Tag className="h-4 w-4 text-primary" /> Coupon
                  </h3>
                  <motion.div
                    className="flex gap-2 rounded-lg p-0.5"
                    animate={{
                      boxShadow: offerCelebrate
                        ? "0 0 0 2px rgba(34, 197, 94, 0.45)"
                        : "0 0 0 0px rgba(34, 197, 94, 0)",
                    }}
                    transition={{ duration: 0.35 }}
                  >
                    <Input
                      placeholder="Enter code"
                      value={coupon}
                      onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                      className="text-sm"
                      disabled={Boolean(appliedOffer)}
                    />
                    <div className="flex items-center gap-1.5">
                      <AnimatePresence>
                        {appliedOffer && offerCelebrate ? (
                          <motion.span
                            key="offer-applied-check"
                            initial={{ opacity: 0, scale: 0.5 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.25 }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-green-50 text-green-600"
                            aria-hidden
                          >
                            <Check className="h-4 w-4" />
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                      <Button variant="outline" size="sm" onClick={() => void handleApplyCoupon()} disabled={couponLoading}>
                        {couponLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : appliedOffer ? (
                          "Remove"
                        ) : (
                          "Apply"
                        )}
                      </Button>
                    </div>
                  </motion.div>
                  {!appliedOffer ? (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Enter a code manually or pick from available offers below
                    </p>
                  ) : null}
                  {!appliedOffer && offersForPicker.length > 0 ? (
                    <CartOfferPicker
                      className="mt-3"
                      offers={offersForPicker}
                      selectedCode={appliedOffer?.code}
                      applying={couponLoading}
                      onApply={handleUseOfferCode}
                      cartItems={items}
                      cartSubtotal={subtotal}
                    />
                  ) : null}
                </div>

                <Separator />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>₹{subtotal.toFixed(0)}</span>
                  </div>
                  <AnimatePresence initial={false}>
                    {discount > 0 ? (
                      <motion.div
                        key="cart-discount-row"
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          backgroundColor: offerCelebrate
                            ? ["rgba(34, 197, 94, 0.14)", "rgba(34, 197, 94, 0)"]
                            : "rgba(34, 197, 94, 0)",
                        }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{
                          opacity: { duration: 0.35 },
                          y: { duration: 0.35 },
                          backgroundColor: { duration: 0.85, ease: "easeOut" },
                        }}
                        className="-mx-2 flex justify-between rounded-lg px-2 py-1.5 text-green-600"
                      >
                        <span>
                          Discount
                          {appliedOffer ? (
                            <span className="block text-[10px] font-normal text-green-700/80">
                              {formatAppliedOfferSummary(appliedOffer.offer, discount, freeDelivery)}
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums">-₹{discount.toFixed(0)}</span>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Delivery</span>
                    <span>
                      {deliveryFee === 0 ? <span className="text-green-600">FREE</span> : `₹${deliveryFee.toFixed(0)}`}
                    </span>
                  </div>
                  {packagingFee > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Packaging fee</span>
                      <span>₹{packagingFee.toFixed(0)}</span>
                    </div>
                  ) : null}
                  {platformFee > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Platform fee</span>
                      <span>₹{platformFee.toFixed(0)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {taxPending || taxUnavailable ? 'Estimated tax' : 'Taxes'}
                    </span>
                    <span>
                      {taxPending ? '…' : taxUnavailable ? '—' : `₹${taxAmount.toFixed(0)}`}
                    </span>
                  </div>
                  {taxUnavailable && taxError ? (
                    <p className="text-xs text-amber-700">{taxError}</p>
                  ) : null}
                  <Separator />
                  <div className="flex justify-between font-heading font-bold text-base">
                    <span>Total</span>
                    <motion.span
                      animate={
                        offerCelebrate
                          ? { scale: [1, 1.07, 1], color: ["#111827", "#16a34a", "#111827"] }
                          : { scale: 1, color: "#111827" }
                      }
                      transition={{ duration: 0.75, ease: "easeOut" }}
                      className="tabular-nums"
                    >
                      {taxUnavailable ? '—' : `₹${total.toFixed(0)}`}
                    </motion.span>
                  </div>
                </div>

                <Button
                  className="w-full h-12 gradient-primary text-primary-foreground font-bold text-base"
                  onClick={handlePlaceOrder}
                  disabled={loading || taxUnavailable || taxPending}
                >
                  {taxUnavailable
                    ? 'Tax unavailable'
                    : taxPending
                      ? 'Calculating tax…'
                      : `Checkout · ₹${total.toFixed(0)}`}
                </Button>
              </div>
            </div>
          </div>
        )}
      </PageContainer>

      <MenuItemCustomizeSheet
        item={customizeItem}
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        branchId={cart?.branch ?? null}
        serviceType={
          (cart?.service_type ?? toApiServiceType(mode) ?? "delivery") as CartServiceType
        }
        initialValues={
          customizeCartItem
            ? {
                variant_id: customizeCartItem.variant,
                selected_addons: customizeCartItem.selected_addons ?? [],
                quantity: customizeCartItem.quantity,
              }
            : undefined
        }
        confirmLabel="Update item"
        onConfirm={handleCustomizeConfirm}
      />
    </AppLayout>
  );
};

export default Cart;
