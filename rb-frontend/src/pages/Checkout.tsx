import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  Loader2,
  MapPin,
  PackageCheck,
  Plus,
  Smartphone,
  Tag,
} from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import AddressPickerModal from "@/components/checkout/AddressPickerModal";
import { useCartContext } from "@/components/cart/CartContext";
import { randomUUID } from "@/lib/uuid";
import { useActiveOrder } from "@/context/ActiveOrderContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { addressService } from "@/services/addressService";
import { checkoutPaymentApi, type CheckoutPaymentVerifyPayload } from "@/services/checkoutPaymentApi";
import { confirmCheckoutPaymentWithRecovery } from "@/lib/checkoutPaymentRecovery";
import { setPendingCheckoutSession } from "@/lib/pendingCheckoutSession";
import { orderApi } from "@/services/customerApi";
import { ordersApi, TakeawayOrderError } from "@/services/ordersApi";
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";
import type { PlaceOrderPayload } from "@/types/customer";
import type { UnavailableItemError } from "@/types/order";
import type { CustomerAddress } from "@/types/profile";
import { cn } from "@/lib/utils";
import { getTableSession } from "@/context/TableContext";
import { resolveCartCheckoutPath, shouldRedirectCheckoutAway } from "@/lib/cartCheckoutRouting";
import { addressInDeliveryZone, preferInZoneAddressId, type DeliveryZoneContext } from "@/lib/deliveryZone";
import { getLastUsedAddressId, setLastUsedAddressId } from "@/lib/lastUsedAddress";
import { loyaltyApi } from "@/services/loyaltyApi";
import {
  defaultRedemptionRules,
  maxRedeemablePoints,
  normalizeRedeemPoints,
  parseRedemptionRules,
} from "@/lib/loyaltyCheckout";
import { Switch } from "@/components/ui/switch";

const paymentModes = [
  { id: "cod", label: "Cash on Delivery", icon: PackageCheck },
  { id: "upi", label: "Pay online (UPI / Card)", icon: Smartphone },
] as const;

