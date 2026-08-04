import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, CarFront, Clock3, Loader2, PackageCheck, Smartphone } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { parseCartSubtotal } from "@/lib/takeawayBillSummary";
import { useCartContext } from "@/components/cart/CartContext";
import { useActiveOrder } from "@/context/ActiveOrderContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { profileApi } from "@/lib/profileApi";
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";
import { randomUUID } from "@/lib/uuid";
import { checkoutPaymentApi, type CheckoutPaymentVerifyPayload } from "@/services/checkoutPaymentApi";
import { confirmCheckoutPaymentWithRecovery } from "@/lib/checkoutPaymentRecovery";
import { setPendingCheckoutSession } from "@/lib/pendingCheckoutSession";
import { driveThroughApi } from "@/services/driveThroughApi";
import { taxPreviewApi } from "@/services/taxPreviewApi";
import { TakeawayOrderError } from "@/services/ordersApi";
import type { UnavailableItemError } from "@/types/order";
import {
  buildPickupOptions,
  computeDriveThroughBillSummary,
  parseFee,
  type PickupSlotSelection,
} from "@/types/driveThrough";

const VEHICLE_TYPES = [
  { value: "hatchback", label: "Hatchback", icon: "🚗" },
  { value: "sedan", label: "Sedan", icon: "🚙" },
  { value: "suv", label: "SUV", icon: "🚐" },
  { value: "bike", label: "Bike", icon: "🏍️" },
];

const VEHICLE_COLORS = ["White", "Black", "Silver", "Grey", "Red", "Blue", "Green", "Yellow", "Orange", "Brown", "Other"];

const paymentModes = [
  { id: "cash", label: "Pay at window", icon: PackageCheck },
  { id: "upi", label: "Pay online (UPI / Card)", icon: Smartphone },
] as const;

const typeMeta = (type: string) =>
  VEHICLE_TYPES.find((row) => row.value === type.toLowerCase()) ?? VEHICLE_TYPES[1];

