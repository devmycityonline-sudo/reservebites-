import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  Clock3,
  MapPin,
  ScanLine,
  Users,
  Armchair,
  BellRing,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { resolveMediaUrl } from "@/lib/mediaUrl";

type Mode = "Delivery" | "Takeaway" | "Dine In" | "Drive Through";
type DineSubFlow = "Advance Booking" | "Join Queue" | "Direct Seating";

type MenuItem = {
  id: number;
  name: string;
  description: string;
  price: number;
  veg: boolean;
  category: "Starters" | "Mains" | "Breads" | "Desserts" | "Drinks";
  image: string;
};

const categories: MenuItem["category"][] = ["Starters", "Mains", "Breads", "Desserts", "Drinks"];

const menuData: MenuItem[] = [
  { id: 1, name: "Tandoori Paneer Tikka", description: "Smoked cottage cheese with mint chutney", price: 289, veg: true, category: "Starters", image: "https://images.unsplash.com/photo-1546833999-b9f581a1996d" },
  { id: 2, name: "Chicken Malai Kebab", description: "Creamy skewers with charred edges", price: 329, veg: false, category: "Starters", image: "https://images.unsplash.com/photo-1529042410759-befb1204b468" },
  { id: 3, name: "Butter Chicken Royale", description: "Slow-cooked in tomato cashew gravy", price: 399, veg: false, category: "Mains", image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398" },
  { id: 4, name: "Paneer Lababdar", description: "Rich north Indian paneer curry", price: 349, veg: true, category: "Mains", image: "https://images.unsplash.com/photo-1517244683847-7456b63c5969" },
  { id: 5, name: "Garlic Butter Naan", description: "Stone-baked naan brushed with butter", price: 79, veg: true, category: "Breads", image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836" },
  { id: 6, name: "Lachha Paratha", description: "Layered flaky wheat bread", price: 69, veg: true, category: "Breads", image: "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe" },
  { id: 7, name: "Gulab Jamun Duo", description: "Warm syrupy dumplings with nuts", price: 129, veg: true, category: "Desserts", image: "https://images.unsplash.com/photo-1488477181946-6428a0291777" },
  { id: 8, name: "Saffron Kulfi", description: "Dense frozen dessert with pistachio", price: 149, veg: true, category: "Desserts", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb" },
  { id: 9, name: "Masala Chaas", description: "Spiced buttermilk in clay cup", price: 69, veg: true, category: "Drinks", image: "https://images.unsplash.com/photo-1497534446932-c925b458314e" },
  { id: 10, name: "Fresh Lime Soda", description: "Sweet-salty sparkling cooler", price: 99, veg: true, category: "Drinks", image: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735" },
];

type CartEntry = MenuItem & { qty: number };

const addressList = [
  { label: "Home", full: "402, Palm Residency, Bandra West, Mumbai" },
  { label: "Office", full: "7th Floor, One BKC, Bandra Kurla Complex, Mumbai" },
  { label: "Parents", full: "11 MG Road, Camp, Pune" },
];

const slots = Array.from({ length: 8 }, (_, i) => {
  const baseHour = 12;
  const minutes = (i % 2) * 30;
  const hour = baseHour + Math.floor(i / 2);
  const displayHour = hour > 12 ? hour - 12 : hour;
  const period = hour >= 12 ? "PM" : "AM";
  return `${displayHour}:${minutes === 0 ? "00" : "30"} ${period}`;
});

const pickupSlots = Array.from({ length: 8 }, (_, i) => {
  const now = new Date();
  const slot = new Date(now.getTime() + (i + 1) * 15 * 60 * 1000);
  return slot.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
});

const PremiumOrderingExperience = ({
  initialMode = "Delivery",
  lockedMode,
}: {
  initialMode?: Mode;
  lockedMode?: Mode;
}) => {
  const [mode, setMode] = useState<Mode>(lockedMode ?? initialMode);
  const [activeCategory, setActiveCategory] = useState<MenuItem["category"]>("Starters");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [showCart, setShowCart] = useState(false);

  // delivery
  const [deliveryStep, setDeliveryStep] = useState(1);
  const [selectedAddress, setSelectedAddress] = useState(addressList[0].full);
  const [isOutsideRadius, setIsOutsideRadius] = useState(true);
  // takeaway
  const [takeawayStep, setTakeawayStep] = useState(1);
  const [selectedPickupSlot, setSelectedPickupSlot] = useState(pickupSlots[1]);
  // dine in
  const [dineFlow, setDineFlow] = useState<DineSubFlow>("Advance Booking");
  const [bookingStep, setBookingStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [guests, setGuests] = useState(4);
  const [selectedTable, setSelectedTable] = useState("T08");
  const [loggedIn, setLoggedIn] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [queueScreen, setQueueScreen] = useState(1);
  const [queuePosition, setQueuePosition] = useState(9);
  const [partySize, setPartySize] = useState(3);
  const [showDirectTicket, setShowDirectTicket] = useState(false);
  // drive through
  const [driveStep, setDriveStep] = useState(1);
  const [plate, setPlate] = useState("MH 02 DE 4588");
  const [driveSlot, setDriveSlot] = useState(pickupSlots[2]);
  const [driveCountdown, setDriveCountdown] = useState(900);

  useEffect(() => {
    if (mode === "Drive Through" && driveStep === 5 && driveCountdown > 0) {
      const timer = setInterval(() => setDriveCountdown((prev) => prev - 1), 1000);
      return () => clearInterval(timer);
    }
  }, [mode, driveStep, driveCountdown]);

  const itemsInCategory = useMemo(() => menuData.filter((item) => item.category === activeCategory), [activeCategory]);
  const itemsCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.qty * item.price, 0);
  const deliveryFee = mode === "Delivery" ? (isOutsideRadius ? 99 : 39) : 0;
  const taxes = Math.round(subtotal * 0.05); // demo-only illustrative rate — not live checkout GST
  const grandTotal = subtotal + deliveryFee + taxes;

  const upsertCart = (item: MenuItem, change: number) => {
    setCart((prev) => {
      const found = prev.find((entry) => entry.id === item.id);
      if (!found && change > 0) return [...prev, { ...item, qty: 1 }];
      if (!found) return prev;
      return prev
        .map((entry) => (entry.id === item.id ? { ...entry, qty: entry.qty + change } : entry))
        .filter((entry) => entry.qty > 0);
    });
  };

  const renderMenuGrid = (singleColumn?: boolean) => (
    <div className={`grid gap-4 ${singleColumn ? "grid-cols-1" : "sm:grid-cols-2"}`}>
      {itemsInCategory.map((item) => {
        const inCart = cart.find((entry) => entry.id === item.id);
        return (
          <Card key={item.id} className="rounded-2xl shadow-[0_10px_30px_rgba(229,57,53,0.08)]">
            <CardContent className="p-4">
              <div className={`gap-4 ${singleColumn ? "flex items-center" : "grid grid-cols-[92px_1fr]"}`}>
                <img src={resolveMediaUrl(item.image)} alt={item.name} className="h-20 w-24 rounded-xl object-cover" />
                <div className="w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-heading text-base font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    <span className={`mt-1 inline-block h-3 w-3 rounded-full ${item.veg ? "bg-green-500" : "bg-red-500"}`} />
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <p className="font-semibold">Rs {item.price}</p>
                    {!inCart ? (
                      <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => upsertCart(item, 1)}>
                        Add
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => upsertCart(item, -1)}>
                          -
                        </Button>
                        <span className="font-medium">{inCart.qty}</span>
                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => upsertCart(item, 1)}>
                          +
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );

  const renderCartDrawer = () => (
    <>
      {showCart && <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setShowCart(false)} />}
      <aside
        className={`fixed right-0 top-0 z-50 h-full w-full max-w-md bg-card p-5 shadow-2xl transition-transform duration-300 ${
          showCart ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xl font-semibold">Your Cart</h3>
          <Button variant="outline" size="sm" onClick={() => setShowCart(false)}>
            Close
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {cart.length === 0 && <p className="text-sm text-muted-foreground">No items added yet.</p>}
          {cart.map((item) => (
            <div key={item.id} className="rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <p className="font-medium">{item.name}</p>
                <p className="font-semibold">Rs {item.price * item.qty}</p>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => upsertCart(item, -1)}>
                  -
                </Button>
                <span>{item.qty}</span>
                <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => upsertCart(item, 1)}>
                  +
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>Rs {subtotal}</span></div>
          <div className="flex justify-between"><span>Delivery Fee</span><span>Rs {deliveryFee}</span></div>
          <div className="flex justify-between"><span>Taxes (estimated demo — not live GST)</span><span>Rs {taxes}</span></div>
          <div className="flex justify-between font-semibold"><span>Total</span><span>Rs {grandTotal}</span></div>
        </div>
        <Button
          className="mt-4 w-full gradient-primary rounded-xl text-primary-foreground"
          disabled={itemsCount === 0}
          onClick={() => {
            setShowCart(false);
            if (mode === "Delivery") setDeliveryStep(4);
            if (mode === "Takeaway") setTakeawayStep(2);
            if (mode === "Drive Through") setDriveStep(4);
          }}
        >
          Go to Checkout
        </Button>
      </aside>
    </>
  );

  useEffect(() => {
    if (lockedMode) setMode(lockedMode);
  }, [lockedMode]);

  return (
    <section className="mt-6 rounded-3xl border bg-card p-4 shadow-[0_10px_35px_rgba(229,57,53,0.08)] md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">ReserveBites Flow</p>
          <h2 className="font-heading text-2xl font-bold">{mode}</h2>
        </div>
        {!lockedMode ? (
          <div className="flex flex-wrap gap-2">
            {(["Delivery", "Takeaway", "Dine In", "Drive Through"] as Mode[]).map((tab) => (
              <Button
                key={tab}
                onClick={() => setMode(tab)}
                variant={mode === tab ? "default" : "outline"}
                className={mode === tab ? "gradient-primary rounded-xl text-primary-foreground" : "rounded-xl"}
              >
                {tab}
              </Button>
            ))}
          </div>
        ) : (
          <div className="flex gap-2">
            <Button asChild variant="outline" className="rounded-xl">
              <Link to="/">Back to Home</Link>
            </Button>
            <Button asChild className="gradient-primary rounded-xl text-primary-foreground">
              <ModeNavLink
                to={
                  mode === "Delivery"
                    ? ORDER_MODE_HUB_PATHS.takeaway
                    : mode === "Takeaway"
                      ? ORDER_MODE_HUB_PATHS.dine_in
                      : mode === "Dine In"
                        ? ORDER_MODE_HUB_PATHS.drive_through
                        : ORDER_MODE_HUB_PATHS.delivery
                }
              >
                Next Flow
              </ModeNavLink>
            </Button>
          </div>
        )}
      </div>

      {mode === "Delivery" && (
        <div className="space-y-4">
          {deliveryStep === 1 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Choose Delivery Address</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Search for area, street name..." className="rounded-xl" />
                {addressList.map((address) => (
                  <button
                    key={address.full}
                    className="w-full rounded-xl border p-3 text-left hover:border-primary/50"
                    onClick={() => {
                      setSelectedAddress(address.full);
                      const outside = address.full.includes("Pune");
                      setIsOutsideRadius(outside);
                      setDeliveryStep(outside ? 2 : 3);
                    }}
                  >
                    <p className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4 text-primary" /> {address.label}</p>
                    <p className="text-xs text-muted-foreground">{address.full}</p>
                  </button>
                ))}
                <Button className="rounded-xl" variant="outline" onClick={() => setDeliveryStep(3)}>
                  Use Current Location
                </Button>
              </CardContent>
            </Card>
          )}

          {deliveryStep === 2 && (
            <Card className="rounded-2xl border-orange-300 bg-orange-50">
              <CardContent className="p-5">
                <p className="font-heading text-lg text-orange-700">Outside Delivery Radius</p>
                <p className="mt-1 text-sm text-orange-700">Extra distance charge: <span className="font-semibold">Rs 99</span></p>
                <Button className="mt-4 gradient-primary rounded-xl text-primary-foreground" onClick={() => setDeliveryStep(3)}>
                  Confirm and Continue
                </Button>
              </CardContent>
            </Card>
          )}

          {deliveryStep === 3 && (
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <Card className="rounded-2xl h-fit">
                <CardContent className="p-3 space-y-2">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      className={`w-full rounded-xl px-3 py-2 text-left text-sm ${activeCategory === cat ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"}`}
                      onClick={() => setActiveCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </CardContent>
              </Card>
              {renderMenuGrid()}
            </div>
          )}

          {deliveryStep === 4 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Checkout</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-muted-foreground">{selectedAddress}</p>
                {cart.map((item) => <div key={item.id} className="flex justify-between"><span>{item.name} x {item.qty}</span><span>Rs {item.qty * item.price}</span></div>)}
                <div className="border-t pt-2">
                  <div className="flex justify-between"><span>Delivery Fee</span><span>Rs {deliveryFee}</span></div>
                  <div className="flex justify-between"><span>Taxes (estimated demo — not live GST)</span><span>Rs {taxes}</span></div>
                  <div className="flex justify-between font-semibold"><span>Total</span><span>Rs {grandTotal}</span></div>
                </div>
                <Button className="w-full gradient-primary rounded-xl text-primary-foreground" onClick={() => setDeliveryStep(5)}>
                  Place Order
                </Button>
              </CardContent>
            </Card>
          )}

          {deliveryStep === 5 && (
            <Card className="rounded-2xl">
              <CardContent className="p-8 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-16 w-16 text-green-600 animate-pulse" />
                <p className="font-heading text-2xl">Order Confirmed</p>
                <p className="font-heading text-3xl text-primary">#RB890231</p>
                <p className="text-sm text-muted-foreground">Spice Circuit Kitchen • ETA 32 minutes</p>
                <Button className="gradient-primary rounded-xl text-primary-foreground">Track Order</Button>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {mode === "Takeaway" && (
        <div className="space-y-4">
          {takeawayStep === 1 && (
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <Card className="rounded-2xl h-fit">
                <CardContent className="p-3 space-y-2">
                  {categories.map((cat) => (
                    <button key={cat} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${activeCategory === cat ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"}`} onClick={() => setActiveCategory(cat)}>
                      {cat}
                    </button>
                  ))}
                </CardContent>
              </Card>
              {renderMenuGrid()}
            </div>
          )}
          {takeawayStep === 2 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Choose Pickup Time</CardTitle></CardHeader>
              <CardContent>
                <div className="mb-4 flex gap-2 overflow-x-auto pb-2">
                  {pickupSlots.map((slot) => (
                    <Button key={slot} variant={selectedPickupSlot === slot ? "default" : "outline"} className={selectedPickupSlot === slot ? "gradient-primary rounded-xl text-primary-foreground whitespace-nowrap" : "rounded-xl whitespace-nowrap"} onClick={() => setSelectedPickupSlot(slot)}>
                      {slot}
                    </Button>
                  ))}
                </div>
                <Button className="w-full gradient-primary rounded-xl text-primary-foreground" onClick={() => setTakeawayStep(3)}>
                  Confirm Pickup
                </Button>
              </CardContent>
            </Card>
          )}
          {takeawayStep === 3 && (
            <Card className="rounded-2xl">
              <CardContent className="p-8 text-center space-y-3">
                <p className="font-heading text-4xl tracking-wide text-primary">PK-7294</p>
                <p className="text-sm">Pickup at {selectedPickupSlot}</p>
                <p className="text-sm text-muted-foreground">Brew & Bite Hub, FC Road, Pune</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {mode === "Dine In" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="rounded-2xl"><CardContent className="p-5"><p className="flex items-center gap-2 font-heading text-lg"><CalendarDays className="h-5 w-5 text-primary" /> Advance Booking</p><p className="mt-1 text-sm text-muted-foreground">Book your preferred table ahead.</p><Button className="mt-4 rounded-xl" onClick={() => setDineFlow("Advance Booking")}>Select</Button></CardContent></Card>
            <Card className="rounded-2xl"><CardContent className="p-5"><p className="flex items-center gap-2 font-heading text-lg"><Users className="h-5 w-5 text-primary" /> Join Queue</p><p className="mt-1 text-sm text-muted-foreground">Track live waiting and get alerted.</p><Button className="mt-4 rounded-xl" onClick={() => setDineFlow("Join Queue")}>Select</Button></CardContent></Card>
            <Card className="rounded-2xl"><CardContent className="p-5"><p className="flex items-center gap-2 font-heading text-lg"><Armchair className="h-5 w-5 text-primary" /> Direct Seating</p><p className="mt-1 text-sm text-muted-foreground">Get instantly assigned table on arrival.</p><Button className="mt-4 rounded-xl" onClick={() => setDineFlow("Direct Seating")}>Select</Button></CardContent></Card>
          </div>

          {dineFlow === "Advance Booking" && (
            <Card className="rounded-2xl">
              <CardContent className="p-5 space-y-4">
                <div className="h-2 w-full rounded-full bg-muted">
                  <div className="h-2 rounded-full gradient-primary" style={{ width: `${(bookingStep / 6) * 100}%` }} />
                </div>
                {bookingStep === 1 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-7 gap-2">
                      {Array.from({ length: 30 }, (_, i) => i + 1).map((day) => {
                        const unavailable = day % 6 === 0;
                        return (
                          <button
                            key={day}
                            disabled={unavailable}
                            className={`rounded-lg px-2 py-2 text-sm ${unavailable ? "bg-muted text-muted-foreground" : selectedDate === day ? "bg-primary text-white" : "border hover:border-primary/50"}`}
                            onClick={() => setSelectedDate(day)}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {slots.map((slot, index) => {
                        const disabled = index < 3;
                        return (
                          <Button key={slot} variant="outline" disabled={disabled} className={`${selectedTime === slot ? "bg-primary text-white hover:bg-primary" : ""}`} onClick={() => setSelectedTime(slot)}>
                            {slot}
                          </Button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">Booking must be made at least 4 hours in advance.</p>
                  </div>
                )}
                {bookingStep === 2 && (
                  <div className="flex items-center gap-4">
                    <Button variant="outline" size="icon" onClick={() => setGuests((prev) => Math.max(1, prev - 1))}>-</Button>
                    <span className="font-heading text-4xl">{guests}</span>
                    <Button variant="outline" size="icon" onClick={() => setGuests((prev) => Math.min(20, prev + 1))}>+</Button>
                    <p className="text-xs text-muted-foreground">Groups above 10 may need special arrangement.</p>
                  </div>
                )}
                {bookingStep === 3 && (
                  <div className="grid grid-cols-3 gap-3 md:grid-cols-5">
                    {Array.from({ length: 15 }, (_, i) => i + 1).map((table) => {
                      const occupied = table % 4 === 0;
                      const tableCode = `T${table.toString().padStart(2, "0")}`;
                      return (
                        <button
                          key={tableCode}
                          disabled={occupied}
                          className={`rounded-2xl border p-3 text-left ${occupied ? "bg-muted text-muted-foreground" : selectedTable === tableCode ? "ring-2 ring-primary bg-primary/10 shadow-[0_0_0_4px_rgba(229,57,53,0.15)]" : "bg-green-50 text-green-700"}`}
                          onClick={() => setSelectedTable(tableCode)}
                        >
                          <p className="font-semibold">{tableCode}</p>
                          <p className="text-xs">Capacity {2 + (table % 5)}</p>
                          {selectedTable === tableCode && <Check className="mt-1 h-4 w-4 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                )}
                {bookingStep === 4 && (
                  <Card className="rounded-2xl"><CardContent className="p-5 text-center">{!loggedIn ? <><p className="font-medium">You need to be logged in to confirm your booking.</p><div className="mt-4 flex justify-center gap-2"><Button className="gradient-primary text-primary-foreground" onClick={() => setLoggedIn(true)}>Log In</Button><Button variant="outline">Continue as Guest</Button></div></> : <p className="text-green-600 font-medium">Authenticated. Step skipped.</p>}</CardContent></Card>
                )}
                {bookingStep === 5 && (
                  <div className="rounded-2xl border p-4 text-sm">
                    <p className="font-heading mb-2 text-lg">Booking Summary</p>
                    <p>Restaurant: Saffron Terrace, Lower Parel, Mumbai</p>
                    <p>Date/Time: {selectedDate ? `${selectedDate} Apr` : "24 Apr"} • {selectedTime ?? "8:00 PM"}</p>
                    <p>Guests: {guests} • Table: {selectedTable}</p>
                    <div className="mt-3 border-t pt-2">
                      <div className="flex justify-between"><span>Advance</span><span>Rs 800</span></div>
                      <div className="flex justify-between"><span>Taxes (demo)</span><span>Rs 40</span></div>
                      <div className="flex justify-between font-semibold"><span>Total</span><span>Rs 840</span></div>
                    </div>
                    <Button
                      className="mt-3 gradient-primary rounded-xl text-primary-foreground"
                      onClick={() => {
                        setPaymentLoading(true);
                        setTimeout(() => {
                          setPaymentLoading(false);
                          setBookingStep(6);
                        }, 1500);
                      }}
                    >
                      {paymentLoading ? "Processing payment..." : "Pay Now"}
                    </Button>
                  </div>
                )}
                {bookingStep === 6 && (
                  <Card className="rounded-2xl"><CardContent className="p-5 space-y-2"><CheckCircle2 className="h-10 w-10 text-green-600 animate-pulse" /><p className="font-heading text-xl">Booking Confirmed</p><p className="text-sm">Saffron Terrace • {selectedDate ?? 24} Apr • {selectedTime ?? "8:00 PM"}</p><p className="text-sm">Table {selectedTable} • Floor 1 • {guests} Guests</p><p className="text-sm">Booking ID: RB-DI-4721</p><div className="h-28 w-28 rounded-xl border-2 border-dashed grid place-items-center"><span className="text-xs">QR CODE</span></div><div className="flex gap-2"><Button variant="outline">Save to Calendar</Button><Button className="gradient-primary text-primary-foreground">Done</Button></div></CardContent></Card>
                )}
                {bookingStep < 6 && (
                  <Button
                    className="gradient-primary rounded-xl text-primary-foreground"
                    onClick={() => setBookingStep((prev) => Math.min(6, prev + 1))}
                    disabled={bookingStep === 1 && (!selectedDate || !selectedTime)}
                  >
                    Continue
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {dineFlow === "Join Queue" && (
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                {queueScreen === 1 && (
                  <div className="text-center space-y-4">
                    <p className="font-heading text-xl">Ocean Flame Bistro</p>
                    <p className="text-sm text-muted-foreground">23 people ahead</p>
                    <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setQueueScreen(2)}>Join Queue</Button>
                    <div className="border-t pt-4">
                      <div className="flex justify-center gap-2"><Button variant="outline"><ScanLine className="h-4 w-4 mr-1" /> Scan QR Code</Button><Input placeholder="4 digit code" className="w-36" /><Button variant="outline">Submit</Button></div>
                    </div>
                  </div>
                )}
                {queueScreen === 2 && (
                  <div className="space-y-4">
                    <p className="text-center font-heading text-5xl">#{queuePosition}</p>
                    <p className="text-center text-sm text-muted-foreground">Estimated wait: 18 mins</p>
                    <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full gradient-primary" style={{ width: `${Math.min(100, (10 - queuePosition) * 10)}%` }} /></div>
                    <div className="space-y-1 text-sm">
                      <p>7:24 PM • Queue confirmed</p>
                      <p>7:27 PM • Kitchen notified</p>
                      <p>7:31 PM • Table being prepared</p>
                    </div>
                    <div className="flex gap-2"><Button variant="outline" onClick={() => setQueuePosition((prev) => Math.max(1, prev - 1))}>Refresh Status</Button><Button variant="destructive">Cancel</Button>{queuePosition <= 2 && <Button className="gradient-primary text-primary-foreground" onClick={() => setQueueScreen(3)}>Next</Button>}</div>
                  </div>
                )}
                {queueScreen === 3 && (
                  <Card className="rounded-2xl bg-primary/5"><CardContent className="p-6 text-center space-y-2"><BellRing className="mx-auto h-8 w-8 text-primary animate-bounce" /><p className="font-heading text-2xl">Your table is ready</p><p className="font-heading text-4xl text-primary">A12</p><p className="text-sm text-muted-foreground">First Floor, Window Side</p><Button className="gradient-primary text-primary-foreground">I'm Here</Button></CardContent></Card>
                )}
              </CardContent>
            </Card>
          )}

          {dineFlow === "Direct Seating" && (
            <Card className="rounded-2xl">
              <CardContent className="p-5 space-y-4">
                {!showDirectTicket ? (
                  <>
                    <div className="flex items-center gap-4">
                      <Button variant="outline" size="icon" onClick={() => setPartySize((prev) => Math.max(1, prev - 1))}>-</Button>
                      <span className="font-heading text-4xl">{partySize}</span>
                      <Button variant="outline" size="icon" onClick={() => setPartySize((prev) => prev + 1)}>+</Button>
                    </div>
                    <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setShowDirectTicket(true)}>Find Table</Button>
                  </>
                ) : (
                  <div className="animate-in slide-in-from-bottom-5 duration-300 rounded-2xl border-2 border-dashed bg-muted/30 p-5">
                    <p className="font-heading text-lg">Welcome to ReserveBites</p>
                    <p className="font-heading text-5xl text-primary mt-2">C07</p>
                    <p className="text-sm">Floor 2 • Lounge Section • Capacity 4</p>
                    <p className="text-xs text-muted-foreground mt-1">{new Date().toLocaleTimeString("en-IN")}</p>
                    <Badge className="mt-2">Host Assigned</Badge>
                    <Button className="mt-4 gradient-primary rounded-xl text-primary-foreground">Done</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {mode === "Drive Through" && (
        <div className="space-y-4">
          {driveStep === 1 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Enter Car Plate</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center overflow-hidden rounded-xl border bg-white text-black">
                  <div className="bg-blue-700 px-3 py-3 text-sm font-semibold text-white">IN</div>
                  <span className="px-3 text-sm text-muted-foreground">MH</span>
                  <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} className="border-0 text-lg font-bold tracking-wide shadow-none focus-visible:ring-0" />
                </div>
                <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setDriveStep(2)}>Continue</Button>
              </CardContent>
            </Card>
          )}
          {driveStep === 2 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Select Pickup Slot</CardTitle></CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-4">
                {pickupSlots.map((slot) => (
                  <button key={slot} className={`rounded-xl border p-3 text-left ${driveSlot === slot ? "border-primary bg-primary/5" : ""}`} onClick={() => setDriveSlot(slot)}>
                    <p className="font-medium">{slot}</p>
                    <Badge className="mt-1 bg-green-100 text-green-700 hover:bg-green-100">Available</Badge>
                  </button>
                ))}
                <Button className="sm:col-span-4 gradient-primary rounded-xl text-primary-foreground" onClick={() => setDriveStep(3)}>Continue to Menu</Button>
              </CardContent>
            </Card>
          )}
          {driveStep === 3 && (
            <>
              {renderMenuGrid(true)}
              <div className="sticky bottom-16 z-30 rounded-2xl border bg-card p-3 shadow-md">
                <div className="flex items-center justify-between">
                  <p>{itemsCount} items • Rs {grandTotal}</p>
                  <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setDriveStep(4)}>Checkout</Button>
                </div>
              </div>
            </>
          )}
          {driveStep === 4 && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Confirm Drive Through Order</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <p className="font-semibold">Car Plate: {plate}</p>
                {cart.map((item) => <div key={item.id} className="flex justify-between text-sm"><span>{item.name} x {item.qty}</span><span>Rs {item.qty * item.price}</span></div>)}
                <p className="font-semibold">Total: Rs {grandTotal}</p>
                <Button className="gradient-primary rounded-xl text-primary-foreground" onClick={() => setDriveStep(5)}>Confirm Order</Button>
              </CardContent>
            </Card>
          )}
          {driveStep === 5 && (
            <Card className="rounded-2xl border-2 border-dashed">
              <CardContent className="p-6 space-y-2">
                <p className="font-heading text-3xl">DT-90812</p>
                <p className="text-sm">Car: {plate}</p>
                <p className="text-sm">Ready at {driveSlot}</p>
                <div className="my-2 border-t border-dashed" />
                {cart.map((item) => <p key={item.id} className="text-sm">{item.name} x {item.qty}</p>)}
                <div className="mt-3 rounded-lg bg-zinc-950 px-3 py-2 font-mono text-green-400 w-fit">
                  {`${String(Math.floor(driveCountdown / 60)).padStart(2, "0")}:${String(driveCountdown % 60).padStart(2, "0")}`}
                </div>
                <p className="text-sm text-muted-foreground flex items-center gap-1"><CarFront className="h-4 w-4" /> Drive up when timer shows under 2 minutes.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {(mode === "Delivery" || mode === "Takeaway" || mode === "Drive Through") && (
        <Button className="fixed bottom-24 right-4 z-30 rounded-full gradient-primary px-5 text-primary-foreground shadow-lg" onClick={() => setShowCart(true)}>
          Cart ({itemsCount})
        </Button>
      )}
      {renderCartDrawer()}
    </section>
  );
};

export default PremiumOrderingExperience;
