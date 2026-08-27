import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Circle,
  Crown,
  Loader2,
  MapPin,
  PackageCheck,
  Phone,
  Plus,
  Smartphone,
  Tag,
} from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import AddressPickerModal from "@/components/checkout/AddressPickerModal";
import { useCartContext } from "@/components/cart/CartContext";
import { loadGuestCart } from "@/lib/guestCart";
import { randomUUID } from "@/lib/uuid";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { useActiveOrder } from "@/context/ActiveOrderContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import { addressService } from "@/services/addressService";
import { checkoutPaymentApi, type CheckoutPaymentVerifyPayload } from "@/services/checkoutPaymentApi";
import { confirmCheckoutPaymentWithRecovery } from "@/lib/checkoutPaymentRecovery";
import { setPendingCheckoutSession } from "@/lib/pendingCheckoutSession";
import { orderApi } from "@/services/customerApi";
import { ordersApi, TakeawayOrderError } from "@/services/ordersApi";
import { profileApi } from "@/lib/profileApi";
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";
import {
  formatWalkInPhoneError,
  isValidWalkInIndianMobile,
  normalizeIndianMobileDigits,
} from "@/lib/validatePhone";
import type { PlaceOrderPayload } from "@/types/customer";
import type { UnavailableItemError } from "@/types/order";
import type { CustomerAddress } from "@/types/profile";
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

function hasUsableDeliveryPhone(phone: string | null | undefined): boolean {
  return isValidWalkInIndianMobile(phone || "");
}

