import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Loader2, UtensilsCrossed } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { isOrderEligibleBranch } from "@/lib/branchUtils";
import PageContainer from "@/components/layout/PageContainer";
import { publicApi, favoritesApi } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { dealApi } from "@/services/dealService";
import { RestaurantDetailLayout } from "@/components/restaurant-detail/RestaurantDetailLayout";
import { RD_PAGE_BG, RECOMMENDED_CATEGORY_ID } from "@/components/restaurant-detail/restaurantDetailTheme";
import { getRecommendedMenuItems } from "@/components/restaurant-detail/restaurantDetailUtils";
import { useLocation2 } from "@/components/location/LocationContext";
import type { PublicRestaurantDeal } from "@/types/deal";
import { toApiServiceType, type Offer } from "@/types/offer";
import type { APIMenuItem, AddToCartPayload, CartItemAPI, MenuCategory, RestaurantDetail as RestaurantDetailType } from "@/types/customer";
import { shouldShowRestaurantReviewsSection } from "@/lib/restaurantRating";
import { setPendingOffer, clearPendingOffer } from "@/lib/offerNavigation";
import { STALE_DEAL_MESSAGE, validateAndStageDealOffer } from "@/lib/dealOfferApply";
import { expandMenuItemIdsByQuantity, formatOfferApplyError } from "@/lib/offerEligibility";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import type { AddToCartDisplayMeta } from "@/lib/guestCart";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { resolveRestaurantReserveNavigation } from "@/lib/qrBookingRedirect";
import { getRestaurantOffersPath } from "@/lib/restaurantBranch";
import { useCartContext } from "@/components/cart/CartContext";
import CartSwitchRestaurantDialog from "@/components/cart/CartSwitchRestaurantDialog";
import { useCartRestaurantGuard } from "@/hooks/useCartRestaurantGuard";
import { toast } from "sonner";
import { formatInrPrice, formatMoneyAmount } from "@/lib/formatMoney";
import { type DishFoodFilter, isVegFoodType } from "@/lib/searchDishFilters";
import { resolveRestaurantCardEtaMinutes } from "@/lib/restaurantCardDisplay";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import RepeatCustomizationSheet from "@/components/menu/RepeatCustomizationSheet";
import { getRestaurantCartEmptyState } from "@/lib/restaurantMenuEmptyState";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { getTemporaryClosureMessage } from "@/lib/restaurantClosure";
import {
  resolveLastItemCustomization,
  type ResolvedLastCustomization,
} from "@/lib/lastItemCustomization";
import { saveCustomization } from "@/lib/itemCustomizationMemory";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder } from "@/types/order";

const ALL_CATEGORY_ID = "all";

