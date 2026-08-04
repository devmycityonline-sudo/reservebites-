import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Clock3, Loader2, ShoppingBag } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { computeTakeawayBillSummary, parseCartSubtotal } from "@/lib/takeawayBillSummary";
import { randomUUID } from "@/lib/uuid";
import { useCartContext } from "@/components/cart/CartContext";
import { useActiveOrder } from "@/context/ActiveOrderContext";
import { useAuth } from "@/components/auth/AuthContext";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";
import { ordersApi, TakeawayOrderError } from "@/services/ordersApi";
import { taxPreviewApi, type TaxPreviewResponse } from "@/services/taxPreviewApi";
import type { UnavailableItemError } from "@/types/order";

const pickupOptions = ["ASAP", "15 min", "20 min", "30 min", "40 min"];

const RestaurantTakeaway = () => {
  const navigate = useNavigate();
  const { id: restaurantSlug } = useParams<{ id: string }>();
  const { cart, items, restaurantName, loading, clearCart, appliedOffer } = useCartContext();
  const { refreshActiveOrder } = useActiveOrder();
  const { isAuthenticated } = useAuth();

  const [selectedPickup, setSelectedPickup] = useState("ASAP");
  const [vehicleDetails, setVehicleDetails] = useState("");
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const redirectedRef = useRef(false);

  const [taxPreview, setTaxPreview] = useState<TaxPreviewResponse | null>(null);
  const [taxPending, setTaxPending] = useState(false);
  const [taxUnavailable, setTaxUnavailable] = useState(false);
  const [taxError, setTaxError] = useState<string | null>(null);

  const branchId = cart?.branch ?? null;
  const itemSubtotal = useMemo(() => parseCartSubtotal(cart?.subtotal), [cart?.subtotal]);

  useEffect(() => {
    if (!branchId || items.length === 0) {
      setTaxPreview(null);
      setTaxPending(false);
      setTaxUnavailable(false);
      setTaxError(null);
      return;
    }
    let cancelled = false;
    setTaxPending(true);
    void taxPreviewApi
      .preview({
        branch_id: branchId,
        items: items.map((item) => ({
          menu_item_id: item.menu_item,
          variant_id: item.variant,
          quantity: item.quantity,
          addon_ids: item.selected_addons ?? [],
        })),
        discount_amount: appliedOffer?.discountAmount ?? 0,
      })
      .then((data) => {
        if (cancelled) return;
        setTaxPreview(data);
        setTaxUnavailable(Boolean(data.tax_unavailable));
        setTaxError(data.tax_error);
        setTaxPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setTaxPreview(null);
        setTaxUnavailable(true);
        setTaxError("Tax preview unavailable");
        setTaxPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, items, appliedOffer?.discountAmount, cart?.subtotal]);

  const bill = useMemo(
    () =>
      computeTakeawayBillSummary(itemSubtotal, taxPreview, {
        taxUnavailable,
        taxPending,
        taxError,
      }),
    [itemSubtotal, taxPreview, taxUnavailable, taxPending, taxError],
  );

  const displayRestaurantName = restaurantName ?? cart?.restaurant?.name ?? "";

  useEffect(() => {
    if (loading || redirectedRef.current) return;
    if (items.length === 0 || itemSubtotal <= 0) {
      redirectedRef.current = true;
      toast.error("Your cart is empty. Add items from the menu first.");
      navigate(restaurantSlug ? `/restaurant/${restaurantSlug}?mode=takeaway` : "/takeaway", {
        replace: true,
      });
    }
  }, [loading, items.length, itemSubtotal, navigate, restaurantSlug]);

  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = randomUUID();
    }
    return idempotencyKeyRef.current;
  };

  const buildSpecialInstructions = () => {
    const parts = [`Pickup: ${selectedPickup}`];
    if (vehicleDetails.trim()) {
      parts.push(`Vehicle: ${vehicleDetails.trim()}`);
    }
    return parts.join(" | ");
  };

  const finalizePayment = async () => {
    if (!cart?.branch) {
      toast.error("No branch selected for this order");
      return;
    }
    if (items.length === 0 || itemSubtotal <= 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (taxUnavailable || taxPending) {
      toast.error(taxError || "Tax configuration unavailable. Please try again.");
      return;
    }

    try {
      setPlacingOrder(true);
      const order = await ordersApi.createTakeawayOrder({
        branch_id: cart.branch,
        items: items.map((cartItem) => ({
          menu_item_id: cartItem.menu_item,
          variant_id: cartItem.variant,
          addon_ids: cartItem.selected_addons ?? [],
          quantity: cartItem.quantity,
        })),
        special_instructions: buildSpecialInstructions(),
        idempotency_key: getIdempotencyKey(),
        offer_code: appliedOffer?.code,
      });
      idempotencyKeyRef.current = null;
      await clearCart();
      refreshActiveOrder();
      toast.success("Takeaway order placed successfully!");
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
      setPlacingOrder(false);
    }
  };

  const handleProceedToPay = () => {
    if (items.length === 0 || itemSubtotal <= 0) {
      toast.error("Add items before proceeding");
      return;
    }
    if (taxUnavailable || taxPending) {
      toast.error(taxError || "Tax configuration unavailable — contact restaurant");
      return;
    }
    if (!isAuthenticated) {
      setLoginSheetOpen(true);
      return;
    }
    void finalizePayment();
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (items.length === 0 || itemSubtotal <= 0) {
    return null;
  }

  const gstLabel = bill.isInterState ? "IGST" : "GST (CGST + SGST)";

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f7f7f6] pb-36">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="container max-w-4xl py-3">
            <div className="flex items-center gap-3">
              <Link to={`/restaurant/${restaurantSlug}?mode=takeaway`}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-lg font-bold text-gray-900">
                  Takeaway details - {displayRestaurantName}
                </h1>
                <p className="text-xs text-gray-500">Choose pickup timing and optional vehicle details</p>
              </div>
            </div>
          </div>
        </div>

        <div className="container mt-5 max-w-4xl space-y-5">
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <Clock3 className="h-4 w-4 text-[#f05a28]" /> Pickup time
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {pickupOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSelectedPickup(option)}
                  className={cn(
                    "rounded-xl border px-4 py-2 text-sm font-semibold whitespace-nowrap",
                    selectedPickup === option
                      ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                      : "border-gray-200 bg-white text-gray-700",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <ShoppingBag className="h-4 w-4 text-[#f05a28]" /> Vehicle details (optional)
            </p>
            <Input
              value={vehicleDetails}
              onChange={(event) => setVehicleDetails(event.target.value)}
              placeholder="e.g. MH 02 AB 1234"
            />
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
              {bill.discountAmount > 0 ? (
                <div className="flex items-center justify-between text-gray-600">
                  <span>Discount</span>
                  <span>− INR {bill.discountAmount.toFixed(2)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-gray-600">
                <span>{taxPending || taxUnavailable ? "Estimated GST" : gstLabel}</span>
                <span>
                  {taxPending ? "…" : taxUnavailable ? "—" : `INR ${bill.taxAmount.toFixed(2)}`}
                </span>
              </div>
              {!taxPending && !taxUnavailable && !bill.isInterState && bill.taxAmount > 0 ? (
                <>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>CGST</span>
                    <span>INR {bill.cgstAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>SGST</span>
                    <span>INR {bill.sgstAmount.toFixed(2)}</span>
                  </div>
                </>
              ) : null}
              {!taxPending && !taxUnavailable && bill.isInterState ? (
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span>IGST</span>
                  <span>INR {bill.igstAmount.toFixed(2)}</span>
                </div>
              ) : null}
              {taxUnavailable && taxError ? (
                <p className="text-xs text-amber-700">{taxError}</p>
              ) : null}
              {bill.packagingFee > 0 ? (
                <div className="flex items-center justify-between text-gray-600">
                  <span>Packaging charges</span>
                  <span>INR {bill.packagingFee.toFixed(2)}</span>
                </div>
              ) : null}
              {bill.platformFee > 0 ? (
                <div className="flex items-center justify-between text-gray-600">
                  <span>Platform fee</span>
                  <span>INR {bill.platformFee.toFixed(2)}</span>
                </div>
              ) : null}
              <div className="mt-2 flex items-center justify-between border-t pt-2 text-base font-bold text-gray-900">
                <span>Total</span>
                <span>{taxUnavailable || taxPending ? "—" : `INR ${bill.total.toFixed(2)}`}</span>
              </div>
            </div>
          </section>
        </div>

        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-[70] border-t bg-white/95 px-4 py-3 backdrop-blur md:bottom-0">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-gray-500">Pickup: {selectedPickup}</p>
              <p className="text-lg font-bold text-gray-900">
                {taxUnavailable || taxPending ? "—" : `INR ${bill.total.toFixed(2)}`}
              </p>
            </div>
            <Button
              className="h-11 min-w-0 flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21] sm:max-w-[220px]"
              onClick={handleProceedToPay}
              disabled={placingOrder || taxUnavailable || taxPending}
            >
              {placingOrder || taxPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Proceed to Pay"
              )}
            </Button>
          </div>
        </div>

        <ProceedToPayLoginSheet
          open={loginSheetOpen}
          onOpenChange={setLoginSheetOpen}
          onAuthenticated={() => void finalizePayment()}
        />
      </div>
    </AppLayout>
  );
};

export default RestaurantTakeaway;
