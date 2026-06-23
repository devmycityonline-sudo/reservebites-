import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Clock, MapPin, Minus, Plus, Tag, Trash2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { useCartContext } from "@/components/cart/CartContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const timeSlots = ["ASAP", "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "7:00 PM", "7:30 PM", "8:00 PM"];

const Cart = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { openLogin } = useAuthModal();
  const { cart, items, restaurantName, updateQuantity, removeItem, loading } = useCartContext();

  const [coupon, setCoupon] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("ASAP");
  const [couponApplied, setCouponApplied] = useState(false);

  const subtotal = parseFloat(cart?.subtotal ?? "0");
  const deliveryFee = parseFloat(cart?.delivery_fee ?? "0");
  const taxAmount = parseFloat(cart?.tax_amount ?? "0");
  const discount = couponApplied ? Math.min(subtotal * 0.15, 150) : 0;
  const total = parseFloat(cart?.total_amount ?? "0") - discount;

  const applyCoupon = () => {
    if (coupon.toUpperCase() === "SAVE15") {
      setCouponApplied(true);
      toast.success("Coupon applied! 15% off (up to ₹150)");
    } else {
      toast.error("Invalid coupon code. Try SAVE15");
    }
  };

  const handlePlaceOrder = () => {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!isAuthenticated) {
      openLogin(() => navigate("/checkout"));
      return;
    }
    navigate("/checkout");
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
              <div className="bg-card rounded-xl border p-4">
                <h3 className="font-heading font-semibold text-sm mb-2 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" /> Delivery Address
                </h3>
                {isAuthenticated ? (
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <p className="text-sm font-medium">Saved addresses</p>
                      <p className="text-xs text-muted-foreground">Manage addresses in your profile</p>
                    </div>
                    <Link to="/profile">
                      <Button variant="outline" size="sm" className="text-xs">Change</Button>
                    </Link>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    You can browse and add items without logging in. Login is required when you place your order.
                  </p>
                )}
              </div>

              <div className="bg-card rounded-xl border p-4">
                <h3 className="font-heading font-semibold text-sm mb-3 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" /> Delivery Time
                </h3>
                <div className="flex gap-2 overflow-x-auto scrollbar-hide">
                  {timeSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedSlot(slot)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors",
                        selectedSlot === slot
                          ? "gradient-primary text-primary-foreground"
                          : "border text-muted-foreground"
                      )}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-card rounded-xl border divide-y">
                {items.map((cartItem) => (
                  <div key={cartItem.id} className="flex items-center gap-3 p-4">
                    {cartItem.menu_item_image ? (
                      <img
                        src={cartItem.menu_item_image}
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
                      onChange={(e) => setCoupon(e.target.value)}
                      className="text-sm"
                    />
                    <Button variant="outline" size="sm" onClick={applyCoupon}>
                      Apply
                    </Button>
                  </div>
                  {!couponApplied && (
                    <p className="text-[10px] text-muted-foreground mt-1">Try SAVE15 for 15% off</p>
                  )}
                </div>

                <Separator />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>₹{subtotal.toFixed(0)}</span>
                  </div>
                  {couponApplied && (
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

                {!isAuthenticated && (
                  <p className="text-xs text-muted-foreground text-center">
                    Login required to place your order
                  </p>
                )}

                <Button
                  className="w-full h-12 gradient-primary text-primary-foreground font-bold text-base"
                  onClick={handlePlaceOrder}
                  disabled={loading}
                >
                  {isAuthenticated ? `Proceed to Checkout — ₹${total.toFixed(0)}` : "Login to Checkout"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </PageContainer>

    </AppLayout>
  );
};

export default Cart;
