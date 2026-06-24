import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { MapPin, ShieldCheck, Truck, Wallet, CreditCard, Smartphone, PackageCheck, Loader2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { useCartContext } from "@/components/cart/CartContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { addressService } from "@/services/addressService";
import { orderApi } from "@/services/customerApi";
import { ordersApi, TakeawayOrderError } from "@/services/ordersApi";
import type { PlaceOrderPayload } from "@/types/customer";
import type { UnavailableItemError } from "@/types/order";
import type { CustomerAddress } from "@/types/profile";

const steps = ["Address", "Summary", "Coupon", "Payment"];

const paymentModes = [
  { id: "upi", label: "UPI", icon: Smartphone, hint: "Pay via GPay, PhonePe, Paytm" },
  { id: "card", label: "Card", icon: CreditCard, hint: "Credit / Debit / Saved cards" },
  { id: "cod", label: "Cash on Delivery", icon: PackageCheck, hint: "Pay when order arrives" },
  { id: "wallet", label: "Wallet", icon: Wallet, hint: "Use ReserveBites wallet balance" },
];

const Checkout = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { openLogin } = useAuthModal();
  const { cart, items, mode, clearCart } = useCartContext();

  const [activeStep, setActiveStep] = useState(0);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [isCouponApplied, setIsCouponApplied] = useState(false);
  const [paymentMode, setPaymentMode] = useState("upi");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [unavailableItems, setUnavailableItems] = useState<UnavailableItemError[]>([]);
  const idempotencyKeyRef = useRef<string | null>(null);

  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    return idempotencyKeyRef.current;
  };

  const subtotal = parseFloat(cart?.subtotal ?? "0");
  const deliveryFee = parseFloat(cart?.delivery_fee ?? "0");
  const taxes = parseFloat(cart?.tax_amount ?? "0");
  const discount = isCouponApplied ? 120 : 0;
  const total = parseFloat(cart?.total_amount ?? "0") - discount;

  const loadAddresses = useCallback(async () => {
    if (!isAuthenticated) return;
    setAddressesLoading(true);
    try {
      const data = await addressService.getAll();
      setAddresses(data);
      const defaultAddr = data.find((a) => a.is_default) ?? data[0];
      if (defaultAddr) setSelectedAddressId(defaultAddr.id);
    } catch {
      toast.error("Failed to load addresses");
    } finally {
      setAddressesLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const goNext = () => setActiveStep((prev) => Math.min(prev + 1, steps.length - 1));
  const goBack = () => setActiveStep((prev) => Math.max(prev - 1, 0));

  const handlePlaceOrder = async () => {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!user) {
      openLogin(() => void handlePlaceOrder());
      return;
    }
    if (mode !== "dine_in" && mode !== "takeaway" && !selectedAddressId) {
      toast.error("Please select a delivery address");
      return;
    }

    try {
      setPlacingOrder(true);
      setUnavailableItems([]);

      if (mode === "takeaway") {
        if (!cart?.branch) {
          toast.error("No branch selected for takeaway");
          return;
        }
        const order = await ordersApi.createTakeawayOrder({
          branch_id: cart.branch,
          items: items.map((cartItem) => ({
            menu_item_id: cartItem.menu_item,
            variant_id: cartItem.variant,
            addon_ids: cartItem.selected_addons ?? [],
            quantity: cartItem.quantity,
          })),
          special_instructions: specialInstructions,
          idempotency_key: getIdempotencyKey(),
        });
        idempotencyKeyRef.current = null;
        await clearCart();
        toast.success("Takeaway order placed successfully!");
        navigate(`/order-tracking/${order.order_number}`);
        return;
      }

      const payload: PlaceOrderPayload = {
        service_type: mode === "dine_in" ? "dine_in" : "delivery",
        payment_method: paymentMode,
        delivery_address_id: selectedAddressId ?? undefined,
        delivery_instructions: deliveryInstructions,
        special_instructions: specialInstructions,
      };
      const res = await orderApi.place(payload);
      await clearCart();
      toast.success("Order placed successfully!");
      navigate(`/order-tracking/${res.data.order_number}`);
    } catch (err) {
      if (err instanceof TakeawayOrderError && err.errors?.unavailable_items) {
        const items = err.errors.unavailable_items as UnavailableItemError[];
        setUnavailableItems(items);
        toast.error("Some items are no longer available. Remove them and try again.");
        return;
      }
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setPlacingOrder(false);
    }
  };

  if (items.length === 0) {
    return (
      <AppLayout>
        <PageContainer className="py-20 text-center">
          <p className="text-5xl mb-4">🛒</p>
          <h2 className="font-heading font-semibold text-xl mb-2">Nothing to checkout</h2>
          <p className="text-muted-foreground mb-4">Add items to your cart first</p>
          <Link to="/">
            <Button className="gradient-primary text-primary-foreground">Browse Restaurants</Button>
          </Link>
        </PageContainer>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageContainer className="pb-32 pt-6">
        <div className="mb-6">
          <h1 className="font-heading text-2xl font-bold">Checkout</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review your order and complete payment securely.
            {!isAuthenticated && " Login is required to place your order."}
          </p>
        </div>

        <div className="mb-6 rounded-2xl border bg-card p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {steps.map((step, index) => (
              <button
                key={step}
                type="button"
                onClick={() => setActiveStep(index)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  index <= activeStep ? "border-primary bg-primary/5" : "border-border bg-background"
                }`}
              >
                <p className="text-xs text-muted-foreground">Step {index + 1}</p>
                <p className="text-sm font-semibold">{step}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">1. Delivery Address</h2>
              {isAuthenticated && (
                <Link to="/profile">
                  <Button variant="outline" size="sm">Manage</Button>
                </Link>
              )}
            </div>

            {isAuthenticated ? (
              addressesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : addresses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No saved addresses. Add one from your profile before checkout.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((address) => (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() => setSelectedAddressId(address.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedAddressId === address.id ? "border-primary bg-primary/5" : "border-border"
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-primary" />
                        <p className="text-sm font-semibold capitalize">{address.label}</p>
                      </div>
                      <p className="text-sm">{address.full_address}</p>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                Login to select or add a delivery address when placing your order.
              </p>
            )}

            {isAuthenticated && mode !== "dine_in" && mode !== "takeaway" && (
              <Input
                className="mt-3"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Delivery instructions (optional)"
              />
            )}
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">2. Order Summary</h2>
            {unavailableItems.length > 0 ? (
              <div className="mb-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <p className="font-semibold">Unavailable items</p>
                <ul className="mt-1 list-disc pl-5">
                  {unavailableItems.map((item) => (
                    <li key={item.menu_item_id}>{item.message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="space-y-2">
              {items.map((cartItem) => (
                <div key={cartItem.id} className="flex items-center justify-between rounded-xl border bg-background p-3">
                  <div>
                    <p className="text-sm font-medium">{cartItem.menu_item_name}</p>
                    {cartItem.variant_name ? (
                      <p className="text-xs text-muted-foreground">{cartItem.variant_name}</p>
                    ) : null}
                    {cartItem.addon_labels?.length > 0 ? (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {cartItem.addon_labels.join(", ")}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">Qty {cartItem.quantity}</p>
                  </div>
                  <p className="text-sm font-semibold">Rs {cartItem.item_total}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">3. Coupon / Promo Code</h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="Enter coupon code" />
              <Button
                variant={isCouponApplied ? "outline" : "default"}
                onClick={() => setIsCouponApplied((prev) => !prev)}
              >
                {isCouponApplied ? "Remove" : "Apply"}
              </Button>
            </div>
            {isCouponApplied ? (
              <p className="mt-2 text-sm text-green-600">Coupon applied! You saved Rs 120.</p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Try `SAVE120` for instant discount.</p>
            )}
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">4. Payment Options</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {paymentModes.map((modeOption) => (
                <button
                  key={modeOption.id}
                  type="button"
                  onClick={() => setPaymentMode(modeOption.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    paymentMode === modeOption.id ? "border-primary bg-primary/5" : "border-border"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <modeOption.icon className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold">{modeOption.label}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{modeOption.hint}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">Price Breakdown</h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><span>Subtotal</span><span>Rs {subtotal.toFixed(0)}</span></div>
              <div className="flex items-center justify-between"><span>Delivery Fee</span><span>Rs {deliveryFee.toFixed(0)}</span></div>
              <div className="flex items-center justify-between"><span>Taxes</span><span>Rs {taxes.toFixed(0)}</span></div>
              <div className="flex items-center justify-between text-green-600"><span>Discount</span><span>- Rs {discount}</span></div>
              <div className="border-t pt-2 text-base font-bold">
                <div className="flex items-center justify-between"><span>Total</span><span>Rs {total.toFixed(0)}</span></div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="secondary" className="gap-1 px-3 py-1"><ShieldCheck className="h-3.5 w-3.5" /> Secure Payment</Badge>
              <Badge variant="secondary" className="gap-1 px-3 py-1"><Truck className="h-3.5 w-3.5" /> Fast Delivery</Badge>
            </div>
            <Input
              className="mt-3"
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="Special instructions (optional)"
            />
          </section>
        </div>
      </PageContainer>

      <div className="fixed bottom-0 left-0 right-0 z-20 border-t bg-background/95 backdrop-blur">
        <PageContainer className="flex items-center justify-between gap-3 py-3">
          <div>
            <p className="text-xs text-muted-foreground">To Pay</p>
            <p className="text-lg font-bold">Rs {total.toFixed(0)}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={goBack} disabled={activeStep === 0}>Back</Button>
            <Button variant="outline" onClick={goNext} disabled={activeStep === steps.length - 1}>Next</Button>
            <Button className="min-w-36" onClick={() => void handlePlaceOrder()} disabled={placingOrder}>
              {placingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isAuthenticated ? (
                "Place Order"
              ) : (
                "Login to Order"
              )}
            </Button>
          </div>
        </PageContainer>
      </div>

    </AppLayout>
  );
};

export default Checkout;
