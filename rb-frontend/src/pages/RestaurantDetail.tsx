import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { format, startOfDay } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Heart,
  Flame,
  MapPin,
  Minus,
  Moon,
  Plus,
  Share2,
  Star,
  Sun,
  Sunset,
  UtensilsCrossed,
  Users,
  Loader2,
} from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { publicApi } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { CustomerOfferCard, CustomerOffersSection } from "@/components/offers/CustomerOfferCard";
import type { Offer } from "@/types/offer";
import { offerServiceTypeLabel, toApiServiceType } from "@/types/offer";
import type { APIMenuItem, AddToCartPayload, MenuCategory, RestaurantDetail as RestaurantDetailType } from "@/types/customer";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { setPendingOffer } from "@/lib/offerNavigation";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import type { AddToCartDisplayMeta } from "@/lib/guestCart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useCartContext } from "@/components/cart/CartContext";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
const ALL_CATEGORY_ID = "all";


type BookingStep = 1 | 2 | 3 | 4 | 5;
type Seating = "Indoor" | "Outdoor" | "Rooftop";
type ReminderType = "30 mins before" | "1 hour before";

type ReservationRecord = {
  bookingId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantImage: string;
  date: string;
  time: string;
  guests: number;
  seating: Seating;
  name: string;
  phone: string;
  requests: string;
  status: "confirmed" | "cancelled";
  createdAt: string;
};

const morningSlots = ["9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM"];
const afternoonSlots = ["12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM", "3:00 PM"];
const eveningSlots = ["6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM", "8:00 PM", "8:30 PM", "9:00 PM", "9:30 PM"];

const realMenuFallbacks = [
  "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1559847844-5315695dadae?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?w=800&q=80&auto=format&fit=crop",
];

const getTimeAvailable = (slot: string) => {
  const checksum = slot.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return checksum % 4 !== 0;
};

const priceRangeLabels: Record<string, string> = {
  budget: "₹",
  mid: "₹₹",
  premium: "₹₹₹",
  "": "₹₹",
};