const RestaurantDetail = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { id: slug } = useParams();
  const { items, addItem, removeItem, updateQuantity, updateSpecialInstructions, totalItems, totalPrice, restaurantId: cartRestaurantId, cart, setMode, applyOffer, appliedOffer, getOrderTotals } = useCartContext();
  const {
    ensureCartBranch,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  } = useCartRestaurantGuard();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { location, status: locationStatus, openLocationPicker } = useLocation2();

  const [restaurant, setRestaurant] = useState<RestaurantDetailType | null>(null);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [branchMissing, setBranchMissing] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageOffers, setPageOffers] = useState<Offer[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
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
      setOffersLoading(false);
      return;
    }
    let cancelled = false;
    setOffersLoading(true);
    offerApi
      .listPublic(restaurant.id, offerServiceType, selectedBranchId ?? undefined)
      .then((res) => {
        if (cancelled) return;
        const raw = res.data as unknown;
        const list = Array.isArray(raw)
          ? raw
          : Array.isArray((raw as { results?: Offer[] })?.results)
            ? (raw as { results: Offer[] }).results
            : [];
        setPageOffers(list);
      })
      .catch(() => {
        if (!cancelled) setPageOffers([]);
      })
      .finally(() => {
        if (!cancelled) setOffersLoading(false);
      });
    return () => {
      cancelled = true;
    };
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
  const recommendedSectionRef = useRef<HTMLElement | null>(null);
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
    () => groupedMenu.map((c) => ({ id: c.id, name: c.name })),
    [groupedMenu],
  );

  const filteredFlatMenu = useMemo(() => {
    return flatMenu.filter((item) => {
      if (foodFilter === "veg") return isVegFoodType(item.food_type);
      if (foodFilter === "non_veg") return !isVegFoodType(item.food_type);
      return true;
    });
  }, [flatMenu, foodFilter]);

  const recommendedItems = useMemo(
    () => getRecommendedMenuItems(filteredFlatMenu),
    [filteredFlatMenu],
  );

  const showRecommendedSection = recommendedItems.length > 0;

  const userLat = location?.lat;
  const userLng = location?.lng;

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

  const cartMatchesRestaurant = cartRestaurantId === restaurant?.id;
  const orderPanelTotals = useMemo(() => {
    if (!cartMatchesRestaurant || restaurantCartItems.length === 0) return null;
    const totals = getOrderTotals() as ReturnType<typeof getOrderTotals> & { packagingFee?: number };
    return {
      subtotal: totals.subtotal,
      deliveryFee: totals.deliveryFee,
      packagingFee: totals.packagingFee ?? 0,
      total: totals.total,
      freeDelivery: totals.freeDelivery,
    };
  }, [cartMatchesRestaurant, restaurantCartItems, getOrderTotals]);

  const showFeeBreakdown = Boolean(orderPanelTotals && currentMode === "delivery");

  const activeBranches = useMemo(
    () => (restaurant?.branches ?? []).filter((branch) => isOrderEligibleBranch(branch)),
    [restaurant?.branches],
  );

  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? null,
    [activeBranches, selectedBranchId],
  );

  const isOpenNow = selectedBranch?.is_open_now ?? restaurant?.is_open_now ?? true;
  const isTemporarilyClosed = restaurant?.is_temporarily_closed ?? false;
  const closureMessage = getTemporaryClosureMessage(isTemporarilyClosed, restaurant?.temporarily_closed_until);
  const isClosedForOrdering = isTemporarilyClosed || isOpenNow === false;
  const closedNoticeMessage = isTemporarilyClosed
    ? closureMessage
      ? `${closureMessage}. You can browse and add items to your cart — checkout will be available when they reopen.`
      : "This restaurant is temporarily closed. You can browse and add items to your cart — checkout will be available when they reopen."
    : isOpenNow === false
      ? "This restaurant is currently closed. You can browse and add items to your cart — checkout will be available when they reopen."
      : null;
  const acceptsDineIn = restaurant?.service_types?.includes('dine_in') ?? true;
  const bookingDisabled = isClosedForOrdering || !acceptsDineIn;
  const bookingDisabledLabel = isTemporarilyClosed
    ? 'Temporarily closed'
    : isOpenNow === false
      ? 'Currently closed'
      : !acceptsDineIn
        ? 'Dine-in bookings unavailable'
        : '';
  const deliveryTimeLabel = (() => {
    const mins = resolveRestaurantCardEtaMinutes(restaurant ?? {});
    return mins != null ? `${mins} mins` : null;
  })();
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

  const offerSectionProps = {
    offers: pageOffers,
    deals: uniquePageDeals,
    selectedCode: cartRestaurantId === restaurant?.id ? appliedOffer?.code : undefined,
    showApply: true,
    loading: offersLoading,
    onApplyOffer: (offer: Offer) => void handleApplyOffer(offer),
    onApplyDeal: (code: string) => void handleApplyDealOffer(code),
    dealApplyLoadingCode,
    dealApplyError,
    seeAllTo: offersSeeAllPath,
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
    if (categoryId === RECOMMENDED_CATEGORY_ID) {
      recommendedSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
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
      <PageContainer
        fluid
        className={cn(RD_PAGE_BG, "mx-auto w-full max-w-[96rem] px-3 py-3 sm:px-4 sm:py-4 lg:px-5")}
      >
        <RestaurantDetailLayout
          restaurant={restaurant}
          selectedBranch={selectedBranch!}
          selectedBranchId={selectedBranchId}
          currentMode={currentMode}
          backPath={backPath}
          liked={liked}
          favoriteLoading={favoriteLoading}
          onShare={() => void handleShare()}
          onFavoriteToggle={() => void handleFavoriteToggle()}
          closureMessage={closureMessage}
          closedNoticeMessage={closedNoticeMessage}
          orderingDisabled={false}
          orderingDisabledMessage={null}
          offerProps={offerSectionProps}
          menuLoading={menuLoading}
          groupedMenu={groupedMenu}
                      flatMenuCount={flatMenu.length}
                      foodFilter={foodFilter}
          onFoodFilterChange={handleFoodFilterChange}
          activeCategory={activeCategory}
          onCategorySelect={scrollToCategory}
          menuTabs={menuTabs}
          showRecommendedSection={showRecommendedSection}
          recommendedItems={recommendedItems}
          recommendedSectionRef={(el) => {
            recommendedSectionRef.current = el;
          }}
          menuTopRef={(el) => {
            menuTopRef.current = el;
          }}
          categorySectionRef={(id) => (el) => {
            categorySectionRefs.current[id] = el;
          }}
          menuItemRef={(id) => (el) => {
            menuItemRefs.current[id] = el;
          }}
          quantityByItem={quantityByItem}
          highlightedItemId={highlightedItemId}
                          getDisplayPrice={getDisplayPrice}
          onAddItem={(item) => void openCustomizeOrAdd(item)}
          onDecreaseItem={(id) => void handleDecreaseItem(id)}
          onOpenItemDetail={(item) => {
            if (currentMode === "dine-in") {
                            setCustomizeCartItem(null);
                            setCustomizeItem(item);
                            setCustomizeOpen(true);
              return;
            }
                                    void openCustomizeOrAdd(item);
                                  }}
          browseOnly={currentMode === "dine-in"}
          restaurantCartItems={restaurantCartItems}
          restaurantItemCount={restaurantItemCount}
          cartEmptyState={cartEmptyState}
          orderPanelTotals={orderPanelTotals}
          showFeeBreakdown={showFeeBreakdown}
          deliveryTimeLabel={deliveryTimeLabel}
          location={location}
          locationStatus={locationStatus}
          onOpenLocationPicker={openLocationPicker}
          onProceed={handleProceedFromMenu}
          onBookTable={openReservationPage}
          bookingDisabled={bookingDisabled}
          bookingDisabledLabel={bookingDisabledLabel}
          onCustomizeLine={openCartLineCustomize}
          onUpdateQuantity={(id, qty) => void updateQuantity(id, qty)}
          onUpdateInstructions={(id, text) => {
            void updateSpecialInstructions(id, text).catch(() => {
                                    toast.error("Could not save instructions");
                                  });
                                }}
          getMenuItemImageForLine={(menuItemId) =>
            flatMenu.find((item) => item.id === menuItemId)?.image
          }
          userLat={userLat}
          userLng={userLng}
          pageLoading={pageLoading}
          showReviews={shouldShowRestaurantReviewsSection(restaurant?.review_count, pageLoading)}
          ModeNavLink={ModeNavLink}
        />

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
                className="h-12 w-full gap-2 rounded-full bg-[#FF6D00] font-semibold text-white hover:bg-[#E85F00] disabled:opacity-60"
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
              className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-[70] rounded-2xl border border-orange-100/80 bg-white p-3 shadow-2xl shadow-orange-500/15 lg:hidden sm:left-auto sm:right-6 sm:w-[420px] md:bottom-6"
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
                  className="h-11 flex-1 rounded-full bg-gradient-to-r from-[#FF8A3D] via-[#FF6D00] to-[#E85F00] text-white shadow-[0_8px_24px_rgba(255,109,0,0.35)] hover:brightness-110"
                  onClick={handleProceedFromMenu}
                >
                  {currentMode === "drive-through" ? "Continue" : "Proceed to Checkout"}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {groupedMenu.length > 0 ? (
  <div className={cn(
    "fixed right-4 z-50 flex flex-col items-end lg:hidden",
    currentMode === "dine-in"
      ? "bottom-36"
      : restaurantItemCount > 0
        ? "bottom-44"
        : "bottom-32",
  )}>
    {menuNavigatorOpen && (
      <div className="mb-3 w-[min(100vw-1.5rem,16rem)] rounded-2xl border border-gray-100 bg-white p-1 text-gray-900 shadow-xl sm:mb-4">
        <div className="max-h-[50vh] overflow-y-auto px-2 py-2">
          <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Jump to category</p>
          <div className="space-y-0.5">
            {showRecommendedSection ? (
              <button
                type="button"
                onClick={() => scrollToCategory(RECOMMENDED_CATEGORY_ID)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-all duration-200",
                  activeCategory === RECOMMENDED_CATEGORY_ID
                    ? "bg-[#FF6D00] text-white shadow-sm"
                    : "text-gray-700 hover:bg-orange-50 active:scale-[0.98]",
                )}
              >
                <span className="font-medium">Recommended</span>
                <span className="text-xs font-semibold opacity-70">{recommendedItems.length}</span>
              </button>
            ) : null}
            {groupedMenu.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => scrollToCategory(group.id)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-all duration-200",
                  activeCategory === group.id
                    ? "bg-[#FF6D00] text-white shadow-sm"
                    : "text-gray-700 hover:bg-orange-50 active:scale-[0.98]",
                )}
              >
                <span className="font-medium">{group.name}</span>
                <span className="text-xs font-semibold opacity-70">{group.items.length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )}
    <button
      type="button"
      onClick={() => setMenuNavigatorOpen(!menuNavigatorOpen)}
      className="flex h-14 w-14 flex-col items-center justify-center rounded-full bg-[#FF6D00] text-white shadow-lg shadow-orange-500/30 transition-all duration-200 hover:scale-105 hover:bg-[#E85F00] active:scale-95 sm:h-16 sm:w-16"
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
