import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Bell,
  CheckCircle2,
  Flame,
  Loader2,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { formatComboIncludes } from "@/lib/menuItemCart";
import { formatInrPrice, formatMoneyAmount } from "@/lib/formatMoney";
import { getGuestDiningProfile, saveGuestDiningProfile } from "@/lib/guestDiningSession";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import {
  getOrderStatusDisplay,
  getOrderStatusHeadline,
  timelineStepIndex,
  dineInTimelineSteps,
} from "@/components/orders/orderStatusUtils";
import { useCartContext } from "@/components/cart/CartContext";
import { useActiveOrder } from "@/context/ActiveOrderContext";
import { TableProvider, useTableContext } from "@/context/TableContext";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AddToCartDisplayMeta } from "@/lib/guestCart";
import { publicApi } from "@/services/customerApi";
import { callWaiterForTable, getPublicTableOrderStatus, placePublicTableOrder, TablesApiError } from "@/services/tablesService";
import { filterMenuCategoriesWithItems } from "@/utils/publicMenu";
import { randomUUID } from "@/lib/uuid";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { APIMenuItem, AddToCartPayload, MenuCategory, RestaurantDetail } from "@/types/customer";

const MENU_IMAGE_FALLBACKS = [
  "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1559847844-5315695dadae?w=800&q=80&auto=format&fit=crop",
];

function itemNeedsCustomization(item: APIMenuItem) {
  return (
    item.item_type !== "combo" &&
    (item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0))
  );
}

function getDisplayPrice(item: APIMenuItem) {
  if (item.variants.length > 0) {
    const prices = item.variants.map((variant) => parseFloat(variant.price));
    const minPrice = Math.min(...prices);
    const fallback = item.discounted_price || item.base_price;
    return `From ₹${formatMoneyAmount(Number.isFinite(minPrice) ? minPrice : fallback)}`;
  }
  return `₹${formatMoneyAmount(item.discounted_price || item.base_price)}`;
}

function getMenuImage(imageUrl: string | undefined, index: number) {
  if (imageUrl && imageUrl.trim()) return resolveMediaUrl(imageUrl);
  return MENU_IMAGE_FALLBACKS[index % MENU_IMAGE_FALLBACKS.length];
}

function cartUnitPrice(item: APIMenuItem, variantId: number | null, addonIds: number[]): string {
  const variant = item.variants.find((v) => v.id === variantId);
  let base = parseFloat(variant?.price ?? item.discounted_price ?? item.base_price) || 0;
  for (const group of item.addon_groups) {
    for (const opt of group.options) {
      if (addonIds.includes(opt.id)) base += parseFloat(opt.price) || 0;
    }
  }
  return base.toFixed(2);
}

const TableOrderPage = () => {
  const { token } = useParams<{ token: string }>();

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/40 p-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">Invalid QR link</p>
          <p className="mt-2 text-sm text-slate-500">This table link is missing a token. Please ask staff for help.</p>
        </div>
      </div>
    );
  }

  return (
    <TableProvider token={token}>
      <TableOrderContent />
    </TableProvider>
  );
};