const Checkout = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { openLogin } = useAuthModal();
  const {
    cart,
    items,
    mode,
    clearCart,
    restaurantName,
    appliedOffer,
    getOrderTotals,
  } = useCartContext();
  const { refreshActiveOrder } = useActiveOrder();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [paymentMode, setPaymentMode] = useState<string>("cod");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [addressPickerOpen, setAddressPickerOpen] = useState(false);
  const [unavailableItems, setUnavailableItems] = useState<UnavailableItemError[]>([]);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [redeemLoyalty, setRedeemLoyalty] = useState(false);
  const [loyaltyPointsToRedeem, setLoyaltyPointsToRedeem] = useState(0);
  const idempotencyKeyRef = useRef<string | null>(null);

  const { data: loyaltySummary } = useQuery({
    queryKey: ["loyalty-summary"],
    queryFn: async () => (await loyaltyApi.summary()).data,
    enabled: isAuthenticated,
  });

  const { data: loyaltyRules = defaultRedemptionRules } = useQuery({
    queryKey: ["loyalty-config"],
    queryFn: async () => (await loyaltyApi.customerConfig()).data,
    enabled: isAuthenticated,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const redemptionRules = parseRedemptionRules(loyaltyRules);

  useEffect(() => {
    if (!redemptionRules.isEnabled) {
      setRedeemLoyalty(false);
      setLoyaltyPointsToRedeem(0);
    }
  }, [redemptionRules.isEnabled]);

  const { subtotal, deliveryFee, taxAmount, discount, total, freeDelivery } = getOrderTotals();
  const payableBeforeLoyalty = Math.max(0, subtotal + deliveryFee + taxAmount - discount);
  const loyaltyDiscount = redeemLoyalty ? loyaltyPointsToRedeem * redemptionRules.pointValue : 0;
  const checkoutTotal = Math.max(0, payableBeforeLoyalty - loyaltyDiscount);
  const loyaltyEligible =
    redemptionRules.isEnabled && (mode === "delivery" || mode === "dine_in");
  const availableLoyalty = loyaltySummary?.points_balance ?? 0;
  const maxLoyaltyPoints = maxRedeemablePoints(payableBeforeLoyalty, availableLoyalty, loyaltyRules);
  useEffect(() => {
    if (!redeemLoyalty) {
      setLoyaltyPointsToRedeem(0);
      return;
    }
    const defaultPoints =
      maxLoyaltyPoints >= redemptionRules.minPoints ? maxLoyaltyPoints : 0;
    setLoyaltyPointsToRedeem(defaultPoints);
  }, [redeemLoyalty, maxLoyaltyPoints, payableBeforeLoyalty, availableLoyalty, redemptionRules.minPoints]);

  const needsAddress = mode !== "dine_in" && mode !== "takeaway" && mode !== "drive_through";

  useEffect(() => {
    if (!shouldRedirectCheckoutAway(mode) || items.length === 0) return;
    navigate(resolveCartCheckoutPath(mode, cart?.restaurant?.slug), { replace: true });
  }, [cart?.restaurant?.slug, items.length, mode, navigate]);

  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = randomUUID();
    }
    return idempotencyKeyRef.current;
  };

  const confirmPaidCheckout = useCallback(
    (sessionId: string, verifyPayload: CheckoutPaymentVerifyPayload) =>
      confirmCheckoutPaymentWithRecovery({
        sessionId,
        verify: async () => (await checkoutPaymentApi.verify(verifyPayload)).data,
      }),
    [],
  );

  const branchCity = cart?.restaurant?.branch_city ?? null;
  const restaurantCity = cart?.restaurant?.city ?? null;
  const deliveryZone: DeliveryZoneContext = {
    branchCity,
    restaurantCity,
    branchLatitude: cart?.restaurant?.branch_latitude ?? null,
    branchLongitude: cart?.restaurant?.branch_longitude ?? null,
    branchDeliveryRadiusKm: cart?.restaurant?.branch_delivery_radius_km ?? null,
    restaurantDeliveryRadiusKm: cart?.restaurant?.delivery_radius_km ?? null,
  };

  const loadAddresses = useCallback(async () => {
    if (!isAuthenticated) return;
    setAddressesLoading(true);
    try {
      const data = await addressService.getAll();
      setAddresses(data);
      const lastUsed = getLastUsedAddressId();
      const preferredId = preferInZoneAddressId(data, lastUsed, {
        branchCity,
        restaurantCity,
        branchLatitude: cart?.restaurant?.branch_latitude ?? null,
        branchLongitude: cart?.restaurant?.branch_longitude ?? null,
        branchDeliveryRadiusKm: cart?.restaurant?.branch_delivery_radius_km ?? null,
        restaurantDeliveryRadiusKm: cart?.restaurant?.delivery_radius_km ?? null,
      });
      setSelectedAddressId(preferredId);
    } catch {
      toast.error("Failed to load addresses");
    } finally {
      setAddressesLoading(false);
    }
  }, [
    isAuthenticated,
    branchCity,
    restaurantCity,
    cart?.restaurant?.branch_latitude,
    cart?.restaurant?.branch_longitude,
    cart?.restaurant?.branch_delivery_radius_km,
    cart?.restaurant?.delivery_radius_km,
  ]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (!isAuthenticated) {
      setRazorpayEnabled(false);
      return;
    }
    checkoutPaymentApi
      .config()
      .then((res) => setRazorpayEnabled(Boolean(res.data.razorpay_enabled)))
      .catch(() => setRazorpayEnabled(false));
  }, [isAuthenticated]);

  useEffect(() => {
    const onFocus = () => {
      if (isAuthenticated) void loadAddresses();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isAuthenticated, loadAddresses]);

  const handlePlaceOrder = async (addressOverride?: number) => {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!user) {
      openLogin(() => void handlePlaceOrder(addressOverride));
      return;
    }

    const addressId = addressOverride ?? selectedAddressId;

    if (needsAddress && !addressId) {
      if (addresses.length === 0) {
        navigate("/profile#saved-addresses");
        return;
      }
      setAddressPickerOpen(true);
      return;
    }

    if (needsAddress && addresses.length > 1 && !addressOverride) {
      setAddressPickerOpen(true);
      return;
    }

    if (needsAddress && addressId) {
      const address = addresses.find((a) => a.id === addressId);
      if (address && !addressInDeliveryZone(address, deliveryZone)) {
        toast.error("This address is outside the delivery area for this restaurant.");
        setAddressPickerOpen(true);
        return;
      }
    }

    let openedRazorpay = false;

    try {
      setPlacingOrder(true);
      setUnavailableItems([]);

      if (mode === "takeaway") {
        if (!cart?.branch) {
          toast.error("No branch selected for takeaway");
          return;
        }
        const takeawayPayload = {
          branch_id: cart.branch,
          items: items.map((cartItem) => ({
            menu_item_id: cartItem.menu_item,
            variant_id: cartItem.variant,
            addon_ids: cartItem.selected_addons ?? [],
            quantity: cartItem.quantity,
          })),
          idempotency_key: getIdempotencyKey(),
          offer_code: appliedOffer?.code,
        };

        if (paymentMode === "upi") {
          if (!razorpayEnabled) {
            toast.error("Online payments are not available right now. Please pay at pickup.");
            return;
          }

          const initRes = await checkoutPaymentApi.initiate({
            ...takeawayPayload,
            order_type: "takeaway",
            payment_method: "upi",
          });
          setPendingCheckoutSession(initRes.data.session_id);

          await openRazorpayCheckout({
            key: initRes.data.razorpay_key_id,
            amount: initRes.data.amount_paise,
            currency: initRes.data.currency,
            name: "ReserveBites",
            description: restaurantName ? `Takeaway from ${restaurantName}` : "Takeaway payment",
            order_id: initRes.data.razorpay_order_id,
            prefill: {
              name: user.full_name,
              email: user.email,
            },
            theme: { color: "#ea580c" },
            handler: async (response) => {
              try {
                const verifyRes = await confirmPaidCheckout(initRes.data.session_id, {
                  session_id: initRes.data.session_id,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                });
                idempotencyKeyRef.current = null;
                await clearCart();
                refreshActiveOrder();
                toast.success("Payment successful! Takeaway order placed.");
                navigate(`/pickup-tracking/${(verifyRes as { order_number: string }).order_number}`);
              } catch (verifyErr) {
                toast.error(
                  verifyErr instanceof Error ? verifyErr.message : "Payment verification failed",
                );
              } finally {
                setPlacingOrder(false);
              }
            },
            modal: {
              ondismiss: () => {
                setPlacingOrder(false);
                toast.message("Payment cancelled. Your cart is unchanged.");
              },
            },
          });

          openedRazorpay = true;
          return;
        }

        const order = await ordersApi.createTakeawayOrder({
          ...takeawayPayload,
          payment_method: "cash",
        });
        idempotencyKeyRef.current = null;
        await clearCart();
        refreshActiveOrder();
        toast.success("Takeaway order placed!");
        navigate(`/pickup-tracking/${order.order_number}`);
        return;
      }

      const payload: PlaceOrderPayload = {
        idempotency_key: getIdempotencyKey(),
        service_type: mode === "dine_in" ? "dine_in" : "delivery",
        payment_method: paymentMode,
        delivery_address_id: addressId ?? undefined,
        delivery_instructions: deliveryInstructions,
        offer_code: appliedOffer?.code,
        ...(loyaltyEligible && loyaltyPointsToRedeem > 0
          ? { loyalty_points_to_redeem: loyaltyPointsToRedeem }
          : {}),
      };

      if (mode === "dine_in") {
        const { tableNumber, guestCount } = getTableSession();
        if (tableNumber) {
          payload.table_number = tableNumber;
          payload.number_of_guests = guestCount;
        }
      }

      if (paymentMode === "upi") {
        if (!razorpayEnabled) {
          toast.error("Online payments are not available right now. Please use Cash on Delivery.");
          return;
        }

        const initRes = await checkoutPaymentApi.initiate({
          ...payload,
          payment_method: "upi",
        });
        setPendingCheckoutSession(initRes.data.session_id);

        await openRazorpayCheckout({
          key: initRes.data.razorpay_key_id,
          amount: initRes.data.amount_paise,
          currency: initRes.data.currency,
          name: "ReserveBites",
          description: restaurantName ? `Order from ${restaurantName}` : "Order payment",
          order_id: initRes.data.razorpay_order_id,
          prefill: {
            name: user.full_name,
            email: user.email,
          },
          theme: { color: "#ea580c" },
          handler: async (response) => {
            try {
              const verifyRes = await confirmPaidCheckout(initRes.data.session_id, {
                session_id: initRes.data.session_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              if (addressId) setLastUsedAddressId(addressId);
              idempotencyKeyRef.current = null;
              await clearCart();
              refreshActiveOrder();
              toast.success(
                verifyRes.estimated_loyalty_points
                  ? `Payment successful! Earn up to ${verifyRes.estimated_loyalty_points} points when delivered.`
                  : "Payment successful! Order placed.",
              );
              navigate(`/order-tracking/${verifyRes.order_number}`);
            } catch (verifyErr) {
              toast.error(
                verifyErr instanceof Error ? verifyErr.message : "Payment verification failed",
              );
            } finally {
              setPlacingOrder(false);
            }
          },
          modal: {
            ondismiss: () => {
              setPlacingOrder(false);
              toast.message("Payment cancelled. Your cart is unchanged.");
            },
          },
        });

        openedRazorpay = true;
        return;
      }

      const res = await orderApi.place(payload);
      if (addressId) setLastUsedAddressId(addressId);
      idempotencyKeyRef.current = null;
      await clearCart();
      refreshActiveOrder();
      toast.success(
        res.data.estimated_loyalty_points
          ? `Order placed! Earn up to ${res.data.estimated_loyalty_points} points when delivered.`
          : "Order placed successfully!",
      );
      navigate(`/order-tracking/${res.data.order_number}`);
    } catch (err) {
      if (err instanceof TakeawayOrderError && err.errors?.unavailable_items) {
        setUnavailableItems(err.errors.unavailable_items as UnavailableItemError[]);
        toast.error("Some items are no longer available");
        return;
      }
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      if (!openedRazorpay) {
        setPlacingOrder(false);
      }
    }
  };

  if (items.length === 0) {
    return (
      <AppLayout>
        <PageContainer className="py-20 text-center">
          <p className="text-5xl mb-4">🛒</p>
          <h2 className="font-heading font-semibold text-xl mb-2">Nothing to checkout</h2>
          <p className="text-muted-foreground mb-4">Add items to your cart first</p>
          <ModeNavLink to={ORDER_MODE_HUB_PATHS.delivery}>
            <Button className="gradient-primary text-primary-foreground">Browse Delivery</Button>
          </ModeNavLink>
        </PageContainer>
      </AppLayout>
    );
  }

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId);
  const selectedAddressInZone = selectedAddress
    ? addressInDeliveryZone(selectedAddress, deliveryZone)
    : false;

  return (
    <AppLayout>
      <PageContainer className="pb-8 pt-4 max-w-lg">
        <div className="mb-5 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="font-heading text-xl font-bold">Checkout</h1>
            {restaurantName ? (
              <p className="text-sm text-muted-foreground">from {restaurantName}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          {needsAddress ? (
            <section className="rounded-2xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Deliver to</h2>
                <Link
                  to="/profile#saved-addresses"
                  className="flex items-center gap-0.5 text-xs font-medium text-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add address
                </Link>
              </div>

              {!isAuthenticated ? (
                <p className="text-sm text-muted-foreground">
                  Login to select your saved delivery address.
                </p>
              ) : addressesLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : addresses.length === 0 ? (
                <div className="rounded-xl border border-dashed p-4 text-center">
                  <MapPin className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">No saved address</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add a delivery address in your profile to place the order.
                  </p>
                  <Link to="/profile#saved-addresses">
                    <Button size="sm" className="mt-3">
                      Go to Profile & Add Address
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedAddress ? (
                    <button
                      type="button"
                      onClick={() => setAddressPickerOpen(true)}
                      className="flex w-full items-start gap-3 rounded-xl border border-[#f05a28] bg-orange-50 p-3 text-left ring-1 ring-[#f05a28]/20"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f05a28]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold capitalize">
                          {selectedAddress.label}
                          {selectedAddress.is_default ? (
                            <span className="ml-2 text-[10px] font-normal text-muted-foreground">Default</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground line-clamp-2">{selectedAddress.full_address}</p>
                        {!selectedAddressInZone ? (
                          <p className="mt-1 text-[11px] font-medium text-amber-700">
                            Outside delivery area for this restaurant
                          </p>
                        ) : null}
                        {addresses.length > 1 ? (
                          <p className="mt-1 text-xs font-medium text-[#f05a28]">Change address</p>
                        ) : null}
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  ) : (
                    addresses.map((address) => (
                      <button
                        key={address.id}
                        type="button"
                        onClick={() => setSelectedAddressId(address.id)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                          selectedAddressId === address.id
                            ? "border-[#f05a28] bg-orange-50 ring-1 ring-[#f05a28]/20"
                            : "border-border hover:border-[#f05a28]/40",
                        )}
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f05a28]" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold capitalize">
                            {address.label}
                            {address.is_default ? (
                              <span className="ml-2 text-[10px] font-normal text-muted-foreground">Default</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-muted-foreground line-clamp-2">{address.full_address}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </button>
                    ))
                  )}
                </div>
              )}

              {isAuthenticated && selectedAddress ? (
                <Input
                  className="mt-3 text-sm"
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  placeholder="Delivery instructions (optional)"
                />
              ) : null}
            </section>
          ) : null}

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Order summary</h2>
            {unavailableItems.length > 0 ? (
              <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                Some items are unavailable — update your cart and try again.
              </div>
            ) : null}
            <div className="divide-y">
              {items.map((cartItem) => (
                <div key={cartItem.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {cartItem.menu_item_name}
                      <span className="text-muted-foreground font-normal"> × {cartItem.quantity}</span>
                    </p>
                    {cartItem.variant_name ? (
                      <p className="text-xs text-muted-foreground">{cartItem.variant_name}</p>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold shrink-0">₹{cartItem.item_total}</p>
                </div>
              ))}
            </div>
          </section>

          {appliedOffer ? (
            <section className="rounded-2xl border border-green-200 bg-green-50/50 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-green-700">
                <Tag className="h-4 w-4" />
                {appliedOffer.offer.title} applied
              </div>
              <p className="mt-1 text-xs text-green-600">
                You save ₹{discount.toFixed(0)}
                {freeDelivery ? " + free delivery" : ""}
              </p>
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-gray-200 bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">Have a coupon?</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Apply restaurant offers from your cart before paying.
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/cart">Add offer</Link>
                </Button>
              </div>
            </section>
          )}

          {loyaltyEligible && isAuthenticated && availableLoyalty >= redemptionRules.minPoints ? (
            <section className="rounded-2xl border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <Crown className="h-4 w-4 text-primary" /> Redeem loyalty points
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    {availableLoyalty.toLocaleString()} available · 1 point = ₹{redemptionRules.pointValue} · min{" "}
                    {redemptionRules.minPoints}, steps of {redemptionRules.increment}
                  </p>
                </div>
                <Switch checked={redeemLoyalty} onCheckedChange={setRedeemLoyalty} />
              </div>
              {redeemLoyalty ? (
                <div className="mt-4 space-y-3">
                  <Input
                    type="number"
                    min={redemptionRules.minPoints}
                    step={redemptionRules.increment}
                    max={maxLoyaltyPoints}
                    value={loyaltyPointsToRedeem}
                    onChange={(e) =>
                      setLoyaltyPointsToRedeem(
                        normalizeRedeemPoints(
                          Number(e.target.value) || 0,
                          payableBeforeLoyalty,
                          availableLoyalty,
                          loyaltyRules,
                        ),
                      )
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Max {maxLoyaltyPoints} points ({Math.round(redemptionRules.capRatio * 100)}% cap) · saves ₹
                    {loyaltyDiscount}
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Payment</h2>
            <div className="flex flex-wrap gap-2">
              {paymentModes.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPaymentMode(option.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition",
                    paymentMode === option.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground",
                  )}
                >
                  <option.icon className="h-4 w-4" />
                  {option.label}
                </button>
              ))}
            </div>
            {paymentMode === "upi" && razorpayEnabled ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Secured by Razorpay — UPI, cards, and other methods in the next step.
              </p>
            ) : null}
            {paymentMode === "upi" && !razorpayEnabled && !isAuthenticated ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Log in to pay online with Razorpay.
              </p>
            ) : null}
            {paymentMode === "upi" && !razorpayEnabled && isAuthenticated ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Online payments are unavailable right now. Use Cash on Delivery.
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Bill details</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Item total</span>
                <span>₹{subtotal.toFixed(0)}</span>
              </div>
              {needsAddress ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Delivery fee</span>
                  <span>{deliveryFee === 0 ? "FREE" : `₹${deliveryFee.toFixed(0)}`}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Taxes</span>
                <span>₹{taxAmount.toFixed(0)}</span>
              </div>
              {discount > 0 ? (
                <div className="flex justify-between text-green-600">
                  <span>Discount</span>
                  <span>-₹{discount.toFixed(0)}</span>
                </div>
              ) : null}
              {loyaltyDiscount > 0 ? (
                <div className="flex justify-between text-green-600">
                  <span>Loyalty points</span>
                  <span>-₹{loyaltyDiscount.toFixed(0)}</span>
                </div>
              ) : null}
              <Separator />
              <div className="flex justify-between text-base font-bold">
                <span>TO PAY</span>
                <span>₹{(loyaltyEligible ? checkoutTotal : total).toFixed(0)}</span>
              </div>
            </div>
          </section>

          <Button
            className="h-12 w-full text-base font-bold gradient-primary text-primary-foreground"
            onClick={() => void handlePlaceOrder()}
            disabled={
              placingOrder ||
              (needsAddress &&
                isAuthenticated &&
                addresses.length > 0 &&
                (!selectedAddressId || !selectedAddressInZone))
            }
          >
            {placingOrder ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : !isAuthenticated ? (
              "Login & Place Order"
            ) : needsAddress && addresses.length === 0 ? (
              "Add Address to Continue"
            ) : mode === "takeaway" && paymentMode === "upi" ? (
              `Pay online · ₹${(loyaltyEligible ? checkoutTotal : total).toFixed(0)}`
            ) : paymentMode === "upi" ? (
              `Pay online · ₹${(loyaltyEligible ? checkoutTotal : total).toFixed(0)}`
            ) : (
              `Place Order · ₹${(loyaltyEligible ? checkoutTotal : total).toFixed(0)}`
            )}
          </Button>
        </div>
      </PageContainer>

      {needsAddress && isAuthenticated ? (
        <AddressPickerModal
          open={addressPickerOpen}
          onOpenChange={setAddressPickerOpen}
          addresses={addresses}
          selectedId={selectedAddressId}
          onSelect={setSelectedAddressId}
          onAddressAdded={(address) => {
            setAddresses((prev) => [...prev, address]);
            setSelectedAddressId(address.id);
          }}
          loading={addressesLoading}
          onConfirm={(id) => void handlePlaceOrder(id)}
          deliveryZone={deliveryZone}
        />
      ) : null}
    </AppLayout>
  );
};

export default Checkout;