const RestaurantDetail = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { id: slug } = useParams();
  const { items, addItem, updateQuantity, totalItems, totalPrice, restaurantId: cartRestaurantId, cart, setMode } = useCartContext();

  const [restaurant, setRestaurant] = useState<RestaurantDetailType | null>(null);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageOffers, setPageOffers] = useState<Offer[]>([]);

  const query = new URLSearchParams(routerLocation.search);
  const modeParam = query.get("mode");
  const offerParam = query.get("offer");
  const currentMode: "delivery" | "dine-in" | "takeaway" | "drive-through" =
    modeParam === "dine-in" || modeParam === "takeaway" || modeParam === "drive-through"
      ? modeParam
      : "delivery";
  const offersSectionTitle = `Offers for ${offerServiceTypeLabel(currentMode)}`;
  const offerServiceType = toApiServiceType(currentMode);

  useEffect(() => {
    if (currentMode === "dine-in") setMode("dine_in");
    else if (currentMode === "takeaway") setMode("takeaway");
    else if (currentMode === "drive-through") setMode("drive_through");
    else setMode("delivery");
  }, [currentMode, setMode]);

  useEffect(() => {
    if (!slug) {
      setPageLoading(false);
      return;
    }
    setPageLoading(true);
    const branchParam = new URLSearchParams(routerLocation.search).get("branch");
    const branchIdFromUrl = branchParam ? Number(branchParam) : NaN;

    publicApi
      .getPublicRestaurantDetail(slug)
      .then((res) => {
        setRestaurant(res.data);
        const activeBranches = res.data.branches.filter((branch) => branch.is_active);
        const selectedBranch =
          (Number.isFinite(branchIdFromUrl) && activeBranches.find((branch) => branch.id === branchIdFromUrl)) ||
          activeBranches.find((branch) => branch.is_primary) ||
          activeBranches[0];

        if (selectedBranch) {
          setSelectedBranchId(selectedBranch.id);
          return publicApi.getPublicBranchMenu(selectedBranch.id);
        }
        return null;
      })
      .then((menuRes) => {
        if (menuRes) setMenuCategories(filterMenuCategoriesWithItems(menuRes.data));
      })
      .catch(() => {
        setRestaurant(null);
        setMenuCategories([]);
      })
      .finally(() => setPageLoading(false));
  }, [slug, routerLocation.search]);

  useEffect(() => {
    if (!restaurant?.id) {
      setPageOffers([]);
      return;
    }
    const serviceType = offerServiceType;
    offerApi
      .listPublic(restaurant.id, serviceType)
      .then((res) => setPageOffers(res.data))
      .catch(() => setPageOffers([]));
  }, [restaurant?.id, currentMode, offerServiceType]);

  useEffect(() => {
    if (!offerParam || !restaurant?.id) return;
    setPendingOffer({ code: offerParam.trim().toUpperCase(), restaurantId: restaurant.id });
  }, [offerParam, restaurant?.id]);

  useEffect(() => {
    if (!slug || !restaurant || !cart?.branch) return;
    if (cart.restaurant?.id !== restaurant.id) return;
    if (cart.branch === selectedBranchId) return;

    const branch = restaurant.branches.find((b) => b.id === cart.branch && b.is_active);
    if (!branch) return;

    setMenuLoading(true);
    publicApi
      .getPublicBranchMenu(branch.id)
      .then((res) => {
        setMenuCategories(filterMenuCategoriesWithItems(res.data));
        setSelectedBranchId(branch.id);
      })
      .catch(() => toast.error("Failed to load cart branch menu"))
      .finally(() => setMenuLoading(false));
  }, [slug, restaurant, cart?.branch, cart?.restaurant?.id, selectedBranchId]);

  useEffect(() => {
    const focus = query.get("focus");
    if (focus === "menu") {
      // wait for layout to settle then scroll to menu
      setTimeout(() => {
        menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 250);
      // parse QR payload (if any) for table id or other context
      const qr = query.get("qr");
      if (qr) {
        try {
          const decoded = decodeURIComponent(qr);
          const tableMatch = decoded.match(/table(?:=|:|\/)\s*(\d+)/i) || decoded.match(/\bT(?:able)?\s*#?\s*(\d+)\b/i);
          if (tableMatch) {
            const t = tableMatch[1];
            setTableNumber(t);
            setTableScanned(true);
            toast.success(`Scanned table ${t}. You can order for this table.`);
          }
        } catch (e) {
          // ignore decode errors
        }
      }
    }
  }, [routerLocation.search]);

  const [liked, setLiked] = useState(false);
  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORY_ID);
  const [menuNavigatorOpen, setMenuNavigatorOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [reserveSheetOpen, setReserveSheetOpen] = useState(false);
  const [scanDialogOpen, setScanDialogOpen] = useState(false);
  const [queueSheetOpen, setQueueSheetOpen] = useState(false);

  const [step, setStep] = useState<BookingStep>(1);
  const [bookingDate, setBookingDate] = useState<Date | undefined>(new Date());
  const [bookingTime, setBookingTime] = useState<string>("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [seating, setSeating] = useState<Seating>("Indoor");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [arrivalReminderEnabled, setArrivalReminderEnabled] = useState(false);
  const [reminderType, setReminderType] = useState<ReminderType>("30 mins before");
  const [createdReservation, setCreatedReservation] = useState<ReservationRecord | null>(null);

  const [tableNumber, setTableNumber] = useState("5");
  const [tableScanned, setTableScanned] = useState(false);

  const [queueName, setQueueName] = useState("");
  const [queuePhone, setQueuePhone] = useState("");
  const [queuePartySize, setQueuePartySize] = useState(2);
  const [queueJoined, setQueueJoined] = useState(false);
  const [queuePosition, setQueuePosition] = useState(4);
  const [queueWaitMinutes, setQueueWaitMinutes] = useState(20);

  const qrWrapperRef = useRef<HTMLDivElement | null>(null);
  const menuTopRef = useRef<HTMLDivElement | null>(null);
  const categorySectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!queueJoined || !queueSheetOpen) return;

    const interval = setInterval(() => {
      setQueueWaitMinutes((prev) => Math.max(0, prev - 1));
      setQueuePosition((prev) => (prev > 1 ? prev - 1 : 1));
    }, 12000);

    return () => clearInterval(interval);
  }, [queueJoined, queueSheetOpen]);

  const flatMenu = useMemo(() => menuCategories.flatMap((c) => c.items), [menuCategories]);

  const menuTabs = useMemo(
    () => [
      { id: ALL_CATEGORY_ID, name: "All" },
      ...menuCategories.map((c) => ({ id: String(c.id), name: c.name })),
    ],
    [menuCategories],
  );

  const groupedMenu = useMemo(
    () =>
      menuCategories.map((category) => ({
        id: String(category.id),
        name: category.name,
        items: category.items,
      })),
    [menuCategories],
  );

  const quantityByItem = useMemo(() => {
    const map: Record<number, number> = {};
    items.forEach((ci) => {
      map[ci.menu_item] = (map[ci.menu_item] || 0) + ci.quantity;
    });
    return map;
  }, [items]);

  const itemNeedsCustomization = (item: APIMenuItem) =>
    item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0);

  const getDisplayPrice = (item: APIMenuItem) => {
    if (item.variants.length > 0) {
      const prices = item.variants.map((variant) => parseFloat(variant.price));
      const minPrice = Math.min(...prices);
      return `From INR ${Number.isFinite(minPrice) ? minPrice : item.discounted_price || item.base_price}`;
    }
    return `INR ${item.discounted_price || item.base_price}`;
  };

  const restaurantCartItems = useMemo(
    () => items.filter(() => cartRestaurantId === restaurant?.id),
    [items, cartRestaurantId, restaurant?.id],
  );

  const restaurantCartTotal = useMemo(
    () => restaurantCartItems.reduce((sum, ci) => sum + parseFloat(ci.item_total), 0),
    [restaurantCartItems],
  );

  const restaurantItemCount = useMemo(
    () => restaurantCartItems.reduce((sum, ci) => sum + ci.quantity, 0),
    [restaurantCartItems],
  );

  const totalGuests = adults + children;

  const preOrderStarters = useMemo(() => {
    const bestseller = flatMenu.filter((item) => item.is_featured);
    return bestseller.slice(0, 3);
  }, [flatMenu]);

  const dineOutFoodGallery = useMemo(() => flatMenu.slice(0, 8), [flatMenu]);

  const activeBranches = useMemo(
    () => (restaurant?.branches ?? []).filter((branch) => branch.is_active),
    [restaurant?.branches],
  );

  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? activeBranches[0] ?? null,
    [activeBranches, selectedBranchId],
  );

  const restaurantImage = restaurant ? getRestaurantCoverImage(restaurant) : "";
  const restaurantRating = restaurant?.avg_rating ?? 0;
  const restaurantCuisine = restaurant?.cuisine_types ?? [];
  const locationLabel = selectedBranch
    ? [selectedBranch.city, selectedBranch.address_line1 || selectedBranch.address].filter(Boolean).join(" · ")
    : restaurant?.locality || restaurant?.city || "";
  const isOpenNow = selectedBranch?.is_open_now ?? restaurant?.is_open_now ?? true;
  const deliveryTimeLabel = "~30 min";
  const priceRangeLabel = priceRangeLabels[restaurant?.price_range ?? ""] ?? "₹₹";
  const restaurantSlug = restaurant?.slug ?? slug ?? "";

  const cartServiceType: "delivery" | "dine_in" = currentMode === "dine-in" ? "dine_in" : "delivery";

  const getMenuImage = (imageUrl: string | undefined, index: number) => {
    if (imageUrl && imageUrl.includes("images.unsplash.com")) {
      return imageUrl;
    }
    return realMenuFallbacks[index % realMenuFallbacks.length];
  };

  const qrPayload = createdReservation
    ? {
        bookingId: createdReservation.bookingId,
        restaurant: createdReservation.restaurantName,
        date: createdReservation.date,
        time: createdReservation.time,
        guests: createdReservation.guests,
        seating: createdReservation.seating,
      }
    : null;

  const cartUnitPrice = (
    item: APIMenuItem,
    variantId: number | null,
    addonIds: number[],
  ): string => {
    const variant = item.variants.find((v) => v.id === variantId);
    let base = parseFloat(variant?.price ?? item.discounted_price ?? item.base_price) || 0;
    for (const group of item.addon_groups) {
      for (const opt of group.options) {
        if (addonIds.includes(opt.id)) base += parseFloat(opt.price) || 0;
      }
    }
    return base.toFixed(2);
  };

  const buildCartMeta = (item: APIMenuItem, payload: AddToCartPayload): AddToCartDisplayMeta => {
    if (!restaurant) throw new Error("Restaurant not loaded");
    const addonLabels: string[] = [];
    for (const group of item.addon_groups) {
      for (const opt of group.options) {
        if ((payload.selected_addons ?? []).includes(opt.id)) addonLabels.push(opt.name);
      }
    }
    const variant = item.variants.find((v) => v.id === payload.variant_id);
    return {
      menu_item_name: item.name,
      menu_item_image: item.image,
      variant_name: variant?.name ?? null,
      unit_price: cartUnitPrice(item, payload.variant_id ?? null, payload.selected_addons ?? []),
      addon_labels: addonLabels,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        logo: restaurant.logo,
      },
    };
  };

  const addToCart = async (payload: AddToCartPayload, item: APIMenuItem, itemName?: string) => {
    try {
      await addItem(payload, buildCartMeta(item, payload));
      toast.success(itemName ? `${itemName} added` : "Added to cart");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add item");
    }
  };

  const handleConfirmCustomize = async (payload: AddToCartPayload) => {
    if (!customizeItem) return;
    await addToCart(payload, customizeItem, customizeItem.name);
  };

  const handleAddItem = async (item: APIMenuItem) => {
    if (!selectedBranchId || !restaurant) return;

    const payload: AddToCartPayload = {
      branch_id: selectedBranchId,
      menu_item_id: item.id,
      variant_id: null,
      quantity: 1,
      selected_addons: [],
      special_instructions: "",
      service_type: cartServiceType,
    };

    await addToCart(payload, item, item.name);
  };

  const openCustomizeOrAdd = (item: APIMenuItem) => {
    if (!selectedBranchId || !restaurant) return;
    if (itemNeedsCustomization(item)) {
      setCustomizeItem(item);
      setCustomizeOpen(true);
      return;
    }
    void handleAddItem(item);
  };

  const handleDecreaseItem = async (menuItemId: number) => {
    const line = [...items].reverse().find((ci) => ci.menu_item === menuItemId);
    if (!line) return;
    await updateQuantity(line.id, line.quantity - 1);
  };

  const goNext = () => {
    if (step === 1 && !bookingDate) {
      toast.error("Select a booking date");
      return;
    }
    if (step === 2 && !bookingTime) {
      toast.error("Select a booking time");
      return;
    }
    if (step < 4) {
      setStep((prev) => (prev + 1) as BookingStep);
    }
  };

  const goBack = () => {
    if (step > 1 && step <= 4) {
      setStep((prev) => (prev - 1) as BookingStep);
    }
  };

  const saveReservationToStorage = (reservation: ReservationRecord) => {
    const raw = localStorage.getItem(RESERVATIONS_KEY);
    const existing: ReservationRecord[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify([reservation, ...existing]));
  };

  const handleConfirmReservation = () => {
    if (!bookingDate || !bookingTime || !guestName.trim() || !guestPhone.trim()) {
      toast.error("Please complete all booking details");
      return;
    }

    const bookingId = `#RB${Math.floor(1000 + Math.random() * 9000)}`;
    const reservation: ReservationRecord = {
      bookingId,
      restaurantId: String(restaurant.id),
      restaurantName: restaurant.name,
      restaurantImage: restaurantImage,
      date: format(bookingDate, "PPP"),
      time: bookingTime,
      guests: totalGuests,
      seating,
      name: guestName,
      phone: guestPhone,
      requests: specialRequests,
      status: "confirmed",
      createdAt: new Date().toISOString(),
    };

    saveReservationToStorage(reservation);
    setCreatedReservation(reservation);
    setStep(5);
    toast.success("Reservation confirmed");
  };

  const handleDownloadQR = () => {
    const svg = qrWrapperRef.current?.querySelector("svg");
    if (!svg || !createdReservation) return;

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${createdReservation.bookingId.replace("#", "")}-qr.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleShareBooking = async () => {
    if (!createdReservation) return;
    const message = `${createdReservation.bookingId}\n${createdReservation.restaurantName}\n${createdReservation.date} at ${createdReservation.time}\nGuests: ${createdReservation.guests} | ${createdReservation.seating}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: "ReserveBites Booking", text: message });
      } catch {
        // ignore user cancellation
      }
    } else {
      await navigator.clipboard.writeText(message);
      toast.success("Booking copied to clipboard");
    }
  };

  const handleSetReminder = () => {
    if (!arrivalReminderEnabled) return;
    toast.success(`Arrival reminder set: ${reminderType}`);
  };

  const joinQueue = () => {
    if (!queueName.trim() || !queuePhone.trim()) {
      toast.error("Name and phone are required");
      return;
    }
    setQueueJoined(true);
    setQueuePosition(4);
    setQueueWaitMinutes(20);
    toast.success("Joined walk-in queue");
  };

  const leaveQueue = () => {
    setQueueJoined(false);
    setQueuePosition(4);
    setQueueWaitMinutes(20);
    toast.success("Left walk-in queue");
  };

  const progressPercent = step <= 4 ? (step / 4) * 100 : 100;

  const handleProceedFromMenu = () => {
    if (currentMode === "dine-in") {
      navigate(`/restaurant/${restaurantSlug}/reserve`);
      return;
    }
    if (currentMode === "takeaway") {
      navigate(`/restaurant/${restaurantSlug}/takeaway`);
      return;
    }
    if (currentMode === "drive-through") {
      navigate(`/restaurant/${restaurantSlug}/drive-through`);
      return;
    }
    navigate("/cart");
  };

  const scrollToCategory = (categoryId: string) => {
    setActiveCategory(categoryId);
    setMenuNavigatorOpen(false);
    if (categoryId === ALL_CATEGORY_ID) {
      menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    categorySectionRefs.current[categoryId]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (pageLoading) {
    return (
      <AppLayout>
        <PageContainer className="flex items-center justify-center py-32">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </PageContainer>
      </AppLayout>
    );
  }

  if (!restaurant) {
    return (
      <AppLayout>
        <PageContainer className="py-20 text-center">
          <p className="text-muted-foreground mb-4">Restaurant not found</p>
          <Link to="/restaurants">
            <Button variant="outline">Browse restaurants</Button>
          </Link>
        </PageContainer>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageContainer className="bg-white py-4">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="mb-4 flex items-center gap-4">
            <Link to="/restaurants">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
            </Link>
            <div className="flex-1" />
            <Button variant="ghost" size="icon"><Share2 className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setLiked((prev) => !prev)}>
              <Heart className={cn("h-5 w-5", liked ? "fill-[#f05a28] text-[#f05a28]" : "")} />
            </Button>
          </div>

          <div className="relative mb-6 h-72 overflow-hidden rounded-2xl sm:h-80 lg:h-96">
            <img src={restaurantImage} alt={restaurant.name} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
            <div className="absolute bottom-5 left-5">
              <p className="text-xs font-semibold text-[#ffd8ca]">ReserveBites</p>
              <h1 className="text-4xl font-extrabold tracking-tight text-white">{restaurant.name}</h1>
            </div>
            {isOpenNow === false ? (
              <Badge className="absolute left-4 top-4 bg-gray-800 text-white">Closed</Badge>
            ) : null}
          </div>

          <div className="sticky top-16 z-20 mb-6 rounded-2xl border border-gray-100 bg-white/95 px-4 py-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90">
            <div className="flex items-center justify-between gap-2 overflow-x-auto text-sm text-gray-700 md:gap-3">
              <div className="flex min-w-max items-center gap-1.5 font-semibold text-gray-900">
                <Star className="h-4 w-4 fill-[#f05a28] text-[#f05a28]" />
                {restaurantRating.toFixed(1)}
                <span className="text-xs font-medium text-gray-500">(reviews)</span>
              </div>
              <span className="h-5 w-px bg-gray-200" />
              <span className="min-w-max font-medium text-gray-600">{restaurantCuisine.join(", ")}</span>
              <span className="h-5 w-px bg-gray-200" />
              <span className="flex min-w-max items-center gap-1 text-gray-600"><MapPin className="h-4 w-4" />{locationLabel}</span>
              <span className="h-5 w-px bg-gray-200" />
              <span className="flex min-w-max items-center gap-1 text-gray-600"><Clock className="h-4 w-4" />{deliveryTimeLabel}</span>
              <span className="h-5 w-px bg-gray-200" />
              <span className="min-w-max font-semibold text-gray-800">{priceRangeLabel}</span>
            </div>
          </div>

          {pageOffers.length > 0 ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {pageOffers.map((offer) => (
                <CustomerOfferCard key={offer.id} offer={offer} compact />
              ))}
            </div>
          ) : null}

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] lg:items-start lg:gap-8 xl:gap-10">
            <div className="min-w-0">
          {currentMode === "dine-in" ? (
            <div className="mb-28 space-y-6">
              <section className="rounded-2xl border bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-base font-bold text-gray-900">Quick actions</h2>
                <div className="grid grid-cols-3 gap-2">
                  <Button className="bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={() => navigate(`/restaurant/${restaurantSlug}/reserve`)}>
                    <CalendarDays className="mr-1 h-4 w-4" />Book Table
                  </Button>
                  <Button variant="outline" onClick={() => setQueueSheetOpen(true)}>
                    <Users className="mr-1 h-4 w-4" />Direct Queue
                  </Button>
                  <Button variant="outline" onClick={() => setScanDialogOpen(true)}>
                    <Camera className="mr-1 h-4 w-4" />Scan QR
                  </Button>
                </div>
              </section>

              <CustomerOffersSection offers={pageOffers} title={offersSectionTitle} />

              <section className="rounded-2xl border bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-gray-900">Food</h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {dineOutFoodGallery.map((item, index) => (
                    <img
                      key={item.id}
                      src={getMenuImage(item.image, index)}
                      alt={item.name}
                      className="h-20 w-full rounded-lg object-cover"
                    />
                  ))}
                </div>
                <p className="mt-3 text-xs text-gray-500">{restaurantCuisine.join(", ")}</p>
              </section>

              <section className="rounded-2xl border bg-white p-4 shadow-sm">
                <h3 className="mb-2 text-sm font-bold text-gray-900">Location</h3>
                <p className="text-sm font-medium text-gray-900">{selectedBranch?.name ?? restaurant.name}</p>
                <p className="text-sm text-gray-600">
                  {selectedBranch?.address_line1 || selectedBranch?.address || restaurant.address_line1 || locationLabel}
                </p>
                {selectedBranch?.phone ? (
                  <p className="mt-1 text-xs text-gray-500">{selectedBranch.phone}</p>
                ) : null}
                {selectedBranch?.google_maps_link ? (
                  <a
                    href={selectedBranch.google_maps_link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs text-[#f05a28] hover:underline"
                  >
                    View on Maps
                  </a>
                ) : (
                  <Button variant="link" className="h-auto px-0 py-0 text-xs text-[#f05a28]">View on Maps</Button>
                )}
              </section>
            </div>
          ) : (
            <>
              <CustomerOffersSection offers={pageOffers} title={offersSectionTitle} className="mb-6" />

              <div ref={menuTopRef} className="mb-3 px-1 scroll-mt-36">
                <h2 className="text-lg font-bold tracking-tight text-gray-900">Menu</h2>
                <p className="text-sm text-gray-500">
                  {selectedBranch ? `Ordering from ${selectedBranch.name}` : "Curated dishes for every craving"}
                </p>
              </div>

              {menuLoading ? (
                <div className="mb-6 flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
              <>

              <div className="sticky top-[7.25rem] z-10 mb-6 flex gap-5 overflow-x-auto border-b bg-white px-1 py-2 scrollbar-hide">
                {menuTabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => scrollToCategory(tab.id)}
                    className={cn(
                      "whitespace-nowrap border-b-2 px-1 pb-2 text-sm font-semibold transition-colors",
                      activeCategory === tab.id
                        ? "border-[#f05a28] text-[#f05a28]"
                        : "border-transparent text-gray-500 hover:text-gray-800",
                    )}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>

              <div className="mb-24 space-y-8">
                {groupedMenu.map((group) => (
                  <section
                    key={group.id}
                    ref={(el) => {
                      categorySectionRefs.current[group.id] = el;
                    }}
                    className="scroll-mt-40 space-y-4"
                  >
                    <div className="px-1">
                      <h3 className="text-xl font-bold tracking-tight text-gray-900">{group.name}</h3>
                      <p className="text-xs text-gray-500">{group.items.length} items</p>
                    </div>
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                      {group.items.map((item, index) => {
                        const qty = quantityByItem[item.id] || 0;
                        return (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, y: 10 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="mb-2 flex items-center gap-2">
                                <span className={cn("inline-flex h-3.5 w-3.5 rounded-full", item.food_type === "veg" || item.food_type === "jain" || item.food_type === "vegan" ? "bg-green-600" : "bg-red-600")} />
                                {item.is_featured ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#f05a28]">
                                    <Flame className="h-3.5 w-3.5" /> Bestseller
                                  </span>
                                ) : null}
                              </div>
                              <h4 className="text-base font-bold text-gray-900">{item.name}</h4>
                              <p className="mt-2 text-sm leading-relaxed text-gray-500 line-clamp-2">{item.description}</p>
                              <p className="mt-3 text-base font-bold text-[#f05a28]">{getDisplayPrice(item)}</p>
                              {itemNeedsCustomization(item) ? (
                                <p className="mt-1 text-[11px] font-medium text-gray-500">Customizable · variants & add-ons</p>
                              ) : null}
                            </div>

                            <div className="relative w-28 shrink-0">
                              <img src={getMenuImage(item.image, index)} alt={item.name} className="h-24 w-28 rounded-xl object-cover" />
                              {qty > 0 ? (
                                <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-2 py-1 shadow">
                                  <button type="button" onClick={() => void handleDecreaseItem(item.id)}>
                                    <Minus className="h-3.5 w-3.5 text-[#f05a28]" />
                                  </button>
                                  <span className="w-4 text-center text-xs font-bold text-[#f05a28]">{qty}</span>
                                  <button type="button" onClick={() => openCustomizeOrAdd(item)}>
                                    <Plus className="h-3.5 w-3.5 text-[#f05a28]" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openCustomizeOrAdd(item)}
                                  className="absolute -bottom-2 -right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f05a28] text-white shadow-md"
                                  aria-label={`Add ${item.name}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              )}
                              <div className="mt-3 text-center">
                                {qty > 0 ? <span className="text-xs font-semibold text-[#f05a28]">Added x{qty}</span> : null}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
              </>
              )}
            </>
          )}
            </div>

            <aside className="hidden lg:block">
              <div className="sticky top-24 space-y-4">
                <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                  <img
                    src={restaurantImage}
                    alt=""
                    className="h-32 w-full object-cover"
                    aria-hidden
                  />
                  <div className="p-4">
                    <h3 className="text-lg font-bold text-gray-900">{restaurant.name}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-600">
                      <span className="inline-flex items-center gap-1 font-semibold text-gray-900">
                        <Star className="h-4 w-4 fill-[#f05a28] text-[#f05a28]" />
                        {restaurantRating.toFixed(1)}
                      </span>
                      <span>·</span>
                      <span>{deliveryTimeLabel}</span>
                      <span>·</span>
                      <span>{priceRangeLabel}</span>
                    </div>
                    <p className="mt-2 text-sm text-gray-500">{restaurantCuisine.join(", ")}</p>
                    <p className="mt-1 flex items-center gap-1 text-sm text-gray-500">
                      <MapPin className="h-3.5 w-3.5" />
                      {locationLabel}
                    </p>
                    {selectedBranch ? (
                      <p className="mt-1 text-xs font-medium text-[#f05a28]">{selectedBranch.name}</p>
                    ) : null}
                  </div>
                </div>

                {currentMode === "dine-in" ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <h4 className="text-sm font-bold text-gray-900">Dine-in</h4>
                    <p className="mt-1 text-sm text-gray-500">Book a table or join the walk-in queue.</p>
                    <div className="mt-4 space-y-2">
                      <Button
                        className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
                        onClick={() => navigate(`/restaurant/${restaurantSlug}/reserve`)}
                      >
                        <CalendarDays className="mr-2 h-4 w-4" />
                        Book Table
                      </Button>
                      <Button variant="outline" className="w-full" onClick={() => setQueueSheetOpen(true)}>
                        <Users className="mr-2 h-4 w-4" />
                        Join Queue
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <h4 className="text-sm font-bold text-gray-900">Your order</h4>
                    {restaurantCartItems.length === 0 ? (
                      <p className="mt-2 text-sm text-gray-500">Add items from the menu to get started.</p>
                    ) : (
                      <>
                        <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto">
                          {restaurantCartItems.map((ci) => (
                            <li key={ci.id} className="flex items-start justify-between gap-2 text-sm">
                              <span className="text-gray-700">
                                {ci.quantity}× {ci.menu_item_name}
                              </span>
                              <span className="shrink-0 font-semibold text-gray-900">
                                INR {ci.item_total}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 border-t pt-3">
                          <div className="flex items-center justify-between text-sm font-semibold text-gray-900">
                            <span>{restaurantItemCount} items</span>
                            <span>INR {restaurantCartTotal}</span>
                          </div>
                          <Button
                            className="mt-3 w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
                            onClick={handleProceedFromMenu}
                          >
                            Proceed to Checkout
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </motion.div>

        <AnimatePresence>
          {currentMode === "dine-in" ? (
            <motion.div
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="fixed bottom-16 left-4 right-4 z-50 rounded-2xl border bg-white p-2 shadow-xl lg:hidden md:bottom-6 md:left-auto md:right-6 md:w-[440px]"
            >
              <div className="grid grid-cols-3 gap-2">
                <Button className="bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={() => navigate(`/restaurant/${restaurantSlug}/reserve`)}>
                  <CalendarDays className="mr-1 h-4 w-4" />Book Table
                </Button>
                <Button variant="outline" onClick={() => setQueueSheetOpen(true)}>
                  <Users className="mr-1 h-4 w-4" />Direct Queue
                </Button>
                <Button variant="outline" onClick={() => setScanDialogOpen(true)}>
                  <Camera className="mr-1 h-4 w-4" />Scan QR
                </Button>
              </div>
            </motion.div>
          ) : restaurantItemCount > 0 ? (
            <motion.button
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={handleProceedFromMenu}
              className="fixed bottom-16 left-4 right-4 z-50 rounded-2xl bg-[#f05a28] px-5 py-4 text-left shadow-xl lg:hidden md:bottom-6 md:left-auto md:right-6 md:w-[380px]"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-white">{restaurantItemCount} items | INR {totalPrice}</p>
                <p className="text-sm font-bold text-white">Proceed to Checkout</p>
              </div>
            </motion.button>
          ) : null}
        </AnimatePresence>

       
        <Sheet open={reserveSheetOpen} onOpenChange={setReserveSheetOpen}>
          <SheetContent side="bottom" className="h-[92vh] overflow-y-auto rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>Reserve a Table</SheetTitle>
              <SheetDescription>Premium dine-in reservation flow</SheetDescription>
            </SheetHeader>

            <div className="mt-4 mb-4 h-2 rounded-full bg-gray-100">
              <motion.div className="h-2 rounded-full bg-[#f05a28]" animate={{ width: `${progressPercent}%` }} transition={{ duration: 0.25 }} />
            </div>

            {step <= 4 ? (
              <div className="space-y-5">
                <div className="rounded-2xl border bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-center justify-between text-xs font-semibold text-gray-500">
                    {[
                      { id: 1, label: "Date", icon: CalendarDays },
                      { id: 2, label: "Time", icon: Clock },
                      { id: 3, label: "Guests", icon: Users },
                      { id: 4, label: "Confirm", icon: Check },
                    ].map((item) => {
                      const Icon = item.icon;
                      const active = step === item.id;
                      const completed = step > item.id;
                      return (
                        <div key={item.label} className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex h-6 w-6 items-center justify-center rounded-full border",
                              completed
                                ? "border-[#f05a28] bg-[#f05a28] text-white"
                                : active
                                  ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                                  : "border-gray-300 bg-white text-gray-500",
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className={cn(active || completed ? "text-gray-900" : "text-gray-500")}>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="h-2 rounded-full bg-gray-100">
                    <motion.div
                      className="h-2 rounded-full bg-[#f97316]"
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ duration: 0.3 }}
                    />
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-2xl border bg-white p-4 shadow-sm"
                  >
                    {step === 1 ? (
                      <div>
                        <p className="mb-3 text-sm font-semibold text-gray-900">Select date</p>
                        <div className="rounded-2xl border p-2">
                          <Calendar
                            mode="single"
                            selected={bookingDate}
                            onSelect={setBookingDate}
                            disabled={(day) => day < startOfDay(new Date())}
                            className="w-full"
                            classNames={{
                              day_disabled: "text-gray-300 line-through",
                              day_selected:
                                "bg-[#f97316] text-white hover:bg-[#f97316] hover:text-white focus:bg-[#f97316] focus:text-white rounded-full",
                              day_today: "border border-[#f97316]/40 rounded-full",
                            }}
                          />
                        </div>
                      </div>
                    ) : null}

                    {step === 2 ? (
                      <div className="space-y-4">
                        <p className="text-sm font-semibold text-gray-900">Choose time slot</p>

                        {[
                          { label: "Morning", slots: morningSlots, icon: Sun },
                          { label: "Afternoon", slots: afternoonSlots, icon: Sunset },
                          { label: "Evening", slots: eveningSlots, icon: Moon },
                        ].map((group) => (
                          <div key={group.label}>
                            <p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                              <group.icon className="h-3.5 w-3.5" />
                              {group.label}
                            </p>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                              {group.slots.map((slot) => {
                                const available = getTimeAvailable(slot);
                                const selected = bookingTime === slot;
                                const [timeValue, periodValue] = slot.split(" ");
                                return (
                                  <button
                                    key={slot}
                                    type="button"
                                    disabled={!available}
                                    onClick={() => setBookingTime(slot)}
                                    className={cn(
                                      "rounded-xl border px-3 py-2 text-left transition-colors",
                                      selected
                                        ? "border-[#f97316] bg-[#fff2ec] text-[#f97316]"
                                        : "border-gray-200 bg-[#fcfcfc] text-gray-700",
                                      !available ? "cursor-not-allowed bg-gray-100 text-gray-400" : "hover:border-[#f97316]/40",
                                    )}
                                  >
                                    <div className="flex items-center justify-between">
                                      <p className="text-sm font-semibold">{timeValue}</p>
                                      <span className="rounded-md bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold">
                                        {periodValue}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {step === 3 ? (
                      <div className="space-y-4">
                        <p className="text-sm font-semibold text-gray-900">Guest details</p>

                        {[{
                          label: "Adults",
                          value: adults,
                          dec: () => setAdults((prev) => Math.max(1, prev - 1)),
                          inc: () => setAdults((prev) => Math.min(12, prev + 1)),
                        }, {
                          label: "Children",
                          value: children,
                          dec: () => setChildren((prev) => Math.max(0, prev - 1)),
                          inc: () => setChildren((prev) => Math.min(8, prev + 1)),
                        }].map((row) => (
                          <div key={row.label} className="rounded-xl border px-4 py-3">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-semibold text-gray-900">{row.label}</p>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={row.dec}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 bg-white"
                                >
                                  <Minus className="h-4 w-4" />
                                </button>
                                <span className="w-8 text-center text-lg font-bold text-gray-900">{row.value}</span>
                                <button
                                  type="button"
                                  onClick={row.inc}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#f97316] bg-[#fff2ec] text-[#f97316]"
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}

                        <div className="rounded-xl border p-3">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Seating preference</p>
                          <div className="flex flex-wrap gap-2">
                            {(["Indoor", "Outdoor", "Rooftop"] as Seating[]).map((option) => (
                              <button
                                key={option}
                                type="button"
                                onClick={() => setSeating(option)}
                                className={cn(
                                  "rounded-full border px-3 py-1.5 text-xs font-semibold",
                                  seating === option ? "border-[#f97316] bg-[#f97316] text-white" : "border-gray-200 bg-white text-gray-700",
                                )}
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {step === 4 ? (
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-[#f97316]/25 bg-[#fffaf5] p-4 shadow-sm">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f97316]">Booking Summary</p>
                          <h4 className="mt-2 text-lg font-bold text-gray-900">{restaurant.name}</h4>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-sm text-gray-700">
                            <p>Date: {bookingDate ? format(bookingDate, "EEE, d MMM") : "-"}</p>
                            <p>Time: {bookingTime || "-"}</p>
                            <p>Guests: {totalGuests}</p>
                            <p>Seating: {seating}</p>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <Input placeholder="Your Name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
                          <Input placeholder="Phone Number" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
                          <Textarea placeholder="Special requests" value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} rows={3} />
                        </div>

                        <Button
                          onClick={handleConfirmReservation}
                          className="h-11 w-full rounded-xl bg-[#f97316] text-white hover:bg-[#ea580c]"
                        >
                          Confirm Booking
                        </Button>
                      </div>
                    ) : null}
                  </motion.div>
                </AnimatePresence>

                {step < 4 ? (
                  <div className="flex items-center justify-between pb-3">
                    <button
                      type="button"
                      onClick={goBack}
                      disabled={step === 1}
                      className={cn(
                        "inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-sm transition-colors",
                        step === 1
                          ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                          : "border-gray-300 bg-white text-gray-700 hover:border-[#f97316]/50",
                      )}
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>

                    <button
                      type="button"
                      onClick={goNext}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#f97316] text-white shadow-sm transition-colors hover:bg-[#ea580c]"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {step === 5 && createdReservation && qrPayload ? (
              <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="mt-5 space-y-5 pb-6">
                <div className="text-center">
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 280, damping: 18 }}
                    className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-green-100"
                  >
                    <Check className="h-7 w-7 text-green-600" />
                  </motion.div>
                  <h3 className="text-xl font-bold">Booking Confirmed</h3>
                </div>

                <div className="rounded-xl border bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-semibold">{createdReservation.bookingId}</p>
                    <Badge className="bg-green-100 text-green-700">Confirmed</Badge>
                  </div>
                  <p className="text-sm font-medium">{createdReservation.restaurantName}</p>
                  <p className="mt-1 text-xs text-gray-600">
                    {createdReservation.date} | {createdReservation.time} | {createdReservation.guests} guests | {createdReservation.seating}
                  </p>
                </div>

                <div className="rounded-xl border border-[#f05a28]/40 bg-white p-4 text-center" ref={qrWrapperRef}>
                  <div className="inline-block rounded-xl border-2 border-[#f05a28] p-2">
                    <QRCodeSVG value={JSON.stringify(qrPayload)} size={200} />
                  </div>
                  <p className="mt-3 text-xs text-gray-600">Show this QR at restaurant entrance | Valid 24 hours</p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={handleDownloadQR}>Download QR</Button>
                    <Button variant="outline" className="flex-1" onClick={handleShareBooking}>Share</Button>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl border border-[#f59e0b] bg-gray-900 p-4 text-[#f4cf84]">
                  <div className="pointer-events-none absolute inset-0 animate-[shimmer_3s_linear_infinite] bg-gradient-to-r from-transparent via-[#f59e0b]/10 to-transparent" />
                  <p className="text-lg font-bold">{createdReservation.restaurantName}</p>
                  <div className="my-2 border-t border-dashed border-[#f59e0b]/60" />
                  <div className="space-y-1 font-mono text-xs">
                    <p>Date: {createdReservation.date}</p>
                    <p>Time: {createdReservation.time}</p>
                    <p>Guests: {createdReservation.guests}</p>
                    <p>Seating: {createdReservation.seating}</p>
                    <p>ID: {createdReservation.bookingId}</p>
                  </div>
                  <p className="mt-3 text-xs font-semibold">Premium Direct Seating | Skip the queue</p>
                </div>

                <div className="rounded-xl border bg-white p-4">
                  <p className="mb-2 text-sm font-semibold">Pre-order starters</p>
                  <div className="space-y-2">
                    {preOrderStarters.map((item) => (
                      <div key={item.id} className="flex items-center justify-between rounded-lg border p-2">
                        <div>
                          <p className="text-sm font-medium">{item.name}</p>
                          <p className="text-xs text-gray-500">INR {item.discounted_price || item.base_price}</p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => openCustomizeOrAdd(item)}>+</Button>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">Set Arrival Reminder</p>
                      <Switch checked={arrivalReminderEnabled} onCheckedChange={setArrivalReminderEnabled} />
                    </div>
                    {arrivalReminderEnabled ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(["30 mins before", "1 hour before"] as ReminderType[]).map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setReminderType(option)}
                            className={cn(
                              "rounded-full border px-3 py-1.5 text-xs font-semibold",
                              reminderType === option ? "border-[#f05a28] bg-[#f05a28] text-white" : "border-gray-200 bg-white text-gray-700",
                            )}
                          >
                            {option}
                          </button>
                        ))}
                        <Button onClick={handleSetReminder} className="bg-[#f05a28] text-white">Set</Button>
                      </div>
                    ) : null}
                  </div>
                </div>

                <style>{`@keyframes shimmer { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }`}</style>
              </motion.div>
            ) : null}
          </SheetContent>
        </Sheet>

        <Dialog open={scanDialogOpen} onOpenChange={setScanDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Scan Table QR</DialogTitle>
              <DialogDescription>Open your camera and scan the QR code on your table</DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border p-4">
              <div className="relative mx-auto h-44 w-44 rounded-xl border-2 border-[#f05a28]/50 bg-gray-50">
                <div className="absolute inset-3 rounded-lg border border-dashed border-[#f05a28]/60" />
                <div className="absolute left-3 right-3 top-1/2 h-0.5 -translate-y-1/2 bg-[#f05a28] animate-[scan_2s_ease-in-out_infinite]" />
                <Camera className="absolute right-2 top-2 h-4 w-4 text-[#f05a28]" />
              </div>
              <Input className="mt-4" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} placeholder="Table number" />
              <Button
                className="mt-3 w-full bg-[#f05a28] text-white"
                onClick={() => {
                  setTableScanned(true);
                  toast.success(`Linked to table ${tableNumber}`);
                }}
              >
                Continue with Table {tableNumber}
              </Button>
            </div>

            {tableScanned ? (
              <div className="rounded-xl border bg-[#fff9f5] p-3">
                <p className="font-semibold">{restaurant.name}</p>
                <p className="mt-1 text-sm text-gray-600">You are at Table {tableNumber}</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Button variant="outline" onClick={() => setScanDialogOpen(false)}>View Menu</Button>
                  <Button variant="outline" onClick={() => navigate("/cart")}>Order Food</Button>
                  <Button variant="outline" onClick={() => { setScanDialogOpen(false); setReserveSheetOpen(true); setStep(1); }}>Book for Later</Button>
                </div>
              </div>
            ) : null}

            <style>{`@keyframes scan { 0% { transform: translateY(-40px); } 50% { transform: translateY(40px); } 100% { transform: translateY(-40px); } }`}</style>
          </DialogContent>
        </Dialog>

        <Sheet open={queueSheetOpen} onOpenChange={setQueueSheetOpen}>
          <SheetContent side="bottom" className="h-[85vh] overflow-y-auto rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>Join Walk-in Queue</SheetTitle>
              <SheetDescription>Quickly join the live queue for this restaurant.</SheetDescription>
            </SheetHeader>

            {!queueJoined ? (
              <div className="mt-4 space-y-4">
                <Input placeholder="Name" value={queueName} onChange={(e) => setQueueName(e.target.value)} />
                <Input placeholder="Phone" value={queuePhone} onChange={(e) => setQueuePhone(e.target.value)} />

                <div className="rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Party size</p>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="icon" onClick={() => setQueuePartySize((prev) => Math.max(1, prev - 1))}><Minus className="h-4 w-4" /></Button>
                      <span className="w-6 text-center font-bold">{queuePartySize}</span>
                      <Button variant="outline" size="icon" onClick={() => setQueuePartySize((prev) => Math.min(10, prev + 1))}><Plus className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </div>

                <Button onClick={joinQueue} className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]">Join Queue</Button>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-4">
                <div className="rounded-xl border bg-[#fff9f5] p-4">
                  <p className="text-sm text-gray-600">You are <span className="font-bold">#{queuePosition}</span> in queue</p>
                  <p className="mt-1 text-sm text-gray-600">Estimated wait: <span className="font-bold">~{queueWaitMinutes} mins</span></p>
                </div>

                <Button variant="outline" className="w-full border-red-300 text-red-600 hover:bg-red-50" onClick={leaveQueue}>
                  Leave Queue
                </Button>
              </motion.div>
            )}
          </SheetContent>
        </Sheet>

        {currentMode !== "dine-in" ? (
  <div className={cn(
    "fixed right-4 z-50 flex flex-col items-end lg:right-8",
    restaurantItemCount > 0 ? "bottom-36 lg:bottom-8" : "bottom-24 lg:bottom-8",
  )}>
    {menuNavigatorOpen && (
      <div className="mb-4 w-56 max-w-[calc(100vw-1.5rem)] rounded-2xl border-0 bg-[#070b12] p-0 text-white shadow-2xl">
        <div className="max-h-[50vh] overflow-y-auto px-3 py-3">
          <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Menu</p>
          <div className="space-y-0.5">
            {groupedMenu.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => scrollToCategory(group.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm transition-colors",
                  activeCategory === group.id ? "bg-white/10 text-white" : "text-white/90 hover:bg-white/5",
                )}
              >
                <span className="font-medium">{group.name}</span>
                <span className="text-xs font-semibold text-white/70">{group.items.length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )}
    <button
      type="button"
      onClick={() => setMenuNavigatorOpen(!menuNavigatorOpen)}
      className="flex h-16 w-16 flex-col items-center justify-center rounded-full bg-gray-900 text-white shadow-xl transition hover:bg-gray-800"
      aria-label="Open menu categories"
    >
      <UtensilsCrossed className="h-5 w-5" />
      <span className="mt-0.5 text-[9px] font-bold tracking-widest">MENU</span>
    </button>
  </div>
) : null}
      <MenuItemCustomizeSheet
        item={customizeItem}
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        branchId={selectedBranchId}
        serviceType={cartServiceType}
        onConfirm={handleConfirmCustomize}
      />
      </PageContainer>
    </AppLayout>
  );
};

export default RestaurantDetail;
