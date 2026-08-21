import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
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
  Loader2,
  AlertTriangle,
} from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { isOrderEligibleBranch } from "@/lib/branchUtils";
import PageContainer from "@/components/layout/PageContainer";
import { publicApi, favoritesApi } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { dealApi } from "@/services/dealService";
import { CustomerOffersSection } from "@/components/offers/CustomerOfferCard";
import RestaurantReviewsSection from "@/components/restaurants/RestaurantReviewsSection";
import type { PublicRestaurantDeal } from "@/types/deal";
import { toApiServiceType, type Offer } from "@/types/offer";
import type { APIMenuItem, AddToCartPayload, CartItemAPI, MenuCategory, RestaurantDetail as RestaurantDetailType } from "@/types/customer";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import {
  formatRestaurantRatingSummary,
  shouldShowRestaurantReviewsSection,
} from "@/lib/restaurantRating";
import { setPendingOffer, clearPendingOffer } from "@/lib/offerNavigation";
import { STALE_DEAL_MESSAGE, validateAndStageDealOffer } from "@/lib/dealOfferApply";
import { expandMenuItemIdsByQuantity, formatOfferApplyError } from "@/lib/offerEligibility";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import type { AddToCartDisplayMeta } from "@/lib/guestCart";
import { MAX_ITEM_QUANTITY } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { resolveRestaurantReserveNavigation } from "@/lib/qrBookingRedirect";
import { getRestaurantOffersPath } from "@/lib/restaurantBranch";
import { useCartContext } from "@/components/cart/CartContext";
import { CartItemThumbnail } from "@/components/cart/CartItemThumbnail";
import CartSwitchRestaurantDialog from "@/components/cart/CartSwitchRestaurantDialog";
import { useCartRestaurantGuard } from "@/hooks/useCartRestaurantGuard";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatComboIncludes } from "@/lib/menuItemCart";
import { formatInrPrice, formatMoneyAmount } from "@/lib/formatMoney";
import { type DishFoodFilter, isVegFoodType } from "@/lib/searchDishFilters";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import RepeatCustomizationSheet from "@/components/menu/RepeatCustomizationSheet";
import { RestaurantMenuCategorySection } from "@/components/menu/RestaurantMenuBrowse";
import {
  RestaurantMenuEmptyState,
  RestaurantMenuListSkeleton,
} from "@/components/menu/RestaurantMenuEmptyState";
import { getRestaurantCartEmptyState } from "@/lib/restaurantMenuEmptyState";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { getTemporaryClosureMessage } from "@/lib/restaurantClosure";
import {
  resolveLastItemCustomization,
  type ResolvedLastCustomization,
} from "@/lib/lastItemCustomization";
import { saveCustomization } from "@/lib/itemCustomizationMemory";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder } from "@/types/order";
const ALL_CATEGORY_ID = "all";

/** Page-local visual tokens — candidate for shared restaurant-detail theme later */
const rdCard =
  "rounded-2xl border border-gray-100/90 bg-white shadow-sm shadow-gray-200/40 transition-all duration-200";
const rdHeroBtn =
  "h-11 w-11 rounded-full border border-white/20 bg-black/30 text-white backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/50 hover:text-white active:scale-95";