const Checkout = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, setUser } = useAuth();
  const { openLogin } = useAuthModal();
  const {
    cart,
    items,
    mode,
    clearCart,
    restaurantName,
    appliedOffer,
    getOrderTotals,
    refreshCart,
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
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [phoneFieldError, setPhoneFieldError] = useState("");
  const [phoneSaveStatus, setPhoneSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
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
  const payableBeforeLoyalty = Math.max(
    0,
    subtotal + deliveryFee + packagingFee + platformFee + taxAmount - discount,
  );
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
  const needsDeliveryPhone =
    mode === "delivery" && isAuthenticated && !hasUsableDeliveryPhone(user?.phone);
  const checkoutPhoneError =
    phoneFieldError ||
    (phoneTouched && checkoutPhone && !isValidWalkInIndianMobile(checkoutPhone)
      ? formatWalkInPhoneError()
      : phoneTouched && !checkoutPhone
        ? "Phone number is required for delivery"
        : "");

  useEffect(() => {
    if (!needsDeliveryPhone) {
      setCheckoutPhone("");
      setPhoneTouched(false);
      setPhoneFieldError("");
      return;
    }
    setPhoneSaveStatus((prev) => (prev === "saved" ? prev : "idle"));
    setCheckoutPhone(normalizeIndianMobileDigits(user?.phone || ""));
  }, [needsDeliveryPhone, user?.phone]);

  useEffect(() => {
    if (!shouldRedirectCheckoutAway(mode) || items.length === 0) return;
    navigate(resolveCartCheckoutPath(mode, cart?.restaurant?.slug), { replace: true });
  }, [cart?.restaurant?.slug, items.length, mode, navigate]);

  useEffect(() => {
    if (!isAuthenticated || items.length === 0) return;
    void refreshCart();
  }, [isAuthenticated, items.length, refreshCart]);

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
  const branchTemporarilyClosed = cart?.restaurant?.is_temporarily_closed === true;
  const branchClosedByHours = cart?.branch_is_open_now === false && !branchTemporarilyClosed;
  const placeOrderBlockedByClosure = branchTemporarilyClosed || branchClosedByHours;
  const closureBlockTitle = branchTemporarilyClosed
    ? "Restaurant temporarily closed"
    : "Restaurant currently closed";
  const closureBlockMessage = branchTemporarilyClosed
    ? "This restaurant is temporarily closed. You can keep items in your cart, but checkout will be available when they reopen."
    : "This restaurant is currently closed (outside operating hours). You can keep items in your cart, but checkout will be available when they reopen.";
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
    const totals = getOrderTotals();
    if (totals.taxUnavailable || totals.taxPending) {
      toast.error(totals.taxError || "Tax is not available for this cart yet");
      return;
    }
    if (!user) {
      openLogin(() => void handlePlaceOrder(addressOverride));
      return;
    }

    // Delivery/dine-in place-order uses the server cart — merge guest localStorage first.
    if (loadGuestCart()?.items.length) {
      await refreshCart();
    }

    if (placeOrderBlockedByClosure) {
      toast.error(`${closureBlockTitle}. ${closureBlockMessage}`);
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

    if (mode === "delivery" && !hasUsableDeliveryPhone(user.phone)) {
      setPhoneTouched(true);
      const digits = normalizeIndianMobileDigits(checkoutPhone);
      if (!isValidWalkInIndianMobile(digits)) {
        setPhoneFieldError(
          digits ? formatWalkInPhoneError() : "Phone number is required for delivery",
        );
        toast.error("Add a valid phone number to place a delivery order");
        return;
      }
    }

    let openedRazorpay = false;

    try {
      setPlacingOrder(true);
      setUnavailableItems([]);

      if (mode === "delivery" && !hasUsableDeliveryPhone(user.phone)) {
        const digits = normalizeIndianMobileDigits(checkoutPhone);
        try {
          setPhoneSaveStatus("saving");
          const data = await profileApi.update({ phone: digits });
          setUser(data.user);
          setPhoneFieldError("");
          setPhoneSaveStatus("saved");
        } catch (err) {
          const message = getApiErrorMessage(err, "Could not save phone number");
          setPhoneSaveStatus("error");
          setPhoneFieldError(message);
          toast.error(message);
          return;
        }
      }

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
      toast.error(getApiErrorMessage(err, "Failed to place order"));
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

  // Same conditions as Place Order `disabled` — used for UX copy + muted button style.
  const placeOrderBlockedByMissingAddress =
    needsAddress && isAuthenticated && addresses.length > 0 && !selectedAddressId;
  const placeOrderBlockedByZone =
    needsAddress &&
    isAuthenticated &&
    addresses.length > 0 &&
    Boolean(selectedAddressId) &&
    !selectedAddressInZone;
  const placeOrderDisabled =
    placingOrder ||
    taxUnavailable ||
    taxPending ||
    placeOrderBlockedByMissingAddress ||
    placeOrderBlockedByZone ||
    placeOrderBlockedByClosure;
  const phoneBlockerActive =
    needsDeliveryPhone && !isValidWalkInIndianMobile(checkoutPhone);

  type CheckoutBlocker = {
    key: string;
    text: string;
    actionLabel?: string;
    onAction?: () => void;
  };
  const checkoutBlockers: CheckoutBlocker[] = [];
  if (phoneBlockerActive) {
    checkoutBlockers.push({
      key: "phone",
      text: "Add a valid phone number",
    });
  }
  if (placeOrderBlockedByMissingAddress) {
    checkoutBlockers.push({
      key: "address",
      text: "Select a delivery address",
      actionLabel: "Choose address",
      onAction: () => setAddressPickerOpen(true),
    });
  }
  if (placeOrderBlockedByZone) {
    checkoutBlockers.push({
      key: "zone",
      text: "Choose a different delivery address (outside delivery area)",
      actionLabel: "Choose another address",
      onAction: () => setAddressPickerOpen(true),
    });
  }
  if (placeOrderBlockedByClosure) {
    checkoutBlockers.push({
      key: "closure",
      text: `${closureBlockTitle}. ${closureBlockMessage}`,
    });
  }
  if (taxPending) {
    checkoutBlockers.push({
      key: "tax_pending",
      text: "Wait for taxes to finish calculating",
    });
  }
  if (taxUnavailable) {
    checkoutBlockers.push({
      key: "tax",
      text: taxError || "Taxes unavailable — try again shortly",
    });
  }
  const multipleCheckoutBlockers = checkoutBlockers.length > 1;
  const singleCheckoutBlocker = checkoutBlockers.length === 1 ? checkoutBlockers[0] : null;

  const placeOrderAmountLabel = `₹${(loyaltyEligible ? checkoutTotal : total).toFixed(0)}`;
  const defaultPlaceOrderLabel =
    (mode === "takeaway" && paymentMode === "upi") || paymentMode === "upi"
      ? `Pay online · ${placeOrderAmountLabel}`
      : `Place Order · ${placeOrderAmountLabel}`;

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
                          {selectedAddress.label === 'other' && selectedAddress.nickname?.trim()
                            ? selectedAddress.nickname.trim()
                            : selectedAddress.label}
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
                    <div className="space-y-2" role="radiogroup" aria-label="Delivery addresses">
                      {addresses.map((address) => {
                        const selected = selectedAddressId === address.id;
                        return (
                          <button
                            key={address.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setSelectedAddressId(address.id)}
                            className={cn(
                              "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                              selected
                                ? "border-[#f05a28] bg-orange-50 ring-1 ring-[#f05a28]/20"
                                : "border-border hover:border-[#f05a28]/40",
                            )}
                          >
                            {selected ? (
                              <CheckCircle2
                                className="mt-0.5 h-5 w-5 shrink-0 text-[#f05a28]"
                                aria-hidden
                              />
                            ) : (
                              <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" aria-hidden />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold capitalize">
                                <span className="inline-flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#f05a28]" />
                                  {address.label === 'other' && address.nickname?.trim()
                                    ? address.nickname.trim()
                                    : address.label}
                                </span>
                                {address.is_default ? (
                                  <span className="text-[10px] font-normal normal-case text-muted-foreground">
                                    Default
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {address.full_address}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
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

          {phoneSaveStatus === "saved" ? (
            <motion.section
              initial={{ opacity: 0, scale: 0.96, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start gap-2.5">
                <motion.span
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.05 }}
                  className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                </motion.span>
                <div>
                  <p className="text-sm font-semibold text-emerald-950">Saved!</p>
                  <p className="mt-0.5 text-xs text-emerald-800/90">
                    Phone number saved to your profile.
                  </p>
                </div>
              </div>
            </motion.section>
          ) : needsDeliveryPhone ? (
            <section
              className={cn(
                "rounded-2xl border p-4",
                phoneSaveStatus === "error"
                  ? "border-red-300 bg-red-50/70"
                  : "border-amber-200 bg-amber-50/60",
              )}
            >
              <div className="mb-2 flex items-start gap-2">
                <Phone
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    phoneSaveStatus === "error" ? "text-red-700" : "text-amber-700",
                  )}
                />
                <div>
                  <h2
                    className={cn(
                      "text-sm font-semibold",
                      phoneSaveStatus === "error" ? "text-red-950" : "text-amber-950",
                    )}
                  >
                    Phone number required
                  </h2>
                  <p
                    className={cn(
                      "mt-0.5 text-xs",
                      phoneSaveStatus === "error" ? "text-red-800/90" : "text-amber-800/90",
                    )}
                  >
                    Delivery partners need your number to contact you about this order.
                  </p>
                </div>
              </div>
              <Label htmlFor="checkout-phone" className="sr-only">
                Phone number
              </Label>
              <div className="mt-3 flex gap-2">
                <span className="inline-flex h-10 items-center rounded-md border bg-background px-3 text-sm text-muted-foreground">
                  +91
                </span>
                <Input
                  id="checkout-phone"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="10-digit mobile"
                  disabled={phoneSaveStatus === "saving"}
                  className={cn(
                    "bg-background",
                    checkoutPhoneError && "border-red-400 focus-visible:ring-red-200",
                  )}
                  value={checkoutPhone}
                  aria-invalid={Boolean(checkoutPhoneError)}
                  onChange={(e) => {
                    setPhoneFieldError("");
                    if (phoneSaveStatus === "error") setPhoneSaveStatus("idle");
                    setCheckoutPhone(normalizeIndianMobileDigits(e.target.value).slice(0, 10));
                  }}
                  onBlur={() => setPhoneTouched(true)}
                />
              </div>
              {checkoutPhoneError || phoneSaveStatus === "error" ? (
                <p className="mt-1.5 text-xs text-red-600" role="alert">
                  {checkoutPhoneError || "Could not save phone number. Please try again."}
                </p>
              ) : phoneSaveStatus === "saving" ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving to your profile…
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  This number will be saved to your profile when you continue.
                </p>
              )}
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
                  <p className="text-sm font-semibold shrink-0">₹{formatMoneyAmount(cartItem.item_total)}</p>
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
                <span>
                  {taxUnavailable
                    ? '—'
                    : `₹${(loyaltyEligible ? checkoutTotal : total).toFixed(0)}`}
                </span>
              </div>
            </div>
          </section>

          <Button
            className={cn(
              "h-12 w-full text-base font-bold",
              placeOrderDisabled
                ? "cursor-not-allowed bg-muted text-muted-foreground hover:bg-muted disabled:pointer-events-auto disabled:opacity-100"
                : "gradient-primary text-primary-foreground",
            )}
            onClick={() => void handlePlaceOrder()}
            disabled={placeOrderDisabled}
          >
            {placingOrder ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : !isAuthenticated ? (
              "Login & Place Order"
            ) : needsAddress && addresses.length === 0 ? (
              "Add Address to Continue"
            ) : multipleCheckoutBlockers ? (
              "Complete checkout details"
            ) : phoneBlockerActive ? (
              "Add Phone to Continue"
            ) : (
              defaultPlaceOrderLabel
            )}
          </Button>

          {multipleCheckoutBlockers ? (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950"
              role="status"
            >
              <p className="font-semibold">To continue, please:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {checkoutBlockers.map((blocker) => (
                  <li key={blocker.key}>
                    <span>{blocker.text}</span>
                    {blocker.onAction && blocker.actionLabel ? (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="font-semibold text-[#f05a28] underline-offset-2 hover:underline"
                          onClick={blocker.onAction}
                        >
                          {blocker.actionLabel}
                        </button>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : singleCheckoutBlocker?.key === "zone" ? (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950"
              role="status"
            >
              <p className="font-medium">
                This address is outside our delivery area — please choose a different address.
              </p>
              <button
                type="button"
                className="mt-1.5 text-sm font-semibold text-[#f05a28] underline-offset-2 hover:underline"
                onClick={() => setAddressPickerOpen(true)}
              >
                Choose another address
              </button>
            </div>
          ) : singleCheckoutBlocker?.key === "address" ? (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950"
              role="status"
            >
              <p className="font-medium">Select a delivery address to place your order.</p>
              <button
                type="button"
                className="mt-1.5 text-sm font-semibold text-[#f05a28] underline-offset-2 hover:underline"
                onClick={() => setAddressPickerOpen(true)}
              >
                Choose address
              </button>
            </div>
          ) : singleCheckoutBlocker?.key === "tax_pending" ? (
            <p className="text-center text-xs text-muted-foreground" role="status">
              Calculating taxes — Place Order unlocks in a moment.
            </p>
          ) : singleCheckoutBlocker?.key === "tax" ? (
            <p className="text-center text-xs text-amber-800" role="status">
              {taxError || "Taxes unavailable right now — please try again shortly."}
            </p>
          ) : null}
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
