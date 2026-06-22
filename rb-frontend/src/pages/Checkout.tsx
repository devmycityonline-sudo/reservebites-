import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { MapPin, ShieldCheck, Truck, Wallet, CreditCard, Smartphone, PackageCheck } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { useCartContext } from "@/components/cart/CartContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

type Address = {
  id: string;
  label: string;
  line1: string;
  line2: string;
};

const steps = ["Address", "Summary", "Coupon", "Payment"];

const initialAddresses: Address[] = [
  { id: "a1", label: "Home", line1: "14, Palm Residency", line2: "Bodakdev, Ahmedabad" },
  { id: "a2", label: "Work", line1: "9th Floor, Zenith Tower", line2: "SG Highway, Ahmedabad" },
];

const paymentModes = [
  { id: "upi", label: "UPI", icon: Smartphone, hint: "Pay via GPay, PhonePe, Paytm" },
  { id: "card", label: "Card", icon: CreditCard, hint: "Credit / Debit / Saved cards" },
  { id: "cod", label: "Cash on Delivery", icon: PackageCheck, hint: "Pay when order arrives" },
  { id: "wallet", label: "Wallet", icon: Wallet, hint: "Use ReserveBites wallet balance" },
];

const Checkout = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { openLogin } = useAuthModal();
  const { items, clearCart, totalPrice } = useCartContext();

  const [activeStep, setActiveStep] = useState(0);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState(initialAddresses[0].id);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState("");
  const [newAddressLine1, setNewAddressLine1] = useState("");
  const [newAddressLine2, setNewAddressLine2] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [isCouponApplied, setIsCouponApplied] = useState(false);
  const [paymentMode, setPaymentMode] = useState("upi");

  const subtotal = totalPrice;
  const deliveryFee = 39;
  const taxes = Math.round(subtotal * 0.05);
  const discount = isCouponApplied ? 120 : 0;
  const total = subtotal + deliveryFee + taxes - discount;

  const goNext = () => setActiveStep((prev) => Math.min(prev + 1, steps.length - 1));
  const goBack = () => setActiveStep((prev) => Math.max(prev - 1, 0));

  const addAddress = () => {
    if (!newAddressLabel.trim() || !newAddressLine1.trim() || !newAddressLine2.trim()) return;
    const entry = {
      id: `a${Date.now()}`,
      label: newAddressLabel.trim(),
      line1: newAddressLine1.trim(),
      line2: newAddressLine2.trim(),
    };
    setAddresses((prev) => [...prev, entry]);
    setSelectedAddressId(entry.id);
    setShowNewAddress(false);
    setNewAddressLabel("");
    setNewAddressLine1("");
    setNewAddressLine2("");
  };

  const placeOrder = () => {
    const orderId = `DL${Math.floor(1000 + Math.random() * 9000)}`;
    clearCart();
    toast.success("Order placed successfully!");
    navigate(`/order-tracking/${orderId}`);
  };

  const handlePlaceOrder = () => {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!isAuthenticated) {
      openLogin(placeOrder);
      return;
    }
    placeOrder();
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
                <Button variant="outline" size="sm" onClick={() => setShowNewAddress((prev) => !prev)}>
                  {showNewAddress ? "Close" : "Add New"}
                </Button>
              )}
            </div>

            {isAuthenticated ? (
              <>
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
                        <p className="text-sm font-semibold">{address.label}</p>
                      </div>
                      <p className="text-sm">{address.line1}</p>
                      <p className="text-sm text-muted-foreground">{address.line2}</p>
                    </button>
                  ))}
                </div>

                {showNewAddress && (
                  <div className="mt-3 grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-2">
                    <Input value={newAddressLabel} onChange={(e) => setNewAddressLabel(e.target.value)} placeholder="Label (Home / Work)" />
                    <Input value={newAddressLine1} onChange={(e) => setNewAddressLine1(e.target.value)} placeholder="Flat, Street, Landmark" />
                    <Input className="sm:col-span-2" value={newAddressLine2} onChange={(e) => setNewAddressLine2(e.target.value)} placeholder="Area, City" />
                    <Button className="sm:col-span-2" onClick={addAddress}>Save Address</Button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Login to select or add a delivery address when placing your order.
              </p>
            )}
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">2. Order Summary</h2>
            <div className="space-y-2">
              {items.map((cartItem) => (
                <div key={cartItem.item.id} className="flex items-center justify-between rounded-xl border bg-background p-3">
                  <div>
                    <p className="text-sm font-medium">{cartItem.item.name}</p>
                    <p className="text-xs text-muted-foreground">Qty {cartItem.quantity}</p>
                  </div>
                  <p className="text-sm font-semibold">Rs {cartItem.quantity * cartItem.item.price}</p>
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
              {paymentModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPaymentMode(mode.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    paymentMode === mode.id ? "border-primary bg-primary/5" : "border-border"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <mode.icon className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold">{mode.label}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{mode.hint}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 text-base font-semibold">Price Breakdown</h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><span>Subtotal</span><span>Rs {subtotal}</span></div>
              <div className="flex items-center justify-between"><span>Delivery Fee</span><span>Rs {deliveryFee}</span></div>
              <div className="flex items-center justify-between"><span>Taxes</span><span>Rs {taxes}</span></div>
              <div className="flex items-center justify-between text-green-600"><span>Discount</span><span>- Rs {discount}</span></div>
              <div className="border-t pt-2 text-base font-bold">
                <div className="flex items-center justify-between"><span>Total</span><span>Rs {total}</span></div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="secondary" className="gap-1 px-3 py-1"><ShieldCheck className="h-3.5 w-3.5" /> Secure Payment</Badge>
              <Badge variant="secondary" className="gap-1 px-3 py-1"><Truck className="h-3.5 w-3.5" /> Fast Delivery</Badge>
            </div>
          </section>
        </div>
      </PageContainer>

      <div className="fixed bottom-0 left-0 right-0 z-20 border-t bg-background/95 backdrop-blur">
        <PageContainer className="flex items-center justify-between gap-3 py-3">
          <div>
            <p className="text-xs text-muted-foreground">To Pay</p>
            <p className="text-lg font-bold">Rs {total}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={goBack} disabled={activeStep === 0}>Back</Button>
            <Button variant="outline" onClick={goNext} disabled={activeStep === steps.length - 1}>Next</Button>
            <Button className="min-w-36" onClick={handlePlaceOrder}>
              {isAuthenticated ? "Place Order" : "Login to Order"}
            </Button>
          </div>
        </PageContainer>
      </div>

    </AppLayout>
  );
};

export default Checkout;