const RestaurantDriveThrough = () => {
  const navigate = useNavigate();
  const { id: restaurantSlug } = useParams<{ id: string }>();
  const { cart, items, restaurantName, loading: cartLoading, clearCart, appliedOffer } = useCartContext();
  const { refreshActiveOrder } = useActiveOrder();
  const { isAuthenticated, user } = useAuth();
  const { openLogin } = useAuthModal();

  const [selectedPickup, setSelectedPickup] = useState<PickupSlotSelection | null>(null);
  const [customPickupMinutes, setCustomPickupMinutes] = useState("");
  const [showCustomPickup, setShowCustomPickup] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | "new" | null>(null);
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehicleType, setNewVehicleType] = useState("sedan");
  const [showCustomVehicleType, setShowCustomVehicleType] = useState(false);
  const [customVehicleType, setCustomVehicleType] = useState("");
  const [newVehicleNumber, setNewVehicleNumber] = useState("");
  const [newVehicleColor, setNewVehicleColor] = useState("White");
  const [newVehicleColorCustom, setNewVehicleColorCustom] = useState("");
  const [newVehicleNickname, setNewVehicleNickname] = useState("");
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"cash" | "upi">("cash");
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const redirectedRef = useRef(false);

  const branchId = cart?.branch ?? null;

  const optionsQuery = useQuery({
    queryKey: ["drive-through-options", branchId],
    queryFn: () => driveThroughApi.getPublicOptions(branchId!),
    enabled: Boolean(branchId),
  });

  const vehiclesQuery = useQuery({
    queryKey: ["profile-vehicles"],
    queryFn: () => profileApi.listVehicles(),
    enabled: isAuthenticated,
  });

  const savedVehicles = vehiclesQuery.data ?? [];

  useEffect(() => {
    if (!isAuthenticated || savedVehicles.length === 0 || selectedVehicleId !== null) return;
    const defaultVehicle = savedVehicles.find((v) => v.is_default) ?? savedVehicles[0];
    setSelectedVehicleId(defaultVehicle.id);
  }, [isAuthenticated, savedVehicles, selectedVehicleId]);

  const pickupOptions = useMemo(() => {
    if (!optionsQuery.data) return [];
    return buildPickupOptions(optionsQuery.data);
  }, [optionsQuery.data]);

  useEffect(() => {
    if (!selectedPickup && !showCustomPickup && pickupOptions.length > 0) {
      setSelectedPickup(pickupOptions[0]);
    }
  }, [pickupOptions, selectedPickup, showCustomPickup]);

  const itemSubtotal = useMemo(() => parseCartSubtotal(cart?.subtotal), [cart?.subtotal]);
  const laneFee = parseFee(optionsQuery.data?.lane_fee);
  const platformFee = parseFee(optionsQuery.data?.platform_fee);

  const [dtTaxAmount, setDtTaxAmount] = useState(0);
  const [dtEngineTotal, setDtEngineTotal] = useState<number | null>(null);
  const [dtTaxPending, setDtTaxPending] = useState(false);
  const [dtTaxUnavailable, setDtTaxUnavailable] = useState(false);
  const [dtTaxError, setDtTaxError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId || items.length === 0) {
      setDtTaxAmount(0);
      setDtEngineTotal(null);
      setDtTaxPending(false);
      setDtTaxUnavailable(false);
      setDtTaxError(null);
      return;
    }
    let cancelled = false;
    setDtTaxPending(true);
    void taxPreviewApi
      .preview({
        branch_id: branchId,
        items: items.map((item) => ({
          menu_item_id: item.menu_item,
          variant_id: item.variant,
          quantity: item.quantity,
          addon_ids: item.selected_addons ?? [],
        })),
        delivery_fee: laneFee,
        platform_fee: platformFee,
        discount_amount: appliedOffer?.discountAmount ?? 0,
      })
      .then((data) => {
        if (cancelled) return;
        setDtTaxAmount(parseFloat(data.tax_amount || '0') || 0);
        setDtEngineTotal(parseFloat(data.total_amount || '0') || 0);
        setDtTaxUnavailable(Boolean(data.tax_unavailable));
        setDtTaxError(data.tax_error);
        setDtTaxPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDtTaxAmount(0);
        setDtEngineTotal(null);
        setDtTaxUnavailable(true);
        setDtTaxError('Tax preview unavailable');
        setDtTaxPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    branchId,
    items,
    laneFee,
    platformFee,
    appliedOffer?.discountAmount,
    cart?.subtotal,
  ]);

  const bill = useMemo(
    () =>
      computeDriveThroughBillSummary(itemSubtotal, laneFee, platformFee, dtTaxAmount, {
        taxUnavailable: dtTaxUnavailable,
        taxPending: dtTaxPending,
        taxError: dtTaxError,
        engineTotal: dtEngineTotal,
      }),
    [
      itemSubtotal,
      laneFee,
      platformFee,
      dtTaxAmount,
      dtTaxUnavailable,
      dtTaxPending,
      dtTaxError,
      dtEngineTotal,
    ],
  );

  const displayRestaurantName = restaurantName ?? cart?.restaurant?.name ?? "";
  const isAvailable = Boolean(optionsQuery.data?.is_enabled && pickupOptions.length > 0);
  const preparationNote = optionsQuery.data?.preparation_note?.trim() ?? "";

  const estimatedReadyLabel = useMemo(() => {
    if (!selectedPickup) return null;
    const readyAt = new Date(Date.now() + selectedPickup.minutes * 60_000);
    return format(readyAt, "h:mm a");
  }, [selectedPickup]);

  useEffect(() => {
    if (cartLoading || redirectedRef.current) return;
    if (items.length === 0 || itemSubtotal <= 0) {
      redirectedRef.current = true;
      toast.error("Your cart is empty. Add items from the menu first.");
      navigate(restaurantSlug ? `/restaurant/${restaurantSlug}?mode=drive-through` : "/drive-through", {
        replace: true,
      });
    }
  }, [cartLoading, items.length, itemSubtotal, navigate, restaurantSlug]);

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

  const selectedVehicleSummary = useMemo(() => {
    if (selectedVehicleId === "new" || showAddVehicle) {
      const meta = typeMeta(newVehicleType);
      return `${meta.icon} ${newVehicleColor} ${meta.label}`;
    }
    if (typeof selectedVehicleId === "number") {
      const vehicle = savedVehicles.find((v) => v.id === selectedVehicleId);
      if (vehicle) {
        const meta = typeMeta(vehicle.vehicle_type);
        return `${meta.icon} ${vehicle.color || ""} ${meta.label}`.trim();
      }
    }
    return "Select vehicle";
  }, [selectedVehicleId, showAddVehicle, newVehicleType, newVehicleColor, savedVehicles]);

  const resolveVehiclePayload = () => {
    if (typeof selectedVehicleId === "number" && !showAddVehicle) {
      const vehicle = savedVehicles.find((v) => v.id === selectedVehicleId);
      if (!vehicle) {
        throw new Error("Select a vehicle");
      }
      return {
        customer_vehicle_id: vehicle.id,
        vehicle_type: vehicle.vehicle_type,
        vehicle_number: vehicle.vehicle_number,
        vehicle_color: vehicle.color,
        vehicle_nickname: vehicle.nickname,
      };
    }
    if (!newVehicleNumber.trim()) {
      throw new Error("Vehicle number is required");
    }
    return {
      vehicle_type: showCustomVehicleType
        ? customVehicleType.trim() || "other"
        : newVehicleType,
      vehicle_number: newVehicleNumber.trim().toUpperCase(),
      vehicle_color: newVehicleColor === "Other" ? newVehicleColorCustom.trim() || "Other" : newVehicleColor,
      vehicle_nickname: newVehicleNickname.trim(),
      save_to_profile: saveToProfile,
    };
  };

  const finalizePayment = async () => {
    if (!cart?.branch) {
      toast.error("No branch selected for this order");
      return;
    }
    if (!selectedPickup) {
      toast.error("Select a pickup time");
      return;
    }
    if (items.length === 0 || itemSubtotal <= 0) {
      toast.error("Your cart is empty");
      return;
    }

    let openedRazorpay = false;

    try {
      setPlacingOrder(true);
      const vehiclePayload = resolveVehiclePayload();
      const orderPayload = {
        branch_id: cart.branch,
        items: items.map((cartItem) => ({
          menu_item_id: cartItem.menu_item,
          variant_id: cartItem.variant,
          addon_ids: cartItem.selected_addons ?? [],
          quantity: cartItem.quantity,
        })),
        pickup_slot: selectedPickup.slot,
        pickup_minutes: selectedPickup.minutes,
        ...vehiclePayload,
        idempotency_key: getIdempotencyKey(),
        offer_code: appliedOffer?.code,
      };

      if (paymentMode === "upi") {
        if (!razorpayEnabled) {
          toast.error("Online payments are not available. Please pay at the window.");
          return;
        }

        const initRes = await checkoutPaymentApi.initiate({
          ...orderPayload,
          order_type: "drive_through",
          payment_method: "upi",
        });
        setPendingCheckoutSession(initRes.data.session_id);

        await openRazorpayCheckout({
          key: initRes.data.razorpay_key_id,
          amount: initRes.data.amount_paise,
          currency: initRes.data.currency,
          name: "ReserveBites",
          description: displayRestaurantName
            ? `Drive-through at ${displayRestaurantName}`
            : "Drive-through payment",
          order_id: initRes.data.razorpay_order_id,
          prefill: {
            name: user?.full_name,
            email: user?.email,
          },
          theme: { color: "#f05a28" },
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
              const order = verifyRes as { order_number: string; estimated_ready_at?: string | null };
              const readyAt = order.estimated_ready_at
                ? format(new Date(order.estimated_ready_at), "h:mm a")
                : estimatedReadyLabel;
              toast.success(
                readyAt
                  ? `Payment successful! Pickup by ${readyAt}`
                  : "Drive-through order placed!",
              );
              navigate(`/pickup-tracking/${order.order_number}`);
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

      const order = await driveThroughApi.createOrder({
        ...orderPayload,
        payment_method: "cash",
      });
      idempotencyKeyRef.current = null;
      await clearCart();
      refreshActiveOrder();
      const readyAt = order.estimated_ready_at
        ? format(new Date(order.estimated_ready_at), "h:mm a")
        : estimatedReadyLabel;
      toast.success(
        readyAt
          ? `Order placed! Restaurant will confirm your pickup by ${readyAt}`
          : "Drive-through order placed! Restaurant will confirm your pickup time.",
      );
      navigate(`/pickup-tracking/${order.order_number}`);
    } catch (err) {
      if (err instanceof TakeawayOrderError && err.errors?.unavailable_items) {
        const unavailable = err.errors.unavailable_items as UnavailableItemError[];
        toast.error(
          unavailable.map((row) => row.message).join(" ") ||
            "Some items are no longer available. Update your cart and try again.",
        );
        return;
      }
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      if (!openedRazorpay) {
        setPlacingOrder(false);
      }
    }
  };

  const handleProceedToPay = () => {
    if (!isAvailable) {
      toast.error("Drive-through is not available at this branch");
      return;
    }
    if (items.length === 0 || itemSubtotal <= 0) {
      toast.error("Add items before proceeding");
      return;
    }
    if (showCustomPickup && (!customPickupMinutes || parseInt(customPickupMinutes, 10) < 5)) {
      toast.error("Enter a valid pickup time (minimum 5 minutes)");
      return;
    }
    if (!isAuthenticated) {
      openLogin(() => void handleProceedToPay());
      return;
    }
    if (savedVehicles.length > 0 && selectedVehicleId === null && !showAddVehicle) {
      toast.error("Select a vehicle");
      return;
    }
    if ((showAddVehicle || selectedVehicleId === "new" || savedVehicles.length === 0) && !newVehicleNumber.trim()) {
      toast.error("Vehicle number is required");
      return;
    }
    if (showCustomVehicleType && !customVehicleType.trim()) {
      toast.error("Please enter your vehicle type");
      return;
    }
    void finalizePayment();
  };

  const selectSavedVehicle = (vehicleId: number) => {
    setSelectedVehicleId(vehicleId);
    setShowAddVehicle(false);
  };

  const openAddVehicle = () => {
    setSelectedVehicleId("new");
    setShowAddVehicle(true);
  };

  const renderVehicleCard = (vehicle: (typeof savedVehicles)[number]) => {
    const meta = typeMeta(vehicle.vehicle_type);
    const selected = selectedVehicleId === vehicle.id && !showAddVehicle;
    return (
      <div
        key={vehicle.id}
        className={cn(
          "rounded-xl border p-3",
          selected ? "border-[#f05a28] bg-[#fff2ec] ring-1 ring-[#f05a28]" : "border-gray-200 bg-white",
        )}
      >
        <p className="font-semibold text-gray-900">
          {meta.icon} {vehicle.color || "—"} {meta.label}
          {vehicle.nickname ? ` · ${vehicle.nickname}` : ""}
        </p>
        <p className="text-sm text-gray-600">{vehicle.vehicle_number}</p>
        {vehicle.is_default ? (
          <span className="mt-1 inline-block text-xs font-semibold text-[#f05a28]">Default</span>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant={selected ? "default" : "outline"}
          className={cn("mt-2", selected && "bg-[#f05a28] hover:bg-[#d94f21]")}
          onClick={() => selectSavedVehicle(vehicle.id)}
        >
          {selected ? "Selected" : "Use this vehicle"}
        </Button>
      </div>
    );
  };

  if (cartLoading || optionsQuery.isLoading) {
    return (
      <AppLayout>
        <div className="container mt-5 max-w-4xl space-y-5">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      </AppLayout>
    );
  }

  if (items.length === 0 || itemSubtotal <= 0) {
    return null;
  }

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f7f7f6] pb-36">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="container max-w-4xl py-3">
            <div className="flex items-center gap-3">
              <Link to={`/restaurant/${restaurantSlug}?mode=drive-through`}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-lg font-bold text-gray-900">
                  Drive-through details - {displayRestaurantName}
                </h1>
                <p className="text-xs text-gray-500">Select pickup timing and your vehicle type</p>
              </div>
            </div>
          </div>
        </div>

        <div className="container mt-5 max-w-4xl space-y-5">
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <Clock3 className="h-4 w-4 text-[#f05a28]" /> Pickup time
            </p>
            {!isAvailable ? (
              <p className="text-sm text-muted-foreground">
                Drive-through not available at this branch.
              </p>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                  {pickupOptions.map((option) => (
                    <button
                      key={`${option.slot}-${option.label}`}
                      type="button"
                      onClick={() => {
                        setShowCustomPickup(false);
                        setCustomPickupMinutes("");
                        setSelectedPickup(option);
                      }}
                      className={cn(
                        "rounded-xl border px-4 py-2 text-sm font-semibold whitespace-nowrap",
                        !showCustomPickup && selectedPickup?.slot === option.slot
                          ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                          : "border-gray-200 bg-white text-gray-700",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomPickup(true);
                      setSelectedPickup(null);
                    }}
                    className={cn(
                      "rounded-xl border px-4 py-2 text-sm font-semibold whitespace-nowrap",
                      showCustomPickup
                        ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                        : "border-gray-200 bg-white text-gray-700",
                    )}
                  >
                    Custom
                  </button>
                </div>
                {showCustomPickup ? (
                  <div className="mt-3 flex items-center gap-2">
                    <Input
                      type="number"
                      min={5}
                      max={120}
                      className="w-32"
                      placeholder="e.g. 45"
                      value={customPickupMinutes}
                      onChange={(e) => {
                        setCustomPickupMinutes(e.target.value);
                        const mins = parseInt(e.target.value, 10);
                        if (!isNaN(mins) && mins >= 5) {
                          setSelectedPickup({
                            slot: "custom",
                            label: `${mins} min`,
                            minutes: mins,
                          });
                        } else {
                          setSelectedPickup(null);
                        }
                      }}
                    />
                    <span className="text-sm text-gray-500">minutes</span>
                  </div>
                ) : null}
                <p className="mt-2 text-xs italic text-muted-foreground">
                  ⏱ This is your requested pickup window. The restaurant will confirm the exact time after your order is placed.
                </p>
                {preparationNote ? (
                  <p className="mt-2 text-xs text-muted-foreground">{preparationNote}</p>
                ) : null}
              </>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <CarFront className="h-4 w-4 text-[#f05a28]" /> Your vehicle
            </p>

            {isAuthenticated && vehiclesQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading saved vehicles…</p>
            ) : null}

            {isAuthenticated && savedVehicles.length > 0 ? (
              <div className="space-y-3">
                {savedVehicles.map(renderVehicleCard)}
                <Button type="button" variant="outline" className="w-full" onClick={openAddVehicle}>
                  + Add new vehicle
                </Button>
              </div>
            ) : null}

            {(!isAuthenticated || showAddVehicle || savedVehicles.length === 0) ? (
              <div className={cn("space-y-3", isAuthenticated && savedVehicles.length > 0 && "mt-4 border-t pt-4")}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {VEHICLE_TYPES.map((type) => (
                    <button
                      key={type.value}
                      type="button"
                      onClick={() => {
                        setShowCustomVehicleType(false);
                        setCustomVehicleType("");
                        setNewVehicleType(type.value);
                      }}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-sm font-semibold",
                        !showCustomVehicleType && newVehicleType === type.value
                          ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                          : "border-gray-200 bg-white text-gray-700",
                      )}
                    >
                      {type.icon} {type.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomVehicleType(true);
                    setNewVehicleType("other");
                  }}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-sm font-semibold",
                    showCustomVehicleType
                      ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                      : "border-gray-200 bg-white text-gray-700",
                  )}
                >
                  🚛 Other
                </button>
                {showCustomVehicleType ? (
                  <div className="mt-2">
                    <Input
                      className="mt-1"
                      value={customVehicleType}
                      onChange={(e) => setCustomVehicleType(e.target.value)}
                      placeholder="e.g. Tempo, Tractor, Auto Rickshaw..."
                    />
                  </div>
                ) : null}
                <div>
                  <Label>Vehicle number</Label>
                  <Input
                    className="mt-1"
                    value={newVehicleNumber}
                    onChange={(event) => setNewVehicleNumber(event.target.value.toUpperCase())}
                    placeholder="e.g. GJ01AB1234"
                  />
                </div>
                <div>
                  <Label>Color</Label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {VEHICLE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          setNewVehicleColor(color);
                          if (color !== "Other") setNewVehicleColorCustom("");
                        }}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium",
                          newVehicleColor === color
                            ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                            : "border-gray-200 text-gray-700",
                        )}
                      >
                        {color}
                      </button>
                    ))}
                  </div>
                  {newVehicleColor === "Other" ? (
                    <Input
                      className="mt-2"
                      value={newVehicleColorCustom}
                      onChange={(e) => setNewVehicleColorCustom(e.target.value)}
                      placeholder="Enter your vehicle color (e.g. Maroon, Beige...)"
                    />
                  ) : null}
                </div>
                <div>
                  <Label>Nickname (optional)</Label>
                  <Input
                    className="mt-1"
                    value={newVehicleNickname}
                    onChange={(event) => setNewVehicleNickname(event.target.value)}
                    placeholder="e.g. My Car"
                  />
                </div>
                {isAuthenticated ? (
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <Checkbox
                      checked={saveToProfile}
                      onCheckedChange={(checked) => setSaveToProfile(Boolean(checked))}
                    />
                    Save this vehicle to my profile
                  </label>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-bold text-gray-900">Payment</p>
            <div className="flex flex-wrap gap-2">
              {paymentModes.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPaymentMode(option.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition",
                    paymentMode === option.id
                      ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                      : "border-gray-200 text-gray-600",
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
                Online payments are unavailable. Pay at the drive-through window.
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-bold text-gray-900">Bill summary</p>
            <div className="space-y-2 text-sm">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-gray-600">
                  <span>
                    {item.quantity}× {item.menu_item_name}
                    {item.variant_name ? ` (${item.variant_name})` : ""}
                  </span>
                  <span>INR {formatMoneyAmount(item.item_total)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t pt-2 text-gray-600">
                <span>Item total</span>
                <span>INR {bill.itemSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>{bill.taxPending || bill.taxUnavailable ? 'Estimated GST' : 'GST'}</span>
                <span>
                  {bill.taxPending
                    ? '…'
                    : bill.taxUnavailable
                      ? '—'
                      : `INR ${bill.taxAmount.toFixed(2)}`}
                </span>
              </div>
              {bill.taxUnavailable && bill.taxError ? (
                <p className="text-xs text-amber-700">{bill.taxError}</p>
              ) : null}
              <div className="flex items-center justify-between text-gray-600">
                <span>Drive-through lane fee</span>
                <span>INR {bill.laneFee.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Platform fee</span>
                <span>INR {bill.platformFee.toFixed(2)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t pt-2 text-base font-bold text-gray-900">
                <span>Total</span>
                <span>{bill.taxUnavailable ? '—' : `INR ${bill.total.toFixed(2)}`}</span>
              </div>
            </div>
          </section>
        </div>

        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-[70] border-t bg-white/95 px-4 py-3 backdrop-blur md:bottom-0">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-gray-500">
                Requested pickup: {selectedPickup?.label ?? "—"} · {selectedVehicleSummary}
              </p>
              <p className="text-lg font-bold text-gray-900">
                {bill.taxUnavailable || bill.taxPending
                  ? "—"
                  : `INR ${bill.total.toFixed(2)}`}
              </p>
            </div>
            <Button
              className="h-11 min-w-0 flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21] sm:max-w-[220px]"
              onClick={handleProceedToPay}
              disabled={placingOrder || !isAvailable || bill.taxUnavailable || bill.taxPending}
            >
              {placingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : paymentMode === "upi" ? (
                "Pay online"
              ) : (
                "Proceed to Pay"
              )}
            </Button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default RestaurantDriveThrough;