function TableOrderContent() {
  const tableCtx = useTableContext();
  const location = useLocation();
  const { user } = useAuth();
  const { refreshActiveOrder } = useActiveOrder();
  const {
    items,
    addItem,
    updateQuantity,
    clearCart,
    setMode,
    cart,
    getOrderTotals,
    loading: cartLoading,
  } = useCartContext();

  const navGuest = (location.state as {
    fromWalkIn?: boolean;
    guestName?: string;
    guestPhone?: string;
    partySize?: number;
  } | null) ?? null;

  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [menuSearch, setMenuSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuNavigatorOpen, setMenuNavigatorOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null);
  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [identityLocked, setIdentityLocked] = useState(false);
  const [editIdentity, setEditIdentity] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const [callWaiterLoading, setCallWaiterLoading] = useState(false);
  const [callCooldownSec, setCallCooldownSec] = useState(0);
  const token = tableCtx.token;

  useEffect(() => {
    if (callCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCallCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callCooldownSec]);

  const handleCallWaiter = async () => {
    if (!token || callWaiterLoading || callCooldownSec > 0) return;
    setCallWaiterLoading(true);
    try {
      const result = await callWaiterForTable(token);
      toast.success("Waiter has been called");
      setCallCooldownSec(result.cooldown_seconds || 60);
    } catch (err) {
      if (err instanceof TablesApiError && err.status === 429) {
        const wait = err.retryAfterSeconds && err.retryAfterSeconds > 0 ? err.retryAfterSeconds : 60;
        setCallCooldownSec(wait);
        toast.message(err.message || `Please wait ${wait}s before calling again`);
      } else {
        toast.error(err instanceof Error ? err.message : "Could not call waiter");
      }
    } finally {
      setCallWaiterLoading(false);
    }
  };

  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = randomUUID();
    }
    return idempotencyKeyRef.current;
  };

  const categorySectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const menuTopRef = useRef<HTMLDivElement | null>(null);
  const observerEnabled = useRef(false);

  const branchId = tableCtx.branchId;
  const restaurantSlug = tableCtx.restaurantSlug;

  useEffect(() => {
    setMode("dine_in");
  }, [setMode]);

  // Prefill guest identity once from walk-in session / nav / auth (never re-ask if known).
  useEffect(() => {
    const profile = getGuestDiningProfile();
    const name =
      (navGuest?.guestName || "").trim() ||
      profile?.guestName ||
      user?.full_name ||
      "";
    const phone =
      (navGuest?.guestPhone || "").replace(/\D/g, "").slice(-10) ||
      profile?.guestPhone ||
      (user?.phone ? user.phone.replace(/\D/g, "").slice(-10) : "");
    const party =
      navGuest?.partySize ||
      profile?.partySize ||
      tableCtx.guestCount ||
      1;

    if (name) setGuestName((prev) => prev || name);
    if (phone) setGuestPhone((prev) => prev || phone);
    if (party > 0) tableCtx.setGuestCount(party);

    const known =
      Boolean(navGuest?.fromWalkIn || profile?.source === "walkin") &&
      name.trim().length >= 2 &&
      /^[6-9]\d{9}$/.test(phone);
    if (known) {
      setIdentityLocked(true);
      saveGuestDiningProfile({
        guestName: name,
        guestPhone: phone,
        partySize: party,
        source: "walkin",
      });
    }
    // Intentionally once on mount + when auth/walk-in identity arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid re-running on every guestCount tweak
  }, [navGuest?.fromWalkIn, navGuest?.guestName, navGuest?.guestPhone, navGuest?.partySize, user?.full_name, user?.phone]);

  useEffect(() => {
    if (!user) return;
    setGuestName((prev) => prev || user.full_name || "");
    setGuestPhone((prev) => prev || (user.phone ? user.phone.replace(/\D/g, "").slice(-10) : ""));
  }, [user]);

  const loadMenu = useCallback(async () => {
    if (!restaurantSlug || !branchId) return;
    setMenuLoading(true);
    setMenuError(null);
    try {
      const [detailRes, menuRes] = await Promise.all([
        publicApi.getPublicRestaurantDetail(restaurantSlug),
        publicApi.getPublicBranchMenu(branchId),
      ]);
      setRestaurant(detailRes.data);
      const visibleMenu = filterMenuCategoriesWithItems(menuRes.data);
      setMenuCategories(visibleMenu);
      if (visibleMenu.length > 0) {
        setActiveCategory(String(visibleMenu[0].id));
      }
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Failed to load menu");
    } finally {
      setMenuLoading(false);
    }
  }, [restaurantSlug, branchId]);

  useEffect(() => {
    if (tableCtx.loading || tableCtx.error || tableCtx.tableStatus === "inactive") return;
    if (!restaurantSlug || !branchId) return;
    void loadMenu();
  }, [
    tableCtx.loading,
    tableCtx.error,
    tableCtx.tableStatus,
    restaurantSlug,
    branchId,
    loadMenu,
  ]);

  const branchCartItems = useMemo(() => {
    if (!branchId) return [];
    return cart?.branch === branchId ? items : [];
  }, [items, cart?.branch, branchId]);

  const quantityByItem = useMemo(() => {
    const map: Record<number, number> = {};
    branchCartItems.forEach((line) => {
      map[line.menu_item] = (map[line.menu_item] ?? 0) + line.quantity;
    });
    return map;
  }, [branchCartItems]);

  const { subtotal, taxAmount, total, taxUnavailable, taxPending, taxError } = getOrderTotals();
  const displayTotal = branchCartItems.length > 0 ? total : 0;
  const displayItemCount = branchCartItems.reduce((sum, line) => sum + line.quantity, 0);

  // Avoid empty "Your order" shell: close when last item is removed while open.
  useEffect(() => {
    if (cartOpen && branchCartItems.length === 0) {
      setCartOpen(false);
    }
  }, [cartOpen, branchCartItems.length]);

  useEffect(() => {
    if (menuCategories.length === 0) return;
    const sections = menuCategories
      .map((cat) => categorySectionRefs.current[String(cat.id)])
      .filter(Boolean) as HTMLElement[];

    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!observerEnabled.current) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target) {
          const id = visible[0].target.getAttribute("data-category-id");
          if (id) setActiveCategory(id);
        }
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: [0.1, 0.25, 0.5] },
    );

    sections.forEach((el) => observer.observe(el));
    const timer = window.setTimeout(() => {
      observerEnabled.current = true;
    }, 400);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      observerEnabled.current = false;
    };
  }, [menuCategories]);

  const buildCartMeta = (item: APIMenuItem, payload: AddToCartPayload): AddToCartDisplayMeta => {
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
        id: restaurant?.id ?? 0,
        name: tableCtx.restaurantName,
        slug: tableCtx.restaurantSlug,
        logo: restaurant?.logo ?? null,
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

  const openCustomizeOrAdd = (item: APIMenuItem) => {
    if (!branchId) return;
    if (itemNeedsCustomization(item)) {
      setCustomizeItem(item);
      return;
    }
    void addToCart(
      {
        branch_id: branchId,
        menu_item_id: item.id,
        variant_id: null,
        quantity: 1,
        selected_addons: [],
        special_instructions: "",
        service_type: "dine_in",
      },
      item,
      item.name,
    );
  };

  const scrollToCategory = (categoryId: string) => {
    observerEnabled.current = false;
    setActiveCategory(categoryId);
    setMenuNavigatorOpen(false);
    setMenuSearch("");
    setSearchOpen(false);
    // Wait for filtered sections to remount after clearing search
    window.setTimeout(() => {
      categorySectionRefs.current[categoryId]?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    window.setTimeout(() => {
      observerEnabled.current = true;
    }, 650);
  };

  const searchTerm = menuSearch.trim().toLowerCase();
  const visibleCategories = useMemo(() => {
    if (!searchTerm) return menuCategories;
    return menuCategories
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => {
          const haystack = `${item.name} ${item.description ?? ""} ${category.name}`.toLowerCase();
          return haystack.includes(searchTerm);
        }),
      }))
      .filter((category) => category.items.length > 0);
  }, [menuCategories, searchTerm]);

  const placeOrder = async () => {
    if (branchCartItems.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    const name = guestName.trim();
    const phone = guestPhone.trim();
    if (name.length < 2) {
      toast.error("Please enter your name");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }
    if (!tableCtx.token) {
      toast.error("Invalid table link");
      return;
    }

    try {
      setPlacingOrder(true);
      const partySize = Math.max(1, Math.min(20, tableCtx.guestCount || 1));
      const res = await placePublicTableOrder(tableCtx.token, {
        guest_name: name,
        guest_phone: phone,
        special_instructions: specialInstructions.trim() || undefined,
        idempotency_key: getIdempotencyKey(),
        number_of_guests: partySize,
        payment_method: "cash",
        items: branchCartItems.map((line) => ({
          menu_item_id: line.menu_item,
          variant_id: line.variant,
          quantity: line.quantity,
          addon_ids: line.selected_addons ?? [],
          special_instructions: line.special_instructions || "",
        })),
      });
      saveGuestDiningProfile({
        guestName: name,
        guestPhone: phone,
        partySize,
        source: identityLocked ? "walkin" : "table",
      });
      idempotencyKeyRef.current = null;
      await clearCart();
      refreshActiveOrder();
      setPlacedOrderNumber(res.order_number);
      setCartOpen(false);
      toast.success("Order placed!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setPlacingOrder(false);
    }
  };

  const handlePlaceOrderClick = () => {
    if (branchCartItems.length === 0) {
      toast.error("Add items to your cart first");
      return;
    }
    void placeOrder();
  };

  const handleOrderMore = () => {
    setPlacedOrderNumber(null);
    setMode("dine_in");
    menuTopRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  if (tableCtx.loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-orange-50 to-white px-6">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500 text-white shadow-lg">
          <UtensilsCrossed className="h-7 w-7" />
        </div>
        <p className="text-lg font-bold text-slate-900">ReserveBites</p>
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
          Loading your table…
        </div>
      </div>
    );
  }

  if (tableCtx.error === "not_found") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/40 p-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <QrCode className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-4 text-lg font-semibold text-slate-900">QR code not recognised</p>
          <p className="mt-2 text-sm text-slate-500">Please ask staff for help or scan the QR code on your table again.</p>
        </div>
      </div>
    );
  }

  if (tableCtx.error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/40 p-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">Something went wrong</p>
          <p className="mt-2 text-sm text-slate-500">{tableCtx.error}</p>
          <Button className="mt-5 rounded-xl" onClick={tableCtx.retry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (tableCtx.tableStatus === "inactive") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/40 p-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">This table is not available</p>
          <p className="mt-2 text-sm text-slate-500">
            Table {tableCtx.tableNumber} is currently inactive. Please ask staff to activate it or seat you at another
            table.
          </p>
        </div>
      </div>
    );
  }

  if (placedOrderNumber) {
    return (
      <TableOrderPlacedScreen
        orderNumber={placedOrderNumber}
        tableName={tableCtx.tableName}
        tableToken={tableCtx.token}
        onOrderMore={handleOrderMore}
      />
    );
  }

  const menuReady = !menuLoading && !menuError;

  return (
    <div className={cn("min-h-screen bg-slate-50", displayItemCount > 0 ? "pb-48" : "pb-40")}>
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
              <UtensilsCrossed className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{tableCtx.restaurantName}</p>
              <p className="truncate text-xs text-slate-500">{tableCtx.branchName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-orange-200 bg-orange-50 px-3 text-xs font-semibold text-orange-800 hover:bg-orange-100"
              disabled={callWaiterLoading || callCooldownSec > 0}
              onClick={() => void handleCallWaiter()}
            >
              {callWaiterLoading ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bell className="mr-1.5 h-3.5 w-3.5" />
              )}
              {callCooldownSec > 0 ? `Called · ${callCooldownSec}s` : "Call Waiter"}
            </Button>
            <Badge className="shrink-0 rounded-full border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50">
              Table {tableCtx.tableNumber}
              {tableCtx.floorName ? ` · ${tableCtx.floorName}` : ""}
            </Badge>
          </div>
        </div>
      </header>

      <main ref={menuTopRef} className="mx-auto max-w-3xl px-4 py-5">
        {(menuLoading || tableCtx.loading) && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
              Loading menu for {tableCtx.tableName}…
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        )}

        {menuError ? (
          <div className="rounded-2xl border bg-white p-6 text-center">
            <p className="font-semibold text-slate-900">Could not load menu</p>
            <p className="mt-1 text-sm text-slate-500">{menuError}</p>
            <Button variant="outline" className="mt-4 rounded-xl" onClick={() => void loadMenu()}>
              Retry
            </Button>
          </div>
        ) : null}

        {menuReady ? (
          <div className="space-y-8">
            {visibleCategories.length === 0 ? (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">
                No dishes match “{menuSearch.trim()}”.
              </div>
            ) : null}
            {visibleCategories.map((category, catIndex) => (
              <section
                key={category.id}
                data-category-id={String(category.id)}
                ref={(el) => {
                  categorySectionRefs.current[String(category.id)] = el;
                }}
                className="scroll-mt-24 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{category.name}</h2>
                  <p className="text-xs text-slate-500">{category.items.length} items</p>
                </div>
                <div className="space-y-4">
                  {category.items.map((item, index) => {
                    const qty = quantityByItem[item.id] || 0;
                    return (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(catIndex * 0.05 + index * 0.02, 0.3) }}
                        className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex h-3 w-3 rounded-sm border",
                                item.food_type === "veg" || item.food_type === "jain" || item.food_type === "vegan"
                                  ? "border-green-600 bg-green-50"
                                  : "border-red-600 bg-red-50",
                              )}
                            />
                            {item.is_featured ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600">
                                <Flame className="h-3 w-3" /> Bestseller
                              </span>
                            ) : null}
                          </div>
                          <h3 className="font-bold text-slate-900">{item.name}</h3>
                          {item.description ? (
                            <p className="mt-1 line-clamp-2 text-sm text-slate-500">{item.description}</p>
                          ) : null}
                          <p className="mt-2 text-base font-bold text-orange-600">{getDisplayPrice(item)}</p>
                          {item.item_type === "combo" && item.combo_components?.length ? (
                            <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                              Includes: {formatComboIncludes(item.combo_components)}
                            </p>
                          ) : null}
                        </div>
                        <div className="relative w-24 shrink-0">
                          <img
                            src={getMenuImage(item.image, index)}
                            alt={item.name}
                            className="h-20 w-24 rounded-xl object-cover"
                          />
                          {qty > 0 ? (
                            <div className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border bg-white px-2 py-1 shadow">
                              <button type="button" aria-label="Decrease" onClick={() => {
                                const line = branchCartItems.find((l) => l.menu_item === item.id);
                                if (line) void updateQuantity(line.id, line.quantity - 1);
                              }}>
                                <Minus className="h-3 w-3 text-orange-600" />
                              </button>
                              <span className="min-w-[1rem] text-center text-xs font-bold text-orange-600">{qty}</span>
                              <button type="button" aria-label="Increase" onClick={() => openCustomizeOrAdd(item)}>
                                <Plus className="h-3 w-3 text-orange-600" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCustomizeOrAdd(item)}
                              className="absolute -bottom-2 -right-1 flex h-8 items-center rounded-full bg-orange-500 px-3 text-xs font-semibold text-white shadow-md"
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            ))}
            {/* Spacer so last items clear the floating MENU / search controls */}
            <div className="h-28" aria-hidden />
          </div>
        ) : null}
      </main>

      {/* Fixed overlays only — do not affect document flow / layout */}
      {menuReady && menuCategories.length > 0 ? (
        <div
          className={cn(
            "pointer-events-none fixed right-4 z-50 flex flex-col items-end gap-2",
            displayItemCount > 0
              ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]"
              : "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]",
          )}
        >
          {searchOpen ? (
            <div className="pointer-events-auto mb-1 w-[min(100vw-2rem,18rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/15">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search dishes…"
                  className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 pr-9 text-sm"
                  aria-label="Search menu"
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  onClick={() => {
                    setMenuSearch("");
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}

          {menuNavigatorOpen ? (
            <div className="pointer-events-auto mb-1 w-[min(100vw-2rem,16rem)] overflow-hidden rounded-2xl border border-slate-800/40 bg-[#070b12]/95 text-white shadow-2xl backdrop-blur-md">
              <div className="max-h-[45vh] overflow-y-auto px-2 py-2">
                <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
                  Jump to category
                </p>
                <div className="space-y-0.5">
                  {menuCategories.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => scrollToCategory(String(group.id))}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors",
                        activeCategory === String(group.id)
                          ? "bg-orange-500 text-white"
                          : "text-white/90 hover:bg-white/10",
                      )}
                    >
                      <span className="font-medium">{group.name}</span>
                      <span className="text-xs font-semibold text-white/70">{group.items.length}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuNavigatorOpen(false);
                setSearchOpen((v) => !v);
              }}
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition active:scale-95",
                searchOpen || searchTerm
                  ? "bg-orange-500 text-white"
                  : "border border-slate-200 bg-white text-slate-700",
              )}
              aria-label="Search menu"
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setMenuNavigatorOpen((v) => !v);
              }}
              className="flex h-14 w-14 flex-col items-center justify-center rounded-full bg-gray-900 text-white shadow-xl shadow-gray-900/30 transition active:scale-95"
              aria-label="Open menu categories"
            >
              <UtensilsCrossed className="h-5 w-5" />
              <span className="mt-0.5 text-[9px] font-bold tracking-widest">MENU</span>
            </button>
          </div>
        </div>
      ) : null}

      {displayItemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-3xl items-center justify-between rounded-2xl bg-orange-500 px-5 py-3.5 text-left text-white shadow-lg"
          >
            <span className="text-sm font-semibold">
              {displayItemCount} item{displayItemCount === 1 ? "" : "s"} · ₹{displayTotal.toFixed(0)}
            </span>
            <span className="text-sm font-bold">View order →</span>
          </button>
        </div>
      ) : null}

      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="flex w-[calc(100%-1.5rem)] max-w-md max-h-[min(90dvh,720px)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:w-full">
          <DialogHeader className="shrink-0 border-b border-slate-100 px-5 py-4 pr-12 text-left">
            <DialogTitle className="text-base sm:text-lg">
              Your order · {tableCtx.tableName}
            </DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
            {branchCartItems.map((line) => (
              <div key={line.id} className="flex items-start justify-between gap-3 rounded-xl border bg-slate-50 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{line.menu_item_name}</p>
                  {line.variant_name ? <p className="text-xs text-slate-500">{line.variant_name}</p> : null}
                  <p className="mt-1 text-sm font-medium text-orange-600">₹{formatMoneyAmount(line.item_total)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="rounded-full border p-1"
                    onClick={() => void updateQuantity(line.id, line.quantity - 1)}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold">{line.quantity}</span>
                  <button
                    type="button"
                    className="rounded-full border p-1"
                    onClick={() => void updateQuantity(line.id, line.quantity + 1)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="shrink-0 space-y-3 border-t border-slate-100 bg-white px-5 py-4">
            <div className="space-y-3">
              {identityLocked && !editIdentity ? (
                <div className="rounded-xl border border-orange-100 bg-orange-50/60 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">
                        Ordering as
                      </p>
                      <p className="truncate text-sm font-semibold text-slate-900">{guestName}</p>
                      <p className="text-xs text-slate-600">
                        {guestPhone}
                        {tableCtx.guestCount > 1 ? ` · ${tableCtx.guestCount} guests` : null}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="shrink-0 text-xs font-medium text-orange-700 underline-offset-2 hover:underline"
                      onClick={() => setEditIdentity(true)}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="table-guest-name">Your name *</Label>
                    <Input
                      id="table-guest-name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full name"
                      autoComplete="name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="table-guest-phone">Phone number *</Label>
                    <Input
                      id="table-guest-phone"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="10-digit mobile"
                      inputMode="numeric"
                      autoComplete="tel"
                    />
                  </div>
                  {identityLocked ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-slate-500 underline-offset-2 hover:underline"
                      onClick={() => setEditIdentity(false)}
                    >
                      Use saved details
                    </button>
                  ) : null}
                </>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="table-special-instructions">Special instructions</Label>
                <Textarea
                  id="table-special-instructions"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Any notes for the kitchen (optional)"
                  rows={2}
                  className="resize-none"
                />
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-medium">₹{subtotal.toFixed(2)}</span>
              </div>
              {taxAmount > 0 || taxUnavailable || taxPending ? (
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {taxPending || taxUnavailable ? 'Estimated tax' : 'Taxes'}
                  </span>
                  <span className="font-medium">
                    {taxPending ? '…' : taxUnavailable ? '—' : `₹${taxAmount.toFixed(2)}`}
                  </span>
                </div>
              ) : null}
              {taxUnavailable ? (
                <p className="text-xs text-amber-700">
                  {taxError || "Tax configuration unavailable — contact restaurant"}
                </p>
              ) : null}
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total</span>
                <span className="text-orange-600">
                  {taxUnavailable ? '—' : `₹${total.toFixed(2)}`}
                </span>
              </div>
            </div>

            <Button
              className="h-12 w-full rounded-xl bg-orange-500 text-base font-semibold hover:bg-orange-600"
              disabled={
                placingOrder ||
                cartLoading ||
                branchCartItems.length === 0 ||
                taxUnavailable ||
                taxPending
              }
              onClick={handlePlaceOrderClick}
            >
              {placingOrder ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Placing order…
                </>
              ) : (
                "Place order"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <MenuItemCustomizeSheet
        item={customizeItem}
        open={customizeItem != null}
        onOpenChange={(open) => !open && setCustomizeItem(null)}
        branchId={branchId}
        serviceType="dine_in"
        onConfirm={async (payload) => {
          if (!customizeItem) return;
          await addToCart(payload, customizeItem, customizeItem.name);
          setCustomizeItem(null);
        }}
      />
    </div>
  );
}

function TableOrderPlacedScreen({
  orderNumber,
  tableName,
  tableToken,
  onOrderMore,
}: {
  orderNumber: string;
  tableName: string;
  tableToken: string;
  onOrderMore: () => void;
}) {
  const { data: track } = useQuery({
    queryKey: ["table-order-track", tableToken, orderNumber],
    queryFn: () => getPublicTableOrderStatus(tableToken, orderNumber),
    refetchInterval: 5_000,
  });

  const status = track?.status ?? "pending";
  const statusMeta = getOrderStatusDisplay(status);
  const headline = getOrderStatusHeadline(status, "dine_in");
  const activeStep = timelineStepIndex(status, dineInTimelineSteps);
  const isReady = status === "ready" || status === "ready_for_pickup";
  const isDone = status === "picked_up" || status === "completed";

  return (
    <div className="flex min-h-screen flex-col items-center bg-gradient-to-b from-emerald-50 to-white px-6 py-10 text-center">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
      </motion.div>
      <h1 className="mt-5 text-2xl font-bold text-slate-900">
        {isDone ? "Enjoy your meal!" : isReady ? "Ready to serve" : "Order placed"}
      </h1>
      <p className="mt-2 max-w-sm text-sm text-slate-600">{headline}</p>

      <div className="mt-6 w-full max-w-sm rounded-2xl border border-emerald-200 bg-white px-6 py-5 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Order number</p>
        <p className="mt-1 text-3xl font-bold text-emerald-700">#{orderNumber}</p>
        <p className="mt-2 text-sm text-slate-500">{tableName}</p>
        <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2">
          <Badge className={cn("rounded-full border px-3 py-1 text-xs font-semibold", statusMeta.className)}>
            {statusMeta.label}
          </Badge>
          <p className="mt-2 text-xs text-slate-500">Updates automatically when kitchen accepts</p>
        </div>

        <ol className="mt-5 space-y-2 text-left">
          {dineInTimelineSteps.map((step, index) => {
            const done = activeStep > index || isDone;
            const current = activeStep === index && !isDone;
            return (
              <li key={step.label} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold",
                    done || current ? "bg-orange-500 text-white" : "bg-slate-200 text-slate-500",
                  )}
                >
                  {done ? "✓" : index + 1}
                </span>
                <span className={cn(done || current ? "font-semibold text-slate-900" : "text-slate-400")}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-8 flex w-full max-w-sm flex-col gap-3">
        <Button asChild className="h-11 rounded-xl bg-orange-500 hover:bg-orange-600">
          <Link to={`/pickup-tracking/${orderNumber}`}>Open live tracking</Link>
        </Button>
        <Button variant="outline" className="h-11 rounded-xl" onClick={onOrderMore}>
          Order more for this table
        </Button>
        <Button asChild variant="ghost" className="h-10 rounded-xl text-slate-500">
          <Link to={`/table/${tableToken}`}>Back to menu</Link>
        </Button>
      </div>
    </div>
  );
}

export default TableOrderPage;