const RestaurantDetail = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { id: slug } = useParams();
  const { items, addItem, removeItem, updateQuantity, updateSpecialInstructions, totalItems, totalPrice, restaurantId: cartRestaurantId, cart, setMode, applyOffer, appliedOffer } = useCartContext();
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
  const [branchMissing, setBranchMissing] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageOffers, setPageOffers] = useState<Offer[]>([]);
  const [pageDeals, setPageDeals] = useState<PublicRestaurantDeal[]>([]);
  const [dealApplyError, setDealApplyError] = useState<string | null>(null);
  const [dealApplyLoadingCode, setDealApplyLoadingCode] = useState<string | null>(null);

  const query = new URLSearchParams(routerLocation.search);
  const modeParam = query.get("mode");
  const offerParam = query.get("offer");
  const itemParamRaw = query.get("item");
  const deepLinkItemId = (() => {
    if (!itemParamRaw) return null;
    const parsed = Number(itemParamRaw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  })();
  const currentMode: "delivery" | "dine-in" | "takeaway" | "drive-through" =
    modeParam === "dine-in" || modeParam === "takeaway" || modeParam === "drive-through"
      ? modeParam
      : "delivery";
  const offerServiceType = toApiServiceType(currentMode);
  const offersSectionTitle = "Offers";
  const offersSubtitle =
    currentMode === "dine-in"
      ? "Tap a code to copy · apply at checkout"
      : currentMode === "takeaway"
        ? "Tap a code to copy · apply at checkout"
        : currentMode === "drive-through"
          ? "Tap a code to copy · apply at checkout"
          : "Tap a code to copy · apply at checkout";

  useEffect(() => {
    if (currentMode === "dine-in") setMode("dine_in");
    else if (currentMode === "takeaway") setMode("takeaway");
    else if (currentMode === "drive-through") setMode("drive_through");
    else setMode("delivery");
  }, [currentMode, setMode]);

  useEffect(() => {
    if (!slug) {
      setPageLoading(false);
      setMenuLoading(false);
      return;
    }

    let cancelled = false;
    setPageLoading(true);
    setMenuLoading(false);
    setBranchMissing(false);
    setMenuCategories([]);

    const branchParam = new URLSearchParams(routerLocation.search).get("branch");
    const hasExplicitBranch = branchParam != null && branchParam.trim() !== "";
    const branchIdFromUrl = hasExplicitBranch ? Number(branchParam) : NaN;

    publicApi
      .getPublicRestaurantDetail(slug)
      .then((res) => {
        if (cancelled) return null;
        setRestaurant(res.data);
        const activeBranches = res.data.branches.filter((branch) => isOrderEligibleBranch(branch));

        if (hasExplicitBranch) {
          const matched =
            Number.isFinite(branchIdFromUrl) && branchIdFromUrl > 0
              ? activeBranches.find((branch) => branch.id === branchIdFromUrl)
              : undefined;
          if (!matched) {
            setBranchMissing(true);
            setSelectedBranchId(null);
            setMenuCategories([]);
            return null;
          }
          setSelectedBranchId(matched.id);
          setMenuLoading(true);
          return publicApi.getPublicBranchMenu(matched.id);
        }

        const selectedBranch =
          activeBranches.find((branch) => branch.is_primary) || activeBranches[0];

        if (selectedBranch) {
          setSelectedBranchId(selectedBranch.id);
          setMenuLoading(true);
          return publicApi.getPublicBranchMenu(selectedBranch.id);
        }
        setSelectedBranchId(null);
        setMenuCategories([]);
        return null;
      })
      .then((menuRes) => {
        if (cancelled) return;
        if (menuRes) setMenuCategories(filterMenuCategoriesWithItems(menuRes.data));
      })
      .catch(() => {
        if (cancelled) return;
        setRestaurant(null);
        setMenuCategories([]);
        setSelectedBranchId(null);
        setBranchMissing(false);
      })
      .finally(() => {
        if (cancelled) return;
        setPageLoading(false);
        setMenuLoading(false);
      });

    return () => {
      cancelled = true;
    };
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
    const menuItemIds = cartMatchesRestaurant ? expandMenuItemIdsByQuantity(items) : [];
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
      setTimeout(() => {
        menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 250);
      const qr = query.get("qr");
      if (qr) {
        try {
          const decoded = decodeURIComponent(qr);
          // Prefer real table QR paths: /table/{token}
          const tokenMatch = decoded.match(/\/table\/([A-Za-z0-9_-]+)/i);
          if (tokenMatch?.[1]) {
            navigate(`/table/${tokenMatch[1]}`, { replace: true });
            return;
          }
          const tableMatch =
            decoded.match(/table(?:=|:|\/)\s*(\d+)/i) ||
            decoded.match(/\bT(?:able)?\s*#?\s*(\d+)\b/i);
          if (tableMatch) {
            toast.message(`Table ${tableMatch[1]} detected`, {
              description: "Open the QR on that table to order — it needs the table link, not just the number.",
            });
          }
        } catch {
          // ignore decode errors
        }
      }
    }
  }, [routerLocation.search, navigate]);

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

  const shareRestaurantLink = async (menuItemId?: number) => {
    if (!restaurant?.name) return;

    const url = new URL(window.location.href);
    if (menuItemId) {
      url.searchParams.set("item", String(menuItemId));
    }
    const shareUrl = url.toString();
    const shareData = {
      title: restaurant.name,
      text: menuItemId
        ? `Check out this dish at ${restaurant.name} on ReserveBites`
        : `Check out ${restaurant.name} on ReserveBites`,
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch (err: unknown) {
        const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
        if (name !== "AbortError") {
          toast.error("Could not share. Try copying the link instead.");
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Link copied to clipboard!");
      } catch {
        toast.error("Could not copy link. Please copy the URL manually.");
      }
    }
  };

  const handleShare = () => void shareRestaurantLink();

  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORY_ID);
  const [foodFilter, setFoodFilter] = useState<DishFoodFilter>("all");
  const [menuNavigatorOpen, setMenuNavigatorOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [customizeCartItem, setCustomizeCartItem] = useState<CartItemAPI | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizePrefillFromMemory, setCustomizePrefillFromMemory] = useState(true);
  const [customizeDraftInitial, setCustomizeDraftInitial] = useState<{
    variant_id?: number | null;
    selected_addons?: number[];
    special_instructions?: string;
    quantity?: number;
  } | null>(null);
  const [repeatSheetOpen, setRepeatSheetOpen] = useState(false);
  const [repeatLastCustomization, setRepeatLastCustomization] =
    useState<ResolvedLastCustomization | null>(null);
  const [recentOrders, setRecentOrders] = useState<TakeawayOrder[]>([]);
  const [highlightedItemId, setHighlightedItemId] = useState<number | null>(null);

  const menuTopRef = useRef<HTMLDivElement | null>(null);
  const categorySectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const menuItemRefs = useRef<Record<number, HTMLElement | null>>({});
  const deepLinkHandledRef = useRef<number | null>(null);

  const flatMenu = useMemo(() => menuCategories.flatMap((c) => c.items), [menuCategories]);

  const cartEmptyState = useMemo(
    () => getRestaurantCartEmptyState(flatMenu.length, menuLoading),
    [flatMenu.length, menuLoading],
  );

  useEffect(() => {
    if (!isAuthenticated || !selectedBranchId) {
      setRecentOrders([]);
      return;
    }

    let cancelled = false;
    void ordersApi
      .myOrders({ page_size: 40 })
      .then((response) => {
        if (!cancelled) setRecentOrders(response.results ?? []);
      })
      .catch(() => {
        if (!cancelled) setRecentOrders([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, selectedBranchId]);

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

  // Deep-link from dish carousel / search: scroll to ?item=, highlight, open add/customize popup.
  useEffect(() => {
    if (!deepLinkItemId || menuLoading || pageLoading || menuCategories.length === 0) return;
    if (deepLinkHandledRef.current === deepLinkItemId) return;

    const parentCategory = menuCategories.find((category) =>
      category.items.some((item) => item.id === deepLinkItemId),
    );
    if (!parentCategory) return;

    const targetItem = parentCategory.items.find((item) => item.id === deepLinkItemId);
    if (!targetItem) return;

    deepLinkHandledRef.current = deepLinkItemId;
    setFoodFilter("all");
    setActiveCategory(String(parentCategory.id));
    setHighlightedItemId(deepLinkItemId);
    setCustomizeItem(targetItem);
    setCustomizeOpen(true);

    const timer = window.setTimeout(() => {
      const el = menuItemRefs.current[deepLinkItemId];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 320);

    const clearHighlight = window.setTimeout(() => {
      setHighlightedItemId((current) => (current === deepLinkItemId ? null : current));
    }, 4500);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearHighlight);
    };
  }, [deepLinkItemId, menuCategories, menuLoading, pageLoading]);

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

  const activeBranches = useMemo(
    () => (restaurant?.branches ?? []).filter((branch) => isOrderEligibleBranch(branch)),
    [restaurant?.branches],
  );

  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? null,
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
  const avgCostForTwo =
    restaurant?.avg_cost_for_two != null && Number(restaurant.avg_cost_for_two) > 0
      ? Number(restaurant.avg_cost_for_two)
      : null;
  /** Never show bare ₹ / ₹₹ placeholders — only a real cost-for-two amount. */
  const costLabel =
    avgCostForTwo != null ? `₹${avgCostForTwo.toLocaleString("en-IN")} for two` : null;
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
        toast.error(
          formatOfferApplyError(result.error, "This offer doesn't apply to your current cart"),
        );
      }
      return;
    }

    setPendingOffer({ code: offer.code, restaurantId: restaurant.id });
    toast.success(`Code ${offer.code} saved — add items to your cart to apply`);
    menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const offersSeeAllPath =
    restaurantSlug && selectedBranchId
      ? getRestaurantOffersPath(restaurantSlug, selectedBranchId, { mode: currentMode })
      : undefined;

  const offerSectionProps = {
    offers: pageOffers,
    title: offersSectionTitle,
    selectedCode: cartRestaurantId === restaurant?.id ? appliedOffer?.code : undefined,
    showApply: !orderingDisabled,
    onApply: (offer: Offer) => void handleApplyOffer(offer),
    layout: "carousel" as const,
    seeAllTo: offersSeeAllPath,
  };

  /** Deals that already map to a listed promo code — avoid showing the same offer twice. */
  const uniquePageDeals = useMemo(() => {
    const offerCodes = new Set(
      pageOffers.map((offer) => offer.code.trim().toUpperCase()).filter(Boolean),
    );
    return pageDeals.filter((deal) => {
      const linked = deal.linked_offer_code?.trim().toUpperCase();
      if (!linked) return true;
      return !offerCodes.has(linked);
    });
  }, [pageDeals, pageOffers]);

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
    if (customizeCartItem) {
      await removeItem(customizeCartItem.id);
      setCustomizeCartItem(null);
    }
    await addToCart(payload, customizeItem, customizeItem.name);
    saveCustomization(payload.menu_item_id, {
      variant_id: payload.variant_id ?? null,
      selected_addons: payload.selected_addons ?? [],
      special_instructions: payload.special_instructions ?? "",
    });
  };

  const openCustomizeSheet = (
    item: APIMenuItem,
    options?: {
      initial?: typeof customizeDraftInitial;
      prefillFromMemory?: boolean;
    },
  ) => {
    setCustomizeCartItem(null);
    setCustomizeDraftInitial(options?.initial ?? null);
    setCustomizePrefillFromMemory(options?.prefillFromMemory ?? true);
    setCustomizeItem(item);
    setCustomizeOpen(true);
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
      const last = resolveLastItemCustomization(item, selectedBranchId, recentOrders);
      if (last) {
        setCustomizeItem(item);
        setRepeatLastCustomization(last);
        setRepeatSheetOpen(true);
        return;
      }
    }

    openCustomizeSheet(item);
  };

  const openCartLineCustomize = (cartItem: CartItemAPI) => {
    if (orderingDisabled) {
      toast.error(closureMessage ?? "This restaurant is temporarily closed.");
      return;
    }
    const menuItem = flatMenu.find((item) => item.id === cartItem.menu_item);
    if (!menuItem) {
      toast.error("Menu item not found");
      return;
    }
    setCustomizeCartItem(cartItem);
    setCustomizeItem(menuItem);
    setCustomizeOpen(true);
  };

  const handleDecreaseItem = async (menuItemId: number) => {
    const line = [...items].reverse().find((ci) => ci.menu_item === menuItemId);
    if (!line) return;
    await updateQuantity(line.id, line.quantity - 1);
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

  if (branchMissing) {
    return (
      <AppLayout>
        <PageContainer className="py-20 text-center">
          <p className="mb-2 text-lg font-semibold text-slate-900">Branch not found</p>
          <p className="text-muted-foreground mb-4">
            This branch is not available for {restaurant.name}.
          </p>
          <Link to="/restaurants">
            <Button variant="outline">Browse restaurants</Button>
          </Link>
        </PageContainer>
      </AppLayout>
    );
  }

  if (!selectedBranchId) {
    return (
      <AppLayout>
        <PageContainer className="py-20 text-center">
          <p className="text-muted-foreground mb-4">
            No active branch is available for {restaurant.name}.
          </p>
          <Link to="/restaurants">
            <Button variant="outline">Browse restaurants</Button>
          </Link>
        </PageContainer>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageContainer className="bg-gradient-to-b from-orange-50/30 via-white to-white py-4 sm:py-6">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
          <div className="relative -mx-4 mb-5 overflow-hidden sm:mx-0 sm:mb-6 sm:rounded-3xl">
            <div className="relative h-[min(58vw,300px)] sm:h-80 lg:h-[22rem]">
              <img src={restaurantImage} alt={restaurant.name} className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-transparent to-transparent" />

              <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 sm:p-4">
                <ModeNavLink to={backPath}>
                  <Button variant="ghost" size="icon" className={rdHeroBtn}>
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                </ModeNavLink>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={rdHeroBtn}
                    onClick={() => void handleShare()}
                    aria-label="Share restaurant"
                  >
                    <Share2 className="h-5 w-5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(rdHeroBtn, liked && "border-orange-300/60 bg-orange-500/35")}
                    onClick={() => void handleFavoriteToggle()}
                    disabled={favoriteLoading}
                  >
                    <Heart className={cn("h-5 w-5", liked ? "fill-white text-white" : "")} />
                  </Button>
                </div>
              </div>

              {isTemporarilyClosed ? (
                <Badge className="absolute left-3 top-14 border-0 bg-amber-600 text-white shadow-lg sm:left-4 sm:top-16">
                  Temporarily closed
                </Badge>
              ) : isOpenNow === false ? (
                <Badge className="absolute left-3 top-14 border-0 bg-gray-900/85 text-white shadow-lg sm:left-4 sm:top-16">
                  Closed
                </Badge>
              ) : null}

              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-200/90 sm:text-xs">
                  ReserveBites
                </p>
                <h1 className="font-heading mt-1 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
                  {restaurant.name}
                </h1>
                {restaurantCuisine.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {restaurantCuisine.slice(0, 5).map((cuisine) => (
                      <span
                        key={cuisine}
                        className="rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm sm:text-xs"
                      >
                        {cuisine}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-white/90 sm:text-sm">
                  {ratingSummary.hasReviews ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-sm">
                      <Star className="h-3.5 w-3.5 fill-[#f05a28] text-[#f05a28]" />
                      <span className="font-bold text-white">{ratingSummary.avgText}</span>
                      <span className="text-white/75">{ratingSummary.countText}</span>
                    </span>
                  ) : (
                    <span className="text-white/75">{ratingSummary.countText}</span>
                  )}
                  {locationLabel ? (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{locationLabel}</span>
                    </span>
                  ) : null}
                  {currentMode !== "dine-in" ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      {deliveryTimeLabel}
                    </span>
                  ) : null}
                  {costLabel ? <span className="font-semibold text-white">{costLabel}</span> : null}
                </div>
              </div>
            </div>
          </div>

          <div className="mb-6 space-y-4">
            {selectedBranch ? (
              <p className="px-0.5 text-sm text-gray-600">
                Ordering from{" "}
                <span className="font-semibold text-gray-900">{selectedBranch.name}</span>
                {restaurantCuisine.length > 0 ? (
                  <span className="text-gray-400"> · {restaurantCuisine.slice(0, 3).join(", ")}</span>
                ) : null}
              </p>
            ) : null}

          {closureMessage ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white px-4 py-3 text-sm text-amber-950 shadow-sm">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Temporarily closed for orders</p>
                <p className="mt-0.5 text-amber-900">{closureMessage.replace(/^Temporarily closed ·\s*/, "")}</p>
                <p className="mt-1 text-xs text-amber-800">You can browse the menu, but adding items and checkout are disabled until the restaurant reopens.</p>
              </div>
            </div>
          ) : null}

          {uniquePageDeals.length > 0 ? (
            <div className={cn(rdCard, "overflow-hidden border-emerald-100/80 bg-gradient-to-br from-emerald-50/70 via-white to-white p-3 sm:p-4")}>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Deals for you</p>
              {dealApplyError ? (
                <p className="mt-2 text-sm font-medium text-red-600" role="alert">
                  {dealApplyError}
                </p>
              ) : null}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {uniquePageDeals.map((deal) => (
                  <div
                    key={deal.id}
                    className="flex min-h-11 flex-wrap items-center gap-2 rounded-xl border border-emerald-200/80 bg-white/90 px-3 py-2 shadow-sm transition-all duration-200 hover:border-emerald-300 hover:shadow-md"
                  >
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                      {deal.badge_text}
                    </span>
                    <span className="text-sm font-semibold text-emerald-800">
                      {deal.discount_type === "PERCENTAGE"
                        ? `${Number(deal.discount_value)}% off`
                        : `₹${Number(deal.discount_value)} off`}
                    </span>
                    {deal.linked_offer_code ? (
                      <button
                        type="button"
                        disabled={dealApplyLoadingCode === deal.linked_offer_code}
                        onClick={() => void handleApplyDealOffer(deal.linked_offer_code!)}
                        className="ml-auto min-h-9 rounded-full bg-[#f05a28] px-3 py-1.5 text-xs font-bold text-white shadow-sm shadow-orange-500/20 transition-all duration-200 hover:bg-[#d94f21] active:scale-95 disabled:opacity-60"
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
          </div>

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] lg:items-start lg:gap-8 xl:gap-10">
            <div className="min-w-0">
          {currentMode === "dine-in" ? (
            <div className="space-y-6 pb-28 lg:pb-8">
              <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
                <h2 className="mb-1 text-base font-bold text-gray-900">Quick actions</h2>
                <p className="mb-4 text-sm text-gray-500">Reserve your table for dine-in.</p>
                <Button
                  className="h-12 w-full gap-2 rounded-xl bg-[#f05a28] text-sm font-semibold text-white shadow-sm shadow-orange-500/25 hover:bg-[#d94f21] disabled:opacity-60 sm:h-11 sm:max-w-sm"
                  disabled={bookingDisabled}
                  onClick={() => openReservationPage()}
                >
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  {bookingDisabled ? bookingDisabledLabel : "Book Table"}
                </Button>
              </section>

              <CustomerOffersSection {...offerSectionProps} subtitle={offersSubtitle} />

              <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="border-b border-gray-100 px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-heading text-lg font-bold text-gray-900">Menu</h3>
                      <p className="mt-0.5 text-sm text-gray-500">
                        Browse only — book a table or order with staff for dine-in
                      </p>
                    </div>
                    {restaurantCuisine.length > 0 ? (
                      <p className="max-w-[14rem] text-right text-[11px] leading-snug text-gray-400">
                        {restaurantCuisine.slice(0, 4).join(" · ")}
                      </p>
                    ) : null}
                  </div>

                  {!menuLoading && flatMenu.length > 0 ? (
                    <div
                      className="mt-4 inline-flex w-full max-w-md rounded-full bg-gray-100 p-1"
                      role="group"
                      aria-label="Diet filter"
                    >
                      {(
                        [
                          { id: "all" as const, label: "All", tone: null },
                          { id: "veg" as const, label: "Veg", tone: "bg-green-600" },
                          { id: "non_veg" as const, label: "Non-veg", tone: "bg-red-600" },
                        ] as const
                      ).map((option) => {
                        const active = foodFilter === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => handleFoodFilterChange(option.id)}
                            className={cn(
                              "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all sm:text-sm",
                              active
                                ? "bg-white text-gray-900 shadow-sm ring-1 ring-black/5"
                                : "text-gray-500 hover:text-gray-800",
                            )}
                          >
                            {option.tone ? (
                              <span
                                className={cn(
                                  "inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border bg-white",
                                  option.id === "veg" ? "border-green-600" : "border-red-600",
                                )}
                                aria-hidden
                              >
                                <span className={cn("h-1.5 w-1.5 rounded-full", option.tone)} />
                              </span>
                            ) : null}
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {menuLoading ? (
                  <div className="px-4 py-5 sm:px-5">
                    <RestaurantMenuListSkeleton rows={3} />
                  </div>
                ) : groupedMenu.length === 0 ? (
                  <div className="px-4 py-5 sm:px-5">
                    <RestaurantMenuEmptyState
                      flatMenuCount={flatMenu.length}
                      foodFilter={foodFilter}
                      onResetFilter={() => handleFoodFilterChange("all")}
                    />
                  </div>
                ) : (
                  <>
                    <div className="sticky top-[7.25rem] z-10 border-b border-gray-100 bg-white/95 px-3 py-2 backdrop-blur supports-[backdrop-filter]:bg-white/90 md:top-[4.5rem]">
                      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 scrollbar-hide">
                        {groupedMenu.map((group) => {
                          const active =
                            activeCategory === group.id ||
                            (activeCategory === ALL_CATEGORY_ID && group.id === groupedMenu[0]?.id);
                          return (
                            <button
                              key={group.id}
                              type="button"
                              onClick={() => scrollToCategory(group.id)}
                              className={cn(
                                "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all",
                                active
                                  ? "bg-[#f05a28] text-white shadow-md shadow-orange-500/25"
                                  : "bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-orange-50 hover:text-gray-900",
                              )}
                            >
                              {group.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-8 px-4 py-5 sm:px-5">
                      {groupedMenu.map((group) => (
                        <RestaurantMenuCategorySection
                          key={group.id}
                          group={group}
                          sectionRef={(el) => {
                            categorySectionRefs.current[group.id] = el;
                          }}
                          quantityByItem={{}}
                          browseOnly
                          getDisplayPrice={getDisplayPrice}
                          onAddItem={() => undefined}
                          onDecreaseItem={() => undefined}
                          onOpenDetail={(item) => {
                            setCustomizeCartItem(null);
                            setCustomizeItem(item);
                            setCustomizeOpen(true);
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </section>

              <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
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
                ) : selectedBranch?.address_line1 || selectedBranch?.address || locationLabel ? (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      selectedBranch?.address_line1 ||
                        selectedBranch?.address ||
                        locationLabel ||
                        restaurant.name,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs text-[#f05a28] hover:underline"
                  >
                    View on Maps
                  </a>
                ) : null}
              </section>

              {shouldShowRestaurantReviewsSection(restaurant?.review_count, pageLoading) ? (
                <RestaurantReviewsSection
                  restaurantId={restaurant!.id}
                  restaurantName={restaurant!.name}
                  branchId={selectedBranchId}
                  avgRating={restaurant!.avg_rating}
                  reviewCount={restaurant!.review_count}
                  hideWhenEmpty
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

              <div
                className={cn(
                  orderingDisabled && "rounded-2xl border border-gray-300 bg-gray-100 p-4 md:p-5",
                )}
              >
              <div ref={menuTopRef} className="mb-4 scroll-mt-36 px-1">
                <h2 className={cn("font-heading text-xl font-bold tracking-tight sm:text-2xl", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                  Menu
                </h2>
                <p className={cn("mt-1 text-sm", orderingDisabled ? "text-gray-500" : "text-gray-500")}>
                  {orderingDisabled
                    ? "Browse only — ordering is paused until the restaurant reopens"
                    : "Pick a diet filter, then browse by category"}
                </p>
              </div>

              {menuLoading ? (
                <RestaurantMenuListSkeleton />
              ) : (
              <>

              {!menuLoading && flatMenu.length > 0 ? (
              <div
                className={cn(
                  "sticky top-[7.25rem] z-10 mb-6 space-y-3 rounded-2xl border px-3 py-3 scrollbar-hide md:top-[4.5rem]",
                  orderingDisabled
                    ? "border-gray-300 bg-gray-100"
                    : "border-gray-100 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90",
                )}
              >
                <div
                  className={cn(
                    "inline-flex w-full max-w-md rounded-full p-1",
                    orderingDisabled ? "bg-gray-200/80" : "bg-gray-100",
                  )}
                  role="group"
                  aria-label="Diet filter"
                >
                  {(
                    [
                      { id: "all" as const, label: "All", tone: null },
                      { id: "veg" as const, label: "Veg", tone: "bg-green-600" },
                      { id: "non_veg" as const, label: "Non-veg", tone: "bg-red-600" },
                    ] as const
                  ).map((option) => {
                    const active = foodFilter === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleFoodFilterChange(option.id)}
                        className={cn(
                          "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all duration-200 sm:text-sm",
                          active
                            ? orderingDisabled
                              ? "bg-gray-700 text-white shadow-sm"
                              : "bg-white text-gray-900 shadow-sm ring-1 ring-black/5"
                            : "text-gray-500 hover:text-gray-800",
                        )}
                      >
                        {option.tone ? (
                          <span
                            className={cn(
                              "inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border bg-white",
                              option.id === "veg" ? "border-green-600" : "border-red-600",
                            )}
                            aria-hidden
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", option.tone)} />
                          </span>
                        ) : null}
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                {groupedMenu.length > 0 ? (
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 scrollbar-hide">
                  {menuTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => scrollToCategory(tab.id)}
                      className={cn(
                        "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all duration-200",
                        orderingDisabled
                          ? activeCategory === tab.id
                            ? "bg-gray-700 text-white shadow-sm"
                            : "bg-gray-200/80 text-gray-600 hover:bg-gray-300"
                          : activeCategory === tab.id
                            ? "bg-[#f05a28] text-white shadow-md shadow-orange-500/25"
                            : "bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-orange-50 hover:text-gray-900",
                      )}
                    >
                      {tab.name}
                    </button>
                  ))}
                </div>
                ) : null}
              </div>
              ) : null}

              <div className="mb-36 space-y-8">
                {groupedMenu.length === 0 ? (
                  <RestaurantMenuEmptyState
                    flatMenuCount={flatMenu.length}
                    foodFilter={foodFilter}
                    onResetFilter={() => handleFoodFilterChange("all")}
                  />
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
                      <h3 className={cn("font-heading text-lg font-bold tracking-tight sm:text-xl", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                        {group.name}
                      </h3>
                      <p className={cn("mt-0.5 text-xs font-medium", orderingDisabled ? "text-gray-500" : "text-gray-500")}>
                        {group.items.length} items
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-2">
                      {group.items.map((item) => {
                        const qty = quantityByItem[item.id] || 0;
                        const isHighlighted = highlightedItemId === item.id;
                        return (
                          <div
                            key={item.id}
                            ref={(el) => {
                              menuItemRefs.current[item.id] = el;
                            }}
                          >
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            role="button"
                            tabIndex={orderingDisabled ? -1 : 0}
                            onClick={() => {
                              if (!orderingDisabled) void openCustomizeOrAdd(item);
                            }}
                            onKeyDown={(event) => {
                              if (orderingDisabled) return;
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                void openCustomizeOrAdd(item);
                              }
                            }}
                            className={cn(
                              "group flex cursor-pointer items-start gap-3 rounded-2xl border p-4 shadow-sm transition-all duration-200 sm:gap-4 sm:p-5",
                              orderingDisabled
                                ? "cursor-not-allowed border-gray-300 bg-gray-200/80"
                                : isHighlighted
                                  ? "border-[#f05a28] bg-[#fff7f4] shadow-md ring-2 ring-[#f05a28]/30"
                                  : "border-gray-100/90 bg-white hover:border-orange-100 hover:shadow-md hover:shadow-orange-500/5",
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
                              <p className={cn("mt-2 text-base font-bold tracking-tight sm:mt-3 sm:text-lg", orderingDisabled ? "text-gray-600" : "text-[#f05a28]")}>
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

                            <div className="relative w-24 shrink-0 sm:w-28">
                              <img
                                src={getMenuItemImage(item.image)}
                                alt={item.name}
                                className={cn(
                                  "h-24 w-24 rounded-xl object-cover ring-1 ring-black/5 transition-transform duration-200 group-hover:scale-[1.02] sm:h-28 sm:w-28",
                                  orderingDisabled && "opacity-55 grayscale",
                                )}
                              />
                              {qty > 0 ? (
                                <div
                                  className={cn(
                                    "absolute -bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border px-1 py-0.5 shadow-md",
                                    orderingDisabled ? "border-gray-300 bg-gray-300/95" : "border-orange-100 bg-white/95",
                                  )}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    className="inline-flex h-11 w-9 items-center justify-center"
                                    onClick={() => void handleDecreaseItem(item.id)}
                                  >
                                    <Minus className={cn("h-4 w-4", orderingDisabled ? "text-gray-600" : "text-[#f05a28]")} />
                                  </button>
                                  <span
                                    className={cn(
                                      "min-w-[1.25rem] text-center text-sm font-bold",
                                      orderingDisabled ? "text-gray-600" : "text-[#f05a28]",
                                    )}
                                  >
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={orderingDisabled}
                                    onClick={() => void openCustomizeOrAdd(item)}
                                    className={cn(
                                      "inline-flex h-11 w-9 items-center justify-center",
                                      orderingDisabled && "cursor-not-allowed opacity-50",
                                    )}
                                  >
                                    <Plus className={cn("h-4 w-4", orderingDisabled ? "text-gray-500" : "text-[#f05a28]")} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={orderingDisabled}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    void openCustomizeOrAdd(item);
                                  }}
                                  className={cn(
                                    "absolute -bottom-2 -right-1 inline-flex h-11 w-11 items-center justify-center rounded-full text-white shadow-lg transition-all duration-200",
                                    orderingDisabled
                                      ? "cursor-not-allowed bg-gray-500"
                                      : "bg-[#f05a28] hover:bg-[#d94f21] hover:shadow-orange-500/40 active:scale-95",
                                  )}
                                  aria-label={`Add ${item.name}`}
                                >
                                  <Plus className="h-5 w-5" />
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
                          </div>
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

              {shouldShowRestaurantReviewsSection(restaurant?.review_count, pageLoading) ? (
                <div className="mt-8 mb-6">
                  <RestaurantReviewsSection
                    restaurantId={restaurant!.id}
                    restaurantName={restaurant!.name}
                    branchId={selectedBranchId}
                    avgRating={restaurant!.avg_rating}
                    reviewCount={restaurant!.review_count}
                    hideWhenEmpty
                  />
                </div>
              ) : null}
            </>
          )}
            </div>

            <aside className="hidden lg:sticky lg:top-24 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:block">
              <div className="space-y-4">
                {currentMode === "dine-in" ? (
                  <div className={cn(rdCard, "p-5 shadow-md")}>
                    <h4 className="font-heading text-sm font-bold text-gray-900">Dine-in</h4>
                    <p className="mt-1 text-sm text-gray-500">Book a table in advance.</p>
                    <div className="mt-4">
                      <Button
                        className="h-11 w-full gap-2 rounded-xl bg-[#f05a28] font-semibold text-white shadow-sm shadow-orange-500/20 hover:bg-[#d94f21] disabled:opacity-60"
                        disabled={bookingDisabled}
                        onClick={() => openReservationPage()}
                      >
                        <CalendarDays className="h-4 w-4" />
                        {bookingDisabled ? bookingDisabledLabel : "Book Table"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "overflow-hidden rounded-2xl border shadow-lg shadow-gray-200/50 ring-1 ring-black/[0.03]",
                      orderingDisabled ? "border-gray-300 bg-gray-200/80" : "border-gray-100/80 bg-white",
                    )}
                  >
                    <div
                      className={cn(
                        "border-b px-5 py-3",
                        orderingDisabled
                          ? "border-gray-300 bg-gray-100"
                          : "border-orange-100 bg-gradient-to-r from-orange-50 to-white",
                      )}
                    >
                      <h4 className={cn("font-heading text-sm font-bold", orderingDisabled ? "text-gray-600" : "text-gray-900")}>
                        Your order
                      </h4>
                      {selectedBranch ? (
                        <p className="mt-0.5 truncate text-xs text-gray-500">{selectedBranch.name}</p>
                      ) : null}
                    </div>
                    <div className="p-5">
                    {orderingDisabled ? (
                      <p className="text-sm text-gray-500">Ordering is paused while this restaurant is temporarily closed.</p>
                    ) : null}
                    {restaurantCartItems.length === 0 ? (
                      cartEmptyState.status === "loading" ? (
                        <p className="text-sm text-gray-400" aria-live="polite">
                          Loading menu…
                        </p>
                      ) : (
                        <p className="text-sm text-gray-500">{cartEmptyState.message}</p>
                      )
                    ) : (
                      <>
                        <ul className="max-h-72 space-y-4 overflow-y-auto">
                          {restaurantCartItems.map((ci) => (
                            <li key={ci.id} className="space-y-2 text-sm">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  disabled={orderingDisabled}
                                  onClick={() => openCartLineCustomize(ci)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <CartItemThumbnail
                                    image={
                                      ci.menu_item_image ||
                                      flatMenu.find((item) => item.id === ci.menu_item)?.image
                                    }
                                    name={ci.menu_item_name}
                                    size="sm"
                                    className="rounded-xl ring-1 ring-black/5"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold text-gray-900">{ci.menu_item_name}</p>
                                    {ci.variant_name ? (
                                      <p className="truncate text-[11px] text-gray-500">{ci.variant_name}</p>
                                    ) : null}
                                    {ci.addon_labels?.length ? (
                                      <p className="truncate text-[11px] text-gray-500">
                                        {ci.addon_labels.join(", ")}
                                      </p>
                                    ) : null}
                                  </div>
                                </button>
                                <div className="flex shrink-0 flex-col items-end gap-2">
                                  <span className="font-bold text-gray-900">
                                    ₹{formatMoneyAmount(ci.item_total)}
                                  </span>
                                  <div
                                    className={cn(
                                      "flex items-center gap-1 rounded-full border px-1 py-0.5 shadow-sm",
                                      orderingDisabled
                                        ? "border-gray-300 bg-gray-100"
                                        : "border-orange-100 bg-white",
                                    )}
                                  >
                                    <button
                                      type="button"
                                      disabled={orderingDisabled}
                                      className="inline-flex h-8 w-8 items-center justify-center disabled:opacity-50"
                                      aria-label="Decrease quantity"
                                      onClick={() => void updateQuantity(ci.id, ci.quantity - 1)}
                                    >
                                      <Minus
                                        className={cn(
                                          "h-3.5 w-3.5",
                                          orderingDisabled ? "text-gray-500" : "text-[#f05a28]",
                                        )}
                                      />
                                    </button>
                                    <span
                                      className={cn(
                                        "min-w-[1.25rem] text-center text-sm font-bold tabular-nums",
                                        orderingDisabled ? "text-gray-600" : "text-[#f05a28]",
                                      )}
                                    >
                                      {ci.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={orderingDisabled || ci.quantity >= MAX_ITEM_QUANTITY}
                                      className="inline-flex h-8 w-8 items-center justify-center disabled:opacity-50"
                                      aria-label="Increase quantity"
                                      onClick={() => void updateQuantity(ci.id, ci.quantity + 1)}
                                    >
                                      <Plus
                                        className={cn(
                                          "h-3.5 w-3.5",
                                          orderingDisabled ? "text-gray-500" : "text-[#f05a28]",
                                        )}
                                      />
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <Textarea
                                rows={2}
                                className="min-h-[2.5rem] resize-none text-xs"
                                placeholder="Special instructions (e.g. less spicy)"
                                defaultValue={ci.special_instructions || ""}
                                key={`${ci.id}-${ci.special_instructions || ""}`}
                                onBlur={(event) => {
                                  const next = event.target.value.trim();
                                  const prev = (ci.special_instructions || "").trim();
                                  if (next === prev) return;
                                  void updateSpecialInstructions(ci.id, next).catch(() => {
                                    toast.error("Could not save instructions");
                                  });
                                }}
                              />
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 border-t border-gray-100 pt-4">
                          <div className="flex items-center justify-between text-sm font-semibold text-gray-900">
                            <span>{restaurantItemCount} items</span>
                            <span className="text-base font-bold text-[#f05a28]">
                              ₹{formatMoneyAmount(restaurantCartTotal)}
                            </span>
                          </div>
                          <Button
                            className={cn(
                              "mt-3 h-11 w-full rounded-xl text-white shadow-sm shadow-orange-500/20",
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
              className="fixed bottom-16 left-4 right-4 z-50 rounded-2xl border bg-white p-3 shadow-xl lg:hidden md:bottom-6 md:left-auto md:right-6 md:w-[440px]"
            >
              <Button
                className="h-12 w-full gap-2 rounded-xl bg-[#f05a28] font-semibold text-white hover:bg-[#d94f21] disabled:opacity-60"
                disabled={bookingDisabled}
                onClick={() => openReservationPage()}
              >
                <CalendarDays className="h-4 w-4 shrink-0" />
                {bookingDisabled ? "Closed" : "Book Table"}
              </Button>
            </motion.div>
          ) : restaurantItemCount > 0 ? (
            <motion.div
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-[70] rounded-2xl border border-orange-100 bg-white p-3 shadow-2xl shadow-orange-900/20 lg:hidden sm:left-auto sm:right-6 sm:w-[420px] md:bottom-6"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    {restaurantItemCount} item{restaurantItemCount === 1 ? "" : "s"}
                  </p>
                  <p className="text-lg font-bold text-gray-900">
                    {formatInrPrice(restaurantCartTotal || totalPrice)}
                  </p>
                </div>
                <Button
                  className={cn(
                    "h-11 flex-1 rounded-xl text-white shadow-sm shadow-orange-500/20",
                    orderingDisabled ? "bg-gray-500" : "bg-[#f05a28] hover:bg-[#d94f21]",
                  )}
                  onClick={handleProceedFromMenu}
                  disabled={orderingDisabled}
                >
                  {currentMode === "drive-through" ? "Continue" : "Proceed to Checkout"}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {groupedMenu.length > 0 ? (
  <div className={cn(
    "fixed right-4 z-50 flex flex-col items-end lg:right-8",
    currentMode === "dine-in"
      ? "bottom-36 lg:bottom-8"
      : restaurantItemCount > 0
        ? "bottom-44 lg:bottom-8"
        : "bottom-32 lg:bottom-8",
  )}>
    {menuNavigatorOpen && (
      <div className="mb-3 w-[min(100vw-1.5rem,16rem)] rounded-2xl border border-white/10 bg-[#070b12]/95 p-1 text-white shadow-2xl backdrop-blur-md sm:mb-4">
        <div className="max-h-[50vh] overflow-y-auto px-2 py-2">
          <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">Jump to category</p>
          <div className="space-y-0.5">
            {groupedMenu.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => scrollToCategory(group.id)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-all duration-200",
                  activeCategory === group.id
                    ? "bg-[#f05a28] text-white shadow-sm"
                    : "text-white/90 hover:bg-white/10 active:scale-[0.98]",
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
      className="flex h-14 w-14 flex-col items-center justify-center rounded-full bg-gray-900 text-white shadow-xl shadow-gray-900/30 transition-all duration-200 hover:scale-105 hover:bg-gray-800 active:scale-95 sm:h-16 sm:w-16"
      aria-label="Open menu categories"
    >
      <UtensilsCrossed className="h-5 w-5" />
      <span className="mt-0.5 text-[9px] font-bold tracking-widest">MENU</span>
    </button>
  </div>
) : null}
      {customizeItem && repeatLastCustomization && selectedBranchId ? (
        <RepeatCustomizationSheet
          item={customizeItem}
          open={repeatSheetOpen}
          onOpenChange={(open) => {
            setRepeatSheetOpen(open);
            if (!open) setRepeatLastCustomization(null);
          }}
          lastCustomization={repeatLastCustomization}
          branchId={selectedBranchId}
          serviceType={cartServiceType}
          onConfirm={handleConfirmCustomize}
          onEdit={() => {
            setRepeatSheetOpen(false);
            openCustomizeSheet(customizeItem, {
              initial: {
                variant_id: repeatLastCustomization.variant_id,
                selected_addons: repeatLastCustomization.selected_addons,
                special_instructions: repeatLastCustomization.special_instructions,
                quantity: repeatLastCustomization.quantity,
              },
              prefillFromMemory: true,
            });
          }}
          onAddNew={() => {
            setRepeatSheetOpen(false);
            openCustomizeSheet(customizeItem, { prefillFromMemory: false });
          }}
        />
      ) : null}

      <MenuItemCustomizeSheet
        item={customizeItem}
        open={customizeOpen}
        onOpenChange={(open) => {
          setCustomizeOpen(open);
          if (!open) {
            setCustomizeCartItem(null);
            setCustomizeDraftInitial(null);
            setCustomizePrefillFromMemory(true);
          }
        }}
        branchId={selectedBranchId}
        serviceType={cartServiceType}
        browseOnly={currentMode === "dine-in"}
        onBrowseAction={
          currentMode === "dine-in" && !bookingDisabled
            ? () => openReservationPage()
            : undefined
        }
        browseActionLabel="Book Table"
        prefillFromMemory={customizePrefillFromMemory}
        initialValues={
          customizeCartItem
            ? {
                variant_id: customizeCartItem.variant,
                selected_addons: customizeCartItem.selected_addons ?? [],
                special_instructions: customizeCartItem.special_instructions || "",
                quantity: customizeCartItem.quantity,
              }
            : customizeDraftInitial ?? undefined
        }
        confirmLabel={customizeCartItem ? "Update item" : undefined}
        showFavoriteActions={currentMode !== "dine-in"}
        isFavorited={liked}
        favoriteLoading={favoriteLoading}
        onFavoriteToggle={() => void handleFavoriteToggle()}
        onShare={() => void shareRestaurantLink(customizeItem?.id)}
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
