import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Loader2, Minus, Plus, SlidersHorizontal, Tag, Trash2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import { useCartContext } from "@/components/cart/CartContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { offerApi } from "@/services/offerService";
import { publicApi } from "@/services/customerApi";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import { CustomerOfferCard } from "@/components/offers/CustomerOfferCard";
import type { APIMenuItem, CartItemAPI, CartServiceType } from "@/types/customer";
import type { Offer } from "@/types/offer";
import { offerServiceTypeLabel, toApiServiceType } from "@/types/offer";
import { resolveCartCheckoutPath } from "@/lib/cartCheckoutRouting";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { clearPendingOffer, getPendingOffer } from "@/lib/offerNavigation";
import { consumeReorderSkippedNotice, formatReorderSkippedMessage } from "@/lib/reorderNotice";
import { cn } from "@/lib/utils";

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
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);

  const { subtotal, deliveryFee, taxAmount, discount, total, freeDelivery } = getOrderTotals();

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
    const pending = getPendingOffer();
    if (!pending || !restaurantId || appliedOffer) return;
    if (pending.restaurantId !== restaurantId || items.length === 0) return;
    void applyOffer(pending.code).then((result) => {
      if (result.ok) {
        clearPendingOffer();
        setCoupon(pending.code);
        toast.success(`Offer ${pending.code} applied!`);
      } else {
        clearPendingOffer();
        toast.error(result.error ?? `Could not apply offer ${pending.code}`);
      }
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
        toast.error(result.error ?? "Invalid coupon code");
        return;
      }
      toast.success("Coupon applied!");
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
        toast.error(result.error ?? "This offer does not apply to your cart");
        return;
      }
      toast.success(`Offer ${code} applied!`);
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
      const hasOptions = menuItem.variants.length > 0 || menuItem.addon_groups.length > 0;
      if (!hasOptions) {
        toast.message("This item has no customization options");
        return;
      }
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
              {availableOffers.length > 0 ? (
                <div className="bg-card rounded-xl border p-4">
                  <h3 className="font-heading font-semibold text-sm mb-1 flex items-center gap-2">
                    <Tag className="h-4 w-4 text-primary" />
                    Offers for {offerServiceTypeLabel(cart?.service_type ?? mode)}
                  </h3>
                  <p className="mb-3 text-xs text-muted-foreground">
                    These codes work on your current {offerServiceTypeLabel(cart?.service_type ?? mode).toLowerCase()} order.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {availableOffers.map((offer) => (
                      <CustomerOfferCard
                        key={offer.id}
                        offer={offer}
                        selected={appliedOffer?.code === offer.code}
                        showApply
                        onApply={(o) => void handleUseOfferCode(o.code)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="bg-card rounded-xl border divide-y">
                {items.map((cartItem) => (
                  <div key={cartItem.id} className="flex items-center gap-3 p-4">
                    {cartItem.menu_item_image?.trim() ? (
                      <img
                        src={resolveMediaUrl(cartItem.menu_item_image)}
                        alt=""
                        className="h-12 w-12 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className={cn(
                          "h-4 w-4 rounded-sm border-2 flex items-center justify-center text-[8px] shrink-0",
                          "border-green-600 text-green-600"
                        )}
                      >
                        ●
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{cartItem.menu_item_name}</p>
                      {cartItem.variant_name && (
                        <p className="text-xs text-muted-foreground">{cartItem.variant_name}</p>
                      )}
                      {cartItem.addon_labels?.length > 0 && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {cartItem.addon_labels.join(", ")}
                        </p>
                      )}
                      <button
                        type="button"
                        className="mt-1 flex items-center gap-1 text-xs font-medium text-[#f05a28]"
                        disabled={menuLoading}
                        onClick={() => void openCustomize(cartItem)}
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        Customise
                      </button>
                      <p className="text-sm font-semibold">₹{cartItem.unit_price}</p>
                    </div>
                    <div className="flex items-center gap-2 bg-muted rounded-lg px-2 py-1">
                      <button type="button" onClick={() => void updateQuantity(cartItem.id, cartItem.quantity - 1)}>
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-sm font-bold w-5 text-center">{cartItem.quantity}</span>
                      <button type="button" onClick={() => void updateQuantity(cartItem.id, cartItem.quantity + 1)}>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeItem(cartItem.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="bg-card rounded-xl border p-4 space-y-4 sticky top-20">
                <div>
                  <h3 className="font-heading font-semibold text-sm mb-2 flex items-center gap-2">
                    <Tag className="h-4 w-4 text-primary" /> Coupon
                  </h3>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Enter code"
                      value={coupon}
                      onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                      className="text-sm"
                      disabled={Boolean(appliedOffer)}
                    />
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
                  {appliedOffer ? (
                    <p className="mt-2 text-xs text-green-600">
                      {appliedOffer.offer.title} applied — saved ₹{discount.toFixed(0)}
                      {freeDelivery ? " + free delivery" : ""}
                      {appliedOffer.offer.serviceTypes?.length ? (
                        <span className="block text-muted-foreground">
                          Valid for {offerServiceTypeLabel(cart?.service_type ?? mode)}
                        </span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Use a restaurant offer code from above or enter manually
                    </p>
                  )}
                </div>

                <Separator />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>₹{subtotal.toFixed(0)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Discount</span>
                      <span>-₹{discount.toFixed(0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Delivery</span>
                    <span>
                      {deliveryFee === 0 ? <span className="text-green-600">FREE</span> : `₹${deliveryFee.toFixed(0)}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Taxes</span>
                    <span>₹{taxAmount.toFixed(0)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-heading font-bold text-base">
                    <span>Total</span>
                    <span>₹{total.toFixed(0)}</span>
                  </div>
                </div>

                <Button
                  className="w-full h-12 gradient-primary text-primary-foreground font-bold text-base"
                  onClick={handlePlaceOrder}
                  disabled={loading}
                >
                  Checkout · ₹{total.toFixed(0)}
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
