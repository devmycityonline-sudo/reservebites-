import { useMemo, useState } from "react";
import { ArrowLeft, Clock3, ShoppingBag } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { restaurants } from "@/data/mockData";
import { useCartContext } from "@/components/cart/CartContext";
import { useAuth } from "@/components/auth/AuthContext";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";

const pickupOptions = ["ASAP", "15 min", "20 min", "30 min", "40 min"];

const RestaurantTakeaway = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { items } = useCartContext();
  const { isAuthenticated } = useAuth();

  const [selectedPickup, setSelectedPickup] = useState("ASAP");
  const [vehicleDetails, setVehicleDetails] = useState("");
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);

  const restaurant = restaurants.find((entry) => entry.id === id) ?? restaurants[0];

  const cartItems = useMemo(() => items.filter((item) => item.restaurantId === restaurant.id), [items, restaurant.id]);
  const itemSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.item.price * item.quantity, 0),
    [cartItems],
  );
  const packagingFee = Math.max(12, Math.round(itemSubtotal * 0.03));
  const platformFee = 9;
  const total = itemSubtotal + packagingFee + platformFee;

  const finalizePayment = () => {
    const orderId = `TA${Math.floor(1000 + Math.random() * 9000)}`;
    toast.success(`Takeaway order confirmed (${orderId})`);
    navigate(`/pickup-tracking/${orderId}`);
  };

  const handleProceedToPay = () => {
    if (cartItems.length === 0) {
      toast.error("Add items before proceeding");
      return;
    }
    if (!isAuthenticated) {
      setLoginSheetOpen(true);
      return;
    }
    finalizePayment();
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f7f7f6] pb-36">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="container max-w-4xl py-3">
            <div className="flex items-center gap-3">
              <Link to={`/restaurant/${restaurant.id}?mode=takeaway`}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-lg font-bold text-gray-900">Takeaway details - {restaurant.name}</h1>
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
              <div className="flex items-center justify-between text-gray-600">
                <span>Item total</span>
                <span>INR {itemSubtotal}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Packaging charges</span>
                <span>INR {packagingFee}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Platform fee</span>
                <span>INR {platformFee}</span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t pt-2 text-base font-bold text-gray-900">
                <span>Total</span>
                <span>INR {total}</span>
              </div>
            </div>
          </section>
        </div>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-gray-500">Pickup: {selectedPickup}</p>
              <p className="text-lg font-bold text-gray-900">INR {total}</p>
            </div>
            <Button className="h-11 min-w-[180px] bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={handleProceedToPay}>
              Proceed to Pay
            </Button>
          </div>
        </div>

        <ProceedToPayLoginSheet open={loginSheetOpen} onOpenChange={setLoginSheetOpen} onAuthenticated={finalizePayment} />
      </div>
    </AppLayout>
  );
};

export default RestaurantTakeaway;
