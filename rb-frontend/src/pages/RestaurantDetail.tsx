import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  ChevronLeft,
  Clock,
  Heart,
  Flame,
  MapPin,
  Minus,
  Plus,
  Share2,
  Star,
  UtensilsCrossed,
  Users,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { isOrderEligibleBranch } from "@/lib/branchUtils";
import PageContainer from "@/components/layout/PageContainer";
import { publicApi, favoritesApi } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { dealApi } from "@/services/dealService";
import { CustomerOfferCard, CustomerOffersSection } from "@/components/offers/CustomerOfferCard";
import RestaurantReviewsSection from "@/components/restaurants/RestaurantReviewsSection";
import type { PublicRestaurantDeal } from "@/types/deal";
import { toApiServiceType, type Offer } from "@/types/offer";
import type { APIMenuItem, AddToCartPayload, MenuCategory, RestaurantDetail as RestaurantDetailType } from "@/types/customer";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { setPendingOffer, clearPendingOffer } from "@/lib/offerNavigation";
import { STALE_DEAL_MESSAGE, validateAndStageDealOffer } from "@/lib/dealOfferApply";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import type { AddToCartDisplayMeta } from "@/lib/guestCart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { resolveRestaurantReserveNavigation } from "@/lib/qrBookingRedirect";
import { useCartContext } from "@/components/cart/CartContext";
import CartSwitchRestaurantDialog from "@/components/cart/CartSwitchRestaurantDialog";
import { useCartRestaurantGuard } from "@/hooks/useCartRestaurantGuard";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatComboIncludes } from "@/lib/menuItemCart";
import { formatInrPrice, formatMoneyAmount } from "@/lib/formatMoney";
import { type DishFoodFilter, isVegFoodType } from "@/lib/searchDishFilters";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";
import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { getTemporaryClosureMessage } from "@/lib/restaurantClosure";
const ALL_CATEGORY_ID = "all";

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
  const { items, addItem, updateQuantity, totalItems, totalPrice, restaurantId: cartRestaurantId, cart, setMode, applyOffer, appliedOffer } = useCartContext();
  const {
    ensureCartBranch,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  } = useCartRestaurantGuard();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [restaurant, setRestaurant] = useState<RestaurantDetailType | null>(null);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageOffers, setPageOffers] = useState<Offer[]>([]);
  const [pageDeals, setPageDeals] = useState<PublicRestaurantDeal[]>([]);
  const [dealApplyError, setDealApplyError] = useState<string | null>(null);
  const [dealApplyLoadingCode, setDealApplyLoadingCode] = useState<string | null>(null);

  const query = new URLSearchParams(routerLocation.search);
  const modeParam = query.get("mode");
  const offerParam = query.get("offer");
  const currentMode: "delivery" | "dine-in" | "takeaway" | "drive-through" =
    modeParam === "dine-in" || modeParam === "takeaway" || modeParam === "drive-through"
      ? modeParam
      : "delivery";
  const offerServiceType = toApiServiceType(currentMode);
  const offersSectionTitle = "Offers & promo codes";
  const offersSubtitle =
    currentMode === "dine-in"
      ? "Promo codes for dine-in orders · tap code to copy"
      : currentMode === "takeaway"
        ? "Promo codes for takeaway orders · tap code to copy"
        : currentMode === "drive-through"
          ? "Promo codes for drive-through orders · tap code to copy"
          : "Promo codes for delivery orders · tap code to copy";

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
        const activeBranches = res.data.branches.filter((branch) => isOrderEligibleBranch(branch));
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
    offerApi
      .listPublic(restaurant.id, offerServiceType, selectedBranchId ?? undefined)
      .then((res) => setPageOffers(res.data))
      .catch(() => setPageOffers([]));
  }, [restaurant?.id, selectedBranchId, offerServiceType]);

  useEffect(() => {
    if (!slug) {
      setPageDeals([]);
      return;
    }
    dealApi
      .listPublic(slug)
      .then((deals) => setPageDeals(deals))
      .catch(() => setPageDeals([]));
  }, [slug]);

  const handleApplyDealOffer = async (code: string) => {
    if (!restaurant?.id) return;
    setDealApplyError(null);
    setDealApplyLoadingCode(code);
    const cartMatchesRestaurant = cartRestaurantId === restaurant.id;
    const orderAmount = cartMatchesRestaurant ? Number(totalPrice) || 0 : 0;
    const menuItemIds = cartMatchesRestaurant ? items.map((item) => item.menu_item) : [];
    const categoryIds = cartMatchesRestaurant
      ? items.map((item) => item.menu_category).filter((id): id is number => typeof id === "number")
      : [];

    const result = await validateAndStageDealOffer(
      code,
      {
        restaurantId: restaurant.id,
        branchId: selectedBranchId ?? undefined,
        orderAmount,
        menuItemIds,
        categoryIds,
        serviceType: offerServiceType,
      },
      { validate: offerApi.validate, setPendingOffer },
    );
    setDealApplyLoadingCode(null);

    if (!result.ok) {
      const errorMessage = 'error' in result ? result.error : STALE_DEAL_MESSAGE;
      setDealApplyError(errorMessage);
      toast.error(errorMessage);
      return;
    }
    toast.success(`Offer ${result.code} will apply at checkout`);
  };

  useEffect(() => {
    if (!offerParam || !restaurant?.id) return;
    setPendingOffer({ code: offerParam.trim().toUpperCase(), restaurantId: restaurant.id });
  }, [offerParam, restaurant?.id]);

  useEffect(() => {
    // Intentionally disabled: do not auto-switch menu based on cart branch.
  }, []);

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
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !restaurant?.id) {
      if (!authLoading && !isAuthenticated) setLiked(false);
      return;
    }

    let cancelled = false;
    favoritesApi
      .check(restaurant.id)
      .then((res) => {
        if (!cancelled) setLiked(res.data.is_favorited);
      })
      .catch(() => {
        if (!cancelled) setLiked(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, restaurant?.id]);

  const handleFavoriteToggle = async () => {
    if (!restaurant?.id) return;
    if (!isAuthenticated) {
      setLoginOpen(true);
      return;
    }
    if (favoriteLoading) return;

    setFavoriteLoading(true);
    try {
      if (liked) {
        await favoritesApi.remove(restaurant.id);
        setLiked(false);
        toast.success("Removed from saved restaurants");
      } else {
        await favoritesApi.add(restaurant.id);
        setLiked(true);
        toast.success("Saved to your restaurants");
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update saved restaurant"));
    } finally {
      setFavoriteLoading(false);
    }
  };

  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORY_ID);
  const [foodFilter, setFoodFilter] = useState<DishFoodFilter>("all");
  const [menuNavigatorOpen, setMenuNavigatorOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [scanDialogOpen, setScanDialogOpen] = useState(false);
  const [queueSheetOpen, setQueueSheetOpen] = useState(false);

  const [tableNumber, setTableNumber] = useState("5");
  const [tableScanned, setTableScanned] = useState(false);

  const [queueName, setQueueName] = useState("");
  const [queuePhone, setQueuePhone] = useState("");
  const [queuePartySize, setQueuePartySize] = useState(2);
  const [queueJoined, setQueueJoined] = useState(false);
  const [queuePosition, setQueuePosition] = useState(4);
  const [queueWaitMinutes, setQueueWaitMinutes] = useState(20);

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

  const groupedMenu = useMemo(
    () =>
      menuCategories
        .map((category) => ({
          id: String(category.id),
          name: category.name,
          items: category.items.filter((item) => {
            if (foodFilter === "veg") return isVegFoodType(item.food_type);
            if (foodFilter === "non_veg") return !isVegFoodType(item.food_type);
            return true;
          }),
        }))
        .filter((group) => group.items.length > 0),
    [menuCategories, foodFilter],
  );

  const menuTabs = useMemo(
    () => [
      { id: ALL_CATEGORY_ID, name: "All" },
      ...groupedMenu.map((c) => ({ id: c.id, name: c.name })),
    ],
    [groupedMenu],
  );

  const quantityByItem = useMemo(() => {
    const map: Record<number, number> = {};
    items.forEach((ci) => {
      map[ci.menu_item] = (map[ci.menu_item] || 0) + ci.quantity;
    });
    return map;
  }, [items]);

  const itemNeedsCustomization = (item: APIMenuItem) =>
    item.item_type !== "combo" &&
    (item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0));

  const getDisplayPrice = (item: APIMenuItem) => {
    if (item.variants.length > 0) {
      const prices = item.variants.map((variant) => parseFloat(variant.price));
      const minPrice = Math.min(...prices);
      const fallback = item.discounted_price || item.base_price;
      return `From ${formatInrPrice(Number.isFinite(minPrice) ? minPrice : fallback)}`;
    }
    return formatInrPrice(item.discounted_price || item.base_price);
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

  const dineOutFoodGallery = useMemo(() => flatMenu.slice(0, 8), [flatMenu]);

  const activeBranches = useMemo(
    () => (restaurant?.branches ?? []).filter((branch) => isOrderEligibleBranch(branch)),
    [restaurant?.branches],
  );

  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? activeBranches[0] ?? null,
    [activeBranches, selectedBranchId],
  );

  const restaurantImage = restaurant ? getRestaurantCoverImage(restaurant) : "";
  const ratingSummary = formatRestaurantRatingSummary(restaurant?.avg_rating, restaurant?.review_count);
  const restaurantCuisine = restaurant?.cuisine_types ?? [];
  const locationLabel = selectedBranch
    ? [selectedBranch.city, selectedBranch.address_line1 || selectedBranch.address].filter(Boolean).join(" · ")
    : restaurant?.locality || restaurant?.city || "";
  const isOpenNow = selectedBranch?.is_open_now ?? restaurant?.is_open_now ?? true;
  const isTemporarilyClosed = restaurant?.is_temporarily_closed ?? false;
  const closureMessage = getTemporaryClosureMessage(isTemporarilyClosed, restaurant?.temporarily_closed_until);
  const orderingDisabled = isTemporarilyClosed;
  const acceptsDineIn = restaurant?.service_types?.includes('dine_in') ?? true;
  const bookingDisabled = orderingDisabled || !acceptsDineIn;
  const bookingDisabledLabel = orderingDisabled
    ? 'Temporarily closed'
    : !acceptsDineIn
      ? 'Dine-in bookings unavailable'
      : '';
  const deliveryTimeLabel = "~30 min";
  const priceRangeLabel = priceRangeLabels[restaurant?.price_range ?? ""] ?? "₹₹";
  const restaurantSlug = restaurant?.slug ?? slug ?? "";

  const cartServiceType: AddToCartPayload["service_type"] =
    currentMode === "dine-in"
      ? "dine_in"
      : currentMode === "takeaway"
        ? "takeaway"
        : currentMode === "drive-through"
          ? "drive_through"
          : "delivery";
  const backPath = currentMode === "dine-in" ? "/dine-in" : "/restaurants";

  const openReservationPage = () => {
    if (bookingDisabled) {
      toast.error(bookingDisabledLabel || 'Bookings are not available right now');
      return;
    }
    const target = resolveRestaurantReserveNavigation(restaurantSlug, selectedBranchId);
    if (!target.ok) {
      const errorMessage = 'error' in target ? target.error : 'Select a branch to book a table.';
      toast.error(errorMessage);
      return;
    }
    setScanDialogOpen(false);
    navigate(target.path);
  };

  const handleApplyOffer = async (offer: Offer) => {
    if (!restaurant) return;
    if (orderingDisabled) {
      toast.error("Ordering is paused — offers can't be applied right now");
      return;
    }

    const sameRestaurant = cartRestaurantId === restaurant.id;
    if (sameRestaurant && items.length > 0) {
      const result = await applyOffer(offer.code);
      if (result.ok) {
        clearPendingOffer();
        toast.success(`${offer.code} applied! Open cart to continue.`);
      } else {
        toast.error(result.error ?? "This offer doesn't apply to your current cart");
      }
      return;
    }

    setPendingOffer({ code: offer.code, restaurantId: restaurant.id });
    toast.success(`Code ${offer.code} saved — add items to your cart to apply`);
    menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const offerSectionProps = {
    offers: pageOffers,
    title: offersSectionTitle,
    selectedCode: cartRestaurantId === restaurant?.id ? appliedOffer?.code : undefined,
    showApply: !orderingDisabled,
    onApply: (offer: Offer) => void handleApplyOffer(offer),
  };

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

  const guardCurrentBranch = async (): Promise<boolean> => {
    if (!selectedBranchId || !restaurant) return false;
    return ensureCartBranch({
      branchId: selectedBranchId,
      restaurantName: restaurant.name,
    });
  };

  const handleConfirmCustomize = async (payload: AddToCartPayload) => {
    if (!customizeItem) return;
    if (orderingDisabled) {
      toast.error(closureMessage ?? "This restaurant is temporarily closed.");
      return;
    }
    const allowed = await guardCurrentBranch();
    if (!allowed) return;
    await addToCart(payload, customizeItem, customizeItem.name);
  };

  const handleAddItem = async (item: APIMenuItem, options?: { skipGuard?: boolean }) => {
    if (!selectedBranchId || !restaurant) return;

    if (orderingDisabled) {
      toast.error(closureMessage ?? "This restaurant is temporarily closed.");
      return;
    }

    if (!options?.skipGuard) {
      const allowed = await guardCurrentBranch();
      if (!allowed) return;
    }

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

  const openCustomizeOrAdd = async (item: APIMenuItem) => {
    if (!selectedBranchId || !restaurant) return;

    if (orderingDisabled) {
      toast.error(closureMessage ?? "This restaurant is temporarily closed.");
      return;
    }

    const allowed = await guardCurrentBranch();
    if (!allowed) return;

    if (itemNeedsCustomization(item)) {
      setCustomizeItem(item);
      setCustomizeOpen(true);
      return;
    }
    void handleAddItem(item, { skipGuard: true });
  };

  const handleDecreaseItem = async (menuItemId: number) => {
    const line = [...items].reverse().find((ci) => ci.menu_item === menuItemId);
    if (!line) return;
    await updateQuantity(line.id, line.quantity - 1);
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

  const handleProceedFromMenu = () => {
    if (orderingDisabled) {
      toast.error(closureMessage ?? "This restaurant is temporarily closed.");
      return;
    }
    if (currentMode === "dine-in") {
      openReservationPage();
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

  const handleFoodFilterChange = (next: DishFoodFilter) => {
    setFoodFilter(next);
    setActiveCategory(ALL_CATEGORY_ID);
    menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
            <Link to={backPath}>
              <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
            </Link>
            <div className="flex-1" />
            <Button variant="ghost" size="icon"><Share2 className="h-5 w-5" /></Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void handleFavoriteToggle()}
              disabled={favoriteLoading}
            >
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
            {isTemporarilyClosed ? (
              <Badge className="absolute left-4 top-4 border-0 bg-amber-600 text-white">Temporarily closed</Badge>
            ) : isOpenNow === false ? (
              <Badge className="absolute left-4 top-4 bg-gray-800 text-white">Closed</Badge>
            ) : null}
          </div>

          <div className="sticky top-16 z-20 mb-6 rounded-2xl border border-gray-100 bg-white/95 px-4 py-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90">
            <div className="flex items-center justify-between gap-2 overflow-x-auto text-sm text-gray-700 md:gap-3">
              <div className="flex min-w-max items-center gap-1.5 font-semibold text-gray-900">
                {ratingSummary.hasReviews ? (
                  <>
                    <Star className="h-4 w-4 fill-[#f05a28] text-[#f05a28]" />
                    {ratingSummary.avgText}
                    <span className="text-xs font-medium text-gray-500">{ratingSummary.countText}</span>
                  </>
                ) : (
                  <span className="text-xs font-medium text-gray-500">{ratingSummary.countText}</span>
                )}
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

          {closureMessage ? (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Temporarily closed for orders</p>
                <p className="mt-0.5 text-amber-900">{closureMessage.replace(/^Temporarily closed ·\s*/, "")}</p>
                <p className="mt-1 text-xs text-amber-800">You can browse the menu, but adding items and checkout are disabled until the restaurant reopens.</p>
              </div>
            </div>
          ) : null}

          {pageDeals.length > 0 ? (
            <div className="mb-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Deals</p>
              {dealApplyError ? (
                <p className="text-sm font-medium text-red-600" role="alert">
                  {dealApplyError}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {pageDeals.map((deal) => (
                  <div
                    key={deal.id}
                    className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm"
                  >
                    <span className="font-bold text-emerald-800">{deal.badge_text}</span>
                    <span className="text-emerald-700">
                      {deal.discount_type === "PERCENTAGE"
                        ? `${Number(deal.discount_value)}% off`
                        : `₹${Number(deal.discount_value)} off`}
                    </span>
                    {deal.linked_offer_code ? (
                      <button
                        type="button"
                        disabled={dealApplyLoadingCode === deal.linked_offer_code}
                        onClick={() => void handleApplyDealOffer(deal.linked_offer_code!)}
                        className="rounded-full bg-[#f05a28] px-2.5 py-0.5 text-xs font-bold text-white disabled:opacity-60"
                      >
                        {dealApplyLoadingCode === deal.linked_offer_code
                          ? "Checking…"
                          : `Apply ${deal.linked_offer_code}`}
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {pageOffers.length > 0 ? (
            <div className={cn("mb-4 flex flex-wrap gap-2", orderingDisabled && "opacity-60 grayscale")}>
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
                <div className="flex justify-start">
                  <Button
                    className="h-12 w-full max-w-sm justify-start gap-3 rounded-2xl bg-gradient-to-r from-[#f05a28] via-[#ff6537] to-[#ff8a4c] px-4 text-white shadow-lg shadow-orange-500/20 ring-1 ring-orange-200/60 transition hover:brightness-105 disabled:opacity-60 sm:w-auto sm:min-w-[240px]"
                    disabled={bookingDisabled}
                    onClick={() => openReservationPage()}
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/18">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-semibold tracking-tight">
                      {bookingDisabled ? bookingDisabledLabel : 'Book table'}
                    </span>
                  </Button>
                </div>
              </section>

              <CustomerOffersSection {...offerSectionProps} subtitle={offersSubtitle} />

              <section className="rounded-2xl border bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-gray-900">Food</h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {dineOutFoodGallery.map((item, index) => (
                    <img
                      key={item.id}
                      src={getMenuItemImage(item.image)}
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

              {restaurant ? (
                <RestaurantReviewsSection
                  restaurantId={restaurant.id}
                  branchId={selectedBranchId}
                  avgRating={restaurant.avg_rating}
                  reviewCount={restaurant.review_count}
                />
              ) : null}
            </div>
          ) : (
            <>
              <CustomerOffersSection
                {...offerSectionProps}
                subtitle={offersSubtitle}
                className={cn("mb-6", orderingDisabled && "opacity-60 grayscale")}
              />

              {restaurant ? (
                <div className="mb-6">
                  <RestaurantReviewsSection
                    restaurantId={restaurant.id}
                    branchId={selectedBranchId}
                    avgRating={restaurant.avg_rating}
                    reviewCount={restaurant.review_count}
                  />
                </div>
              ) : null}

              <div
                className={cn(
                  orderingDisabled && "rounded-2xl border border-gray-300 bg-gray-100 p-4 md:p-5",
                )}
              >
              <div ref={menuTopRef} className="mb-3 px-1 scroll-mt-36">
                <h2 className={cn("text-lg font-bold tracking-tight", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                  Menu
                </h2>
                <p className={cn("text-sm", orderingDisabled ? "text-gray-500" : "text-gray-500")}>
                  {orderingDisabled
                    ? "Browse only — ordering is paused until the restaurant reopens"
                    : selectedBranch
                      ? `Ordering from ${selectedBranch.name}`
                      : "Curated dishes for every craving"}
                </p>
              </div>

              <div className="mb-4 flex flex-wrap items-center gap-2 px-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Diet</span>
                {(
                  [
                    { id: "all" as const, label: "All", dot: null },
                    { id: "veg" as const, label: "Veg", dot: "bg-green-600" },
                    { id: "non_veg" as const, label: "Non-veg", dot: "bg-red-600" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleFoodFilterChange(option.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      foodFilter === option.id
                        ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                        : "border-gray-200 bg-white text-gray-600 hover:border-orange-200 hover:text-gray-900",
                    )}
                  >
                    {option.dot ? <span className={cn("h-2 w-2 rounded-full", option.dot)} /> : null}
                    {option.label}
                  </button>
                ))}
              </div>

              {menuLoading ? (
                <div className="mb-6 flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
              <>

              <div
                className={cn(
                  "sticky top-[7.25rem] z-10 mb-6 flex gap-5 overflow-x-auto border-b px-1 py-2 scrollbar-hide",
                  orderingDisabled ? "border-gray-300 bg-gray-100" : "border-gray-200 bg-white",
                )}
              >
                {menuTabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => scrollToCategory(tab.id)}
                    className={cn(
                      "whitespace-nowrap border-b-2 px-1 pb-2 text-sm font-semibold transition-colors",
                      orderingDisabled
                        ? activeCategory === tab.id
                          ? "border-gray-600 text-gray-700"
                          : "border-transparent text-gray-500 hover:text-gray-600"
                        : activeCategory === tab.id
                          ? "border-[#f05a28] text-[#f05a28]"
                          : "border-transparent text-gray-500 hover:text-gray-800",
                    )}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>

              <div className="mb-24 space-y-8">
                {groupedMenu.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-6 py-10 text-center">
                    <p className="text-sm font-semibold text-gray-800">
                      No {foodFilter === "veg" ? "veg" : "non-veg"} items in this menu
                    </p>
                    <p className="mt-1 text-xs text-gray-500">Try switching the diet filter to see more dishes.</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-4 rounded-full"
                      onClick={() => handleFoodFilterChange("all")}
                    >
                      Show all items
                    </Button>
                  </div>
                ) : (
                groupedMenu.map((group) => (
                  <section
                    key={group.id}
                    ref={(el) => {
                      categorySectionRefs.current[group.id] = el;
                    }}
                    className="scroll-mt-40 space-y-4"
                  >
                    <div className="px-1">
                      <h3 className={cn("text-xl font-bold tracking-tight", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                        {group.name}
                      </h3>
                      <p className={cn("text-xs", orderingDisabled ? "text-gray-500" : "text-gray-500")}>
                        {group.items.length} items
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                      {group.items.map((item) => {
                        const qty = quantityByItem[item.id] || 0;
                        return (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, y: 10 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            className={cn(
                              "flex items-start gap-4 rounded-2xl border p-5 shadow-sm",
                              orderingDisabled
                                ? "border-gray-300 bg-gray-200/80"
                                : "border-gray-100 bg-white",
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="mb-2 flex items-center gap-2">
                                <span
                                  className={cn(
                                    "inline-flex h-3.5 w-3.5 rounded-full",
                                    orderingDisabled
                                      ? "bg-gray-400"
                                      : isVegFoodType(item.food_type)
                                        ? "bg-green-600"
                                        : "bg-red-600",
                                  )}
                                />
                                {item.is_featured ? (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 text-[11px] font-semibold",
                                      orderingDisabled ? "text-gray-500" : "text-[#f05a28]",
                                    )}
                                  >
                                    <Flame className="h-3.5 w-3.5" /> Bestseller
                                  </span>
                                ) : null}
                              </div>
                              <h4 className={cn("text-base font-bold", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                                {item.name}
                              </h4>
                              <p
                                className={cn(
                                  "mt-2 text-sm leading-relaxed line-clamp-2",
                                  orderingDisabled ? "text-gray-500" : "text-gray-500",
                                )}
                              >
                                {item.description}
                              </p>
                              <p className={cn("mt-3 text-base font-bold", orderingDisabled ? "text-gray-600" : "text-[#f05a28]")}>
                                {getDisplayPrice(item)}
                              </p>
                              {item.item_type === "combo" && item.combo_components?.length ? (
                                <p className="mt-1 text-[11px] text-gray-500 line-clamp-2">
                                  Includes: {formatComboIncludes(item.combo_components)}
                                </p>
                              ) : null}
                              {itemNeedsCustomization(item) ? (
                                <p className="mt-1 text-[11px] font-medium text-gray-500">Customizable · variants & add-ons</p>
                              ) : null}
                            </div>

                            <div className="relative w-28 shrink-0">
                              <img
                                src={getMenuItemImage(item.image)}
                                alt={item.name}
                                className={cn(
                                  "h-24 w-28 rounded-xl object-cover",
                                  orderingDisabled && "opacity-55 grayscale",
                                )}
                              />
                              {qty > 0 ? (
                                <div
                                  className={cn(
                                    "absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-2 py-1 shadow",
                                    orderingDisabled ? "bg-gray-300/95" : "bg-white/95",
                                  )}
                                >
                                  <button type="button" onClick={() => void handleDecreaseItem(item.id)}>
                                    <Minus className={cn("h-3.5 w-3.5", orderingDisabled ? "text-gray-600" : "text-[#f05a28]")} />
                                  </button>
                                  <span
                                    className={cn(
                                      "w-4 text-center text-xs font-bold",
                                      orderingDisabled ? "text-gray-600" : "text-[#f05a28]",
                                    )}
                                  >
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={orderingDisabled}
                                    onClick={() => void openCustomizeOrAdd(item)}
                                    className={cn(orderingDisabled && "cursor-not-allowed opacity-50")}
                                  >
                                    <Plus className={cn("h-3.5 w-3.5", orderingDisabled ? "text-gray-500" : "text-[#f05a28]")} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={orderingDisabled}
                                  onClick={() => void openCustomizeOrAdd(item)}
                                  className={cn(
                                    "absolute -bottom-2 -right-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-white shadow-md",
                                    orderingDisabled
                                      ? "cursor-not-allowed bg-gray-500"
                                      : "bg-[#f05a28]",
                                  )}
                                  aria-label={`Add ${item.name}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              )}
                              <div className="mt-3 text-center">
                                {qty > 0 ? (
                                  <span
                                    className={cn(
                                      "text-xs font-semibold",
                                      orderingDisabled ? "text-gray-600" : "text-[#f05a28]",
                                    )}
                                  >
                                    Added x{qty}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </section>
                ))
                )}
              </div>
              </>
              )}
              </div>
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
                      {ratingSummary.hasReviews ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-gray-900">
                          <Star className="h-4 w-4 fill-[#f05a28] text-[#f05a28]" />
                          {ratingSummary.avgText}
                          <span className="text-xs font-medium text-gray-500">{ratingSummary.countText}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-gray-500">{ratingSummary.countText}</span>
                      )}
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
                    <p className="mt-1 text-sm text-gray-500">Book a table in advance.</p>
                    <div className="mt-4 space-y-2">
                      <Button
                        className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21] disabled:opacity-60"
                        disabled={bookingDisabled}
                        onClick={() => openReservationPage()}
                      >
                        <CalendarDays className="mr-2 h-4 w-4" />
                        {bookingDisabled ? bookingDisabledLabel : 'Book Table'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "rounded-2xl border p-4 shadow-sm",
                      orderingDisabled ? "border-gray-300 bg-gray-200/80" : "border-gray-100 bg-white",
                    )}
                  >
                    <h4 className={cn("text-sm font-bold", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                      Your order
                    </h4>
                    {orderingDisabled ? (
                      <p className="mt-2 text-sm text-gray-500">Ordering is paused while this restaurant is temporarily closed.</p>
                    ) : null}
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
                                {formatInrPrice(ci.item_total)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 border-t pt-3">
                          <div className="flex items-center justify-between text-sm font-semibold text-gray-900">
                            <span>{restaurantItemCount} items</span>
                            <span>{formatInrPrice(restaurantCartTotal)}</span>
                          </div>
                          <Button
                            className={cn(
                              "mt-3 w-full text-white",
                              orderingDisabled ? "bg-gray-500" : "bg-[#f05a28] hover:bg-[#d94f21]",
                            )}
                            onClick={handleProceedFromMenu}
                            disabled={orderingDisabled}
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
                <Button
                  className="bg-[#f05a28] text-white hover:bg-[#d94f21] disabled:opacity-60"
                  disabled={bookingDisabled}
                  onClick={() => openReservationPage()}
                >
                  <CalendarDays className="mr-1 h-4 w-4" />
                  {bookingDisabled ? 'Closed' : 'Book Table'}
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
              disabled={orderingDisabled}
              className={cn(
                "fixed bottom-16 left-4 right-4 z-50 rounded-2xl px-5 py-4 text-left shadow-xl lg:hidden md:bottom-6 md:left-auto md:right-6 md:w-[380px]",
                orderingDisabled ? "cursor-not-allowed bg-gray-500 opacity-80" : "bg-[#f05a28]",
              )}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-white">{restaurantItemCount} items | {formatInrPrice(totalPrice)}</p>
                <p className="text-sm font-bold text-white">Proceed to Checkout</p>
              </div>
            </motion.button>
          ) : null}
        </AnimatePresence>

       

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
                  <Button variant="outline" disabled={bookingDisabled} onClick={openReservationPage}>
                    Book for Later
                  </Button>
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

      <CartSwitchRestaurantDialog
        open={switchDialogOpen}
        currentRestaurantName={switchDialogCurrentName}
        targetRestaurantName={switchDialogTargetName}
        onConfirm={() => void confirmSwitchRestaurant()}
        onCancel={cancelSwitchRestaurant}
      />
      </PageContainer>

      <ProceedToPayLoginSheet
        open={loginOpen}
        onOpenChange={setLoginOpen}
        title="Log in to save restaurants"
        description="Sign in with email OTP to save this restaurant to your list."
        onAuthenticated={() => {
          if (restaurant?.id) {
            void favoritesApi.check(restaurant.id).then((res) => setLiked(res.data.is_favorited));
          }
        }}
      />
    </AppLayout>
  );
};

export default RestaurantDetail;
