import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Plus, 
  Minus, 
  Printer, 
  ArrowRight, 
  Sparkles,
  Clock,
  MapPin,
  CheckCircle,
  HelpCircle,
  Loader2,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import KioskItemCustomizeDialog, {
  type KioskCustomizeResult,
} from "@/components/kiosk/KioskItemCustomizeDialog";
import { KioskCartScreen } from "@/components/kiosk/KioskCartScreen";
import { KioskImage } from "@/components/kiosk/KioskImage";
import KioskMenuItemDialog from "@/components/kiosk/KioskMenuItemDialog";
import { KioskPageHeader } from "@/components/kiosk/KioskPageHeader";
import { KioskPaymentScreen } from "@/components/kiosk/KioskPaymentScreen";
import { KioskSystemBar } from "@/components/kiosk/KioskSystemBar";
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";
import {
  buildKioskCartLine,
  formatKioskLineSummary,
  getKioskCartQtyForMenuItem,
  kioskItemNeedsCustomization,
} from "@/lib/kioskCart";
import { clearKioskSession, getKioskName, isKioskAuthenticated } from "@/lib/kioskAuth";
import kioskApi, { type KioskOrderResponse, type KioskPaymentSession } from "@/services/kioskApi";
import { offerApi, getOfferValidateErrorMessage } from "@/services/offerService";
import { taxPreviewApi } from "@/services/taxPreviewApi";
import { randomUUID } from "@/lib/uuid";
import {
  mapPublicMenuToKiosk,
  type KioskCartLine,
  type KioskMenuItem,
} from "@/utils/kioskMenuMapper";
import { printKioskCustomerTicket } from "@/utils/printReceipt";
import { kioskPageBg } from "@/lib/kioskTheme";

type ScreenType = 1 | 2 | 3 | 4 | 5 | 6;
type OrderType = "dine-in" | "takeaway";
type PaymentMethod = "card" | "qr" | "cash";

// Clean SVGs for Categories
const CategoryIcon = ({ name, className = "w-5 h-5" }: { name: string; className?: string }) => {
  switch (name) {
    case "Recommended":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
        </svg>
      );
    case "Burgers":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M2 12a10 10 0 0 1 20 0Z" />
          <path d="M5 12h14" />
          <path d="M7 16h10" />
          <path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2" />
          <path d="M6 12v2M10 12v2M14 12v2M18 12v2" />
        </svg>
      );
    case "Pizza":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M15 11h.01M11 15h.01M16 16h.01m-4-8h.01M9 11h.01" />
          <path d="M2 20a20 20 0 0 0 20-20L2 20Z" />
          <path d="M5 17 17 5" />
        </svg>
      );
    case "Biryani":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M3 12a9 9 0 0 0 18 0H3Z" />
          <path d="M12 2v2M8 3v1M16 3v1" />
          <path d="M6 8v1M18 8v1M12 7v2" />
          <path d="M3 12c0 4.418 4.03 8 9 8s9-3.582 9-8" />
        </svg>
      );
    case "Wraps":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" />
          <path d="M19 12A7 7 0 0 1 5 12" />
          <path d="M12 5c-2.5 0-5 2-5 4.5S9.5 14 12 14s5-2 5-4.5S14.5 5 12 5Z" />
        </svg>
      );
    case "South Indian":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M3 19a9 9 0 0 1 18 0" />
          <ellipse cx="12" cy="11" rx="8" ry="4" />
          <path d="M8 11v3M16 11v3" />
        </svg>
      );
    case "Snacks":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M5 10V2M9 10V3M13 10V2M17 10V3M21 10V2" />
          <path d="M3 10h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10Z" />
          <path d="m6 14 3 4M18 14l-3 4M12 13v5" />
        </svg>
      );
    case "Desserts":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" />
          <path d="M4 16h16" />
          <path d="M12 2v3" />
          <path d="M12 7a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
          <path d="M2 21h20" />
        </svg>
      );
    case "Drinks":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M6 8h12L16 22H8L6 8Z" />
          <path d="M9 2h6" />
          <path d="M12 2v6" />
          <path d="M12 8a3 3 0 0 0 3-3" />
        </svg>
      );
    default:
      return <HelpCircle className={className} />;
  }
};

// Dine In Icon SVG
const DineInSVG = ({ className = "w-16 h-16" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/>
    <path d="M7 2v20"/>
    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>
  </svg>
);

// Takeaway Icon SVG
const TakeawaySVG = ({ className = "w-16 h-16" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
    <line x1="3" y1="6" x2="21" y2="6"/>
    <path d="M16 10a4 4 0 0 1-8 0"/>
  </svg>
);

const ChairSVG = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 18V6a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v12" />
    <path d="M17 12H7" />
    <path d="M5 22v-5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5" />
  </svg>
);

export default function KioskApp() {
  const navigate = useNavigate();
  const [currentScreen, setCurrentScreen] = useState<ScreenType>(1);
  const [orderType, setOrderType] = useState<OrderType | null>(null);
  const [cartItems, setCartItems] = useState<KioskCartLine[]>([]);
  const [selectedItem, setSelectedItem] = useState<KioskMenuItem | null>(null);
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<KioskMenuItem | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("Recommended");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  
  // Confetti array
  const [confetti, setConfetti] = useState<Array<{ id: number; left: number; delay: number; color: string; duration: number; size: number }>>([]);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Ticket assignments
  const [assignedToken, setAssignedToken] = useState<number | null>(null);
  const [assignedTable, setAssignedTable] = useState<string>("");

  // Promo Code UI
  const [promoCode, setPromoCode] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount: number;
  } | null>(null);
  const [promoValidating, setPromoValidating] = useState(false);
  const [kioskRestaurantId, setKioskRestaurantId] = useState<number | null>(null);
  const [kioskBranchId, setKioskBranchId] = useState<number | null>(null);
  const [menuItems, setMenuItems] = useState<KioskMenuItem[]>([]);
  const [categories, setCategories] = useState<string[]>(["Recommended"]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState("ReserveBites");
  const [kioskName, setKioskName] = useState(() => getKioskName() ?? "Kiosk");
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<KioskOrderResponse | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [paymentSession, setPaymentSession] = useState<KioskPaymentSession | null>(null);
  const digitalPaymentCompletedRef = useRef(false);
  const [deviceOnline, setDeviceOnline] = useState(true);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date | null>(null);

  // Animation active state to help screen transitions trigger smoothly
  const [transitionState, setTransitionState] = useState<"enter" | "exit">("enter");

  useEffect(() => {
    if (!isKioskAuthenticated()) {
      navigate("/kiosk/setup", { replace: true });
      return;
    }
    void kioskApi.heartbeat().then(() => {
      setDeviceOnline(true);
      setLastHeartbeat(new Date());
    }).catch(() => setDeviceOnline(false));
    const interval = window.setInterval(() => {
      void kioskApi.heartbeat().then(() => {
        setDeviceOnline(true);
        setLastHeartbeat(new Date());
      }).catch(() => setDeviceOnline(false));
    }, 60_000);

    const loadMenu = async () => {
      setMenuLoading(true);
      setMenuError(null);
      try {
        const [contextRes, menuRes] = await Promise.all([
          kioskApi.context(),
          kioskApi.getMenu(),
        ]);
        if (contextRes.data.success) {
          setRestaurantName(contextRes.data.data.restaurant.name);
          setKioskName(contextRes.data.data.kiosk.name);
          setKioskRestaurantId(contextRes.data.data.restaurant.id);
          setKioskBranchId(contextRes.data.data.branch.id);
        }
        if (!menuRes.data.success) {
          throw new Error("Failed to load menu");
        }
        const mapped = mapPublicMenuToKiosk(menuRes.data.data ?? []);
        const visibleCategories = mapped.categories.filter((category) =>
          mapped.items.some((item) => item.category === category),
        );
        setMenuItems(mapped.items);
        setCategories(visibleCategories.length > 0 ? visibleCategories : ['All']);
        setSelectedCategory(visibleCategories[0] ?? 'All');
      } catch {
        setMenuError("Unable to load menu. Please ask staff to check the kiosk setup.");
      } finally {
        setMenuLoading(false);
      }
    };
    void loadMenu();

    return () => window.clearInterval(interval);
  }, [navigate]);

  const visibleMenuItems = useMemo(() => {
    if (selectedCategory === "Recommended") {
      return menuItems.filter((item) => item.category === "Recommended");
    }
    if (selectedCategory === "All") {
      return menuItems.filter((item) => item.category !== "Recommended");
    }
    return menuItems.filter((item) => item.category === selectedCategory);
  }, [menuItems, selectedCategory]);

  // Format currency
  const formatCurrency = (val: number) => {
    return `₹${val.toFixed(0)}`;
  };

  // Switch screen with minor fade animation wrapper
  const navigateTo = (screen: ScreenType) => {
    setTransitionState("exit");
    setTimeout(() => {
      setCurrentScreen(screen);
      setTransitionState("enter");
    }, 200);
  };

  // Trigger floating Toast
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const addCartLine = (line: KioskCartLine) => {
    setCartItems((prev) => {
      const existing = prev.find((entry) => entry.cartKey === line.cartKey);
      if (existing) {
        return prev.map((entry) =>
          entry.cartKey === line.cartKey ? { ...entry, qty: entry.qty + line.qty } : entry,
        );
      }
      triggerToast(`Added ${line.name} to cart!`);
      return [...prev, line];
    });
  };

  const handleQuickAdd = (item: KioskMenuItem) => {
    if (kioskItemNeedsCustomization(item)) {
      setCustomizeItem(item);
      setCustomizeOpen(true);
      return;
    }
    const defaultVariant =
      item.variants.find((variant) => variant.is_default) ?? item.variants[0] ?? null;
    addCartLine(
      buildKioskCartLine(item, {
        variantId: defaultVariant?.id ?? null,
        addonIds: [],
        quantity: 1,
      }),
    );
  };

  const handleOpenItem = (item: KioskMenuItem) => {
    setSelectedItem(item);
    setItemDialogOpen(true);
  };

  const handleCustomizeItem = (item: KioskMenuItem) => {
    setCustomizeItem(item);
    setCustomizeOpen(true);
  };

  const handleCustomizeConfirm = (result: KioskCustomizeResult) => {
    if (!customizeItem) return;
    addCartLine(
      buildKioskCartLine(customizeItem, {
        variantId: result.variantId,
        addonIds: result.addonIds,
        quantity: result.quantity,
        specialInstructions: result.specialInstructions,
      }),
    );
    setCustomizeItem(null);
  };

  const handleIncrementMenuItem = (item: KioskMenuItem) => {
    handleQuickAdd(item);
  };

  // Handle item quantity subtraction
  const handleRemoveItem = (cartKey: string) => {
    setCartItems((prev) => {
      const existing = prev.find((entry) => entry.cartKey === cartKey);
      if (existing && existing.qty > 1) {
        return prev.map((entry) =>
          entry.cartKey === cartKey ? { ...entry, qty: entry.qty - 1 } : entry,
        );
      }
      if (existing) triggerToast(`Removed ${existing.name}`);
      return prev.filter((entry) => entry.cartKey !== cartKey);
    });
  };

  const handleDecrementMenuItem = (item: KioskMenuItem) => {
    const lines = cartItems.filter((entry) => entry.menuItemId === item.menuItemId);
    if (!lines.length) return;
    handleRemoveItem(lines[lines.length - 1].cartKey);
  };

  // Handle delete
  const handleDeleteItem = (cartKey: string) => {
    const itemInfo = cartItems.find((entry) => entry.cartKey === cartKey);
    if (itemInfo) triggerToast(`Removed ${itemInfo.name}`);
    setCartItems((prev) => prev.filter((entry) => entry.cartKey !== cartKey));
  };

  // Cart stats
  const totalItemsCount = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.qty, 0);
  }, [cartItems]);

  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + (item.price * item.qty), 0);
  }, [cartItems]);

  const discount = useMemo(() => {
    return appliedPromo?.discount ?? 0;
  }, [appliedPromo]);

  const [gst, setGst] = useState(0);
  const [taxPending, setTaxPending] = useState(false);
  const [taxUnavailable, setTaxUnavailable] = useState(false);
  const [taxError, setTaxError] = useState<string | null>(null);

  useEffect(() => {
    if (!kioskBranchId || cartItems.length === 0) {
      setGst(0);
      setTaxPending(false);
      setTaxUnavailable(false);
      setTaxError(null);
      return;
    }
    let cancelled = false;
    setTaxPending(true);
    void taxPreviewApi
      .preview({
        branch_id: kioskBranchId,
        items: cartItems.map((item) => ({
          menu_item_id: item.menuItemId,
          variant_id: item.variantId,
          quantity: item.qty,
          addon_ids: item.addonIds,
        })),
        discount_amount: discount,
      })
      .then((data) => {
        if (cancelled) return;
        setGst(Math.round(parseFloat(data.tax_amount || '0')));
        setTaxUnavailable(Boolean(data.tax_unavailable));
        setTaxError(data.tax_error);
        setTaxPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setGst(0);
        setTaxUnavailable(true);
        setTaxError('Tax preview unavailable');
        setTaxPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kioskBranchId, cartItems, discount]);

  const grandTotal = useMemo(() => {
    return Math.max(0, subtotal - discount + gst);
  }, [subtotal, discount, gst]);

  const orderTotalForPayment = useMemo(() => grandTotal, [grandTotal]);

  const applyKioskPromo = async () => {
    if (appliedPromo) {
      setAppliedPromo(null);
      setPromoCode("");
      triggerToast("Promo code removed");
      return;
    }
    const code = promoCode.trim();
    if (!code) {
      triggerToast("Enter a promo code");
      return;
    }
    if (!kioskRestaurantId || cartItems.length === 0) {
      triggerToast("Add items before applying a promo");
      return;
    }
    setPromoValidating(true);
    try {
      const serviceType = orderType === "dine-in" ? "dine_in" : "takeaway";
      const res = await offerApi.validate(code, {
        restaurantId: kioskRestaurantId,
        branchId: kioskBranchId ?? undefined,
        orderAmount: subtotal,
        menuItemIds: cartItems.map((item) => item.menuItemId),
        serviceType,
        customerPhone: customerPhone.trim() || undefined,
      });
      if (!res.data.valid) {
        triggerToast(getOfferValidateErrorMessage(res.data, "Invalid promo code"));
        return;
      }
      const nextCode = code.toUpperCase();
      setAppliedPromo({
        code: nextCode,
        discount: Number(res.data.discount_amount) || 0,
      });
      setPromoCode(nextCode);
      triggerToast(`Promo ${nextCode} applied`);
    } catch {
      triggerToast("Could not validate promo code");
    } finally {
      setPromoValidating(false);
    }
  };

  // Generate confetti on Screen 6 load
  useEffect(() => {
    if (currentScreen === 6) {
      const colors = ["#E8612C", "#16A34A", "#3B82F6", "#FBBF24", "#EC4899", "#A855F7"];
      const newConfetti = Array.from({ length: 30 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        duration: 2.5 + Math.random() * 2,
        size: 8 + Math.random() * 8
      }));
      setConfetti(newConfetti);
      if (placedOrder?.token_number) {
        setAssignedToken(placedOrder.token_number);
      }
      if (placedOrder?.table_number) {
        setAssignedTable(placedOrder.table_number);
      }
    } else {
      setConfetti([]);
    }
  }, [currentScreen, placedOrder]);

  // Complete reset of the application
  const resetApp = () => {
    setCartItems([]);
    setOrderType(null);
    setPaymentMethod(null);
    setPromoCode("");
    setCustomerPhone("");
    setAppliedPromo(null);
    setPlacedOrder(null);
    setOrderError(null);
    setPaymentSession(null);
    navigateTo(1);
  };

  const handleLogout = () => {
    clearKioskSession();
    navigate("/kiosk/setup", { replace: true });
  };

  const placeOrder = async (
    method: PaymentMethod,
    paymentSessionId?: string,
  ) => {
    const paymentMap: Record<PaymentMethod, "cash" | "card" | "upi"> = {
      cash: "cash",
      card: "card",
      qr: "upi",
    };
    const { data } = await kioskApi.createOrder({
      service_type: orderType === "dine-in" ? "dine_in" : "takeaway",
      items: cartItems.map((item) => ({
        menu_item_id: item.menuItemId,
        variant_id: item.variantId,
        addon_ids: item.addonIds,
        quantity: item.qty,
        ...(item.specialInstructions ? { special_instructions: item.specialInstructions } : {}),
      })),
      payment_method: paymentMap[method],
      idempotency_key: randomUUID(),
      ...(paymentSessionId ? { payment_session_id: paymentSessionId } : {}),
      ...(appliedPromo?.code ? { offer_code: appliedPromo.code } : {}),
      ...(customerPhone.trim() ? { customer_phone: customerPhone.trim() } : {}),
    });
    if (!data.success || !data.data) {
      throw new Error("Order failed");
    }
    setPlacedOrder(data.data);
    setPaymentSession(null);
    setIsProcessingPayment(false);
    navigateTo(6);
  };

  const handlePaymentSelect = async (method: PaymentMethod) => {
    if (!orderType || cartItems.length === 0) return;
    if (taxPending || taxUnavailable) {
      triggerToast(taxError || 'Tax is not available yet');
      return;
    }
    setPaymentMethod(method);
    setOrderError(null);

    if (method === "cash") {
      setIsProcessingPayment(true);
      try {
        await placeOrder(method);
      } catch {
        setIsProcessingPayment(false);
        setOrderError("Could not place your order. Please try again or ask staff for help.");
        triggerToast("Order failed. Please try again.");
      }
      return;
    }

    setIsProcessingPayment(true);
    digitalPaymentCompletedRef.current = false;
    try {
      const paymentMethodApi = method === "qr" ? "upi" : "card";
      const { data } = await kioskApi.initiatePayment({
        amount: orderTotalForPayment.toFixed(2),
        payment_method: paymentMethodApi,
      });
      if (!data.success || !data.data) {
        throw new Error("Payment initiation failed");
      }
      const session = data.data;
      if (
        !session.razorpay_enabled ||
        !session.razorpay_order_id ||
        !session.razorpay_key_id ||
        !session.amount_paise
      ) {
        throw new Error("Online payments are not available on this kiosk.");
      }

      setPaymentSession(session);
      setIsProcessingPayment(false);

      await openRazorpayCheckout({
        key: session.razorpay_key_id,
        amount: session.amount_paise,
        currency: session.currency || "INR",
        name: session.merchant_name || "ReserveBites",
        description: `Kiosk order ${session.reference}`,
        order_id: session.razorpay_order_id,
        theme: { color: "#E8612C" },
        handler: async (response) => {
          if (digitalPaymentCompletedRef.current) return;
          digitalPaymentCompletedRef.current = true;
          setIsProcessingPayment(true);
          setOrderError(null);
          try {
            const verify = await kioskApi.verifyPayment(session.id, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (!verify.data.success) {
              throw new Error("Payment verification failed");
            }
            await placeOrder(method, session.id);
          } catch {
            digitalPaymentCompletedRef.current = false;
            setIsProcessingPayment(false);
            setPaymentSession(null);
            setPaymentMethod(null);
            setOrderError("Payment could not be confirmed. Please try again or pay at the counter.");
            triggerToast("Payment verification failed.");
          }
        },
        modal: {
          ondismiss: () => {
            if (digitalPaymentCompletedRef.current) return;
            setPaymentSession(null);
            setPaymentMethod(null);
            setIsProcessingPayment(false);
            triggerToast("Payment cancelled. Choose another method or pay with cash.");
          },
        },
      });
    } catch {
      setIsProcessingPayment(false);
      setPaymentSession(null);
      setPaymentMethod(null);
      setOrderError("Could not start payment. Please try cash or ask staff for help.");
      triggerToast("Payment setup failed.");
    }
  };

  useEffect(() => {
    const idleMs = currentScreen === 6 ? 90_000 : 180_000;
    const timer = window.setTimeout(() => {
      if (currentScreen !== 1) {
        setCartItems([]);
        setOrderType(null);
        setPaymentMethod(null);
        setPromoCode("");
        setIsPromoApplied(false);
        setPlacedOrder(null);
        setOrderError(null);
        setPaymentSession(null);
        navigateTo(1);
      }
    }, idleMs);
    return () => window.clearTimeout(timer);
  }, [currentScreen, cartItems.length, paymentSession]);

  useEffect(() => {
    if (!paymentSession || paymentSession.status === "paid" || !paymentSession.razorpay_enabled) return;
    const interval = window.setInterval(async () => {
      try {
        const { data } = await kioskApi.getPaymentSession(paymentSession.id);
        if (data.success && data.data?.status === "paid" && paymentMethod) {
          if (digitalPaymentCompletedRef.current) return;
          digitalPaymentCompletedRef.current = true;
          window.clearInterval(interval);
          setIsProcessingPayment(true);
          try {
            await placeOrder(paymentMethod, paymentSession.id);
          } catch {
            digitalPaymentCompletedRef.current = false;
            setIsProcessingPayment(false);
            setOrderError("Payment was received but the order could not be placed. Please ask staff for help.");
            triggerToast("Order placement failed.");
          }
        }
      } catch {
        // keep polling
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [paymentSession, paymentMethod]);

  // Print console logger
  const handlePrintTicket = () => {
    if (!placedOrder) return;
    const ok = printKioskCustomerTicket({
      orderNumber: placedOrder.order_number,
      invoiceNumber: placedOrder.invoice_number,
      restaurantGstin: placedOrder.restaurant_gstin_snapshot,
      tokenNumber: placedOrder.token_number,
      tableNumber: placedOrder.table_number,
      items: (placedOrder.items?.length
        ? placedOrder.items.map((item) => ({
            name: item.menu_item_name,
            qty: item.quantity,
            price: Number(item.unit_price) || 0,
            details: item.variant_name || undefined,
            hsn: item.hsn_sac_code,
            taxable: item.taxable_value != null ? Number(item.taxable_value) : undefined,
            cgst: item.cgst_amount != null ? Number(item.cgst_amount) : undefined,
            sgst: item.sgst_amount != null ? Number(item.sgst_amount) : undefined,
            igst: item.igst_amount != null ? Number(item.igst_amount) : undefined,
          }))
        : cartItems.map((item) => ({
            name: item.name,
            qty: item.qty,
            price: item.price,
            details: formatKioskLineSummary(item),
          }))),
      subtotal: placedOrder.subtotal != null ? Number(placedOrder.subtotal) : undefined,
      cgst: placedOrder.cgst_amount != null ? Number(placedOrder.cgst_amount) : undefined,
      sgst: placedOrder.sgst_amount != null ? Number(placedOrder.sgst_amount) : undefined,
      igst: placedOrder.igst_amount != null ? Number(placedOrder.igst_amount) : undefined,
      taxAmount: placedOrder.tax_amount != null ? Number(placedOrder.tax_amount) : undefined,
      isInterState: placedOrder.is_inter_state_tax,
      total: Number(placedOrder.total_amount ?? grandTotal),
      paymentMethod: paymentMethod ?? placedOrder.payment_method,
      restaurantName,
    });
    if (!ok) triggerToast("Allow pop-ups to print the ticket.");
  };

  return (
    <div className="font-kiosk relative flex h-screen w-screen flex-col overflow-hidden select-none bg-[#F9F9F9] text-[#1A1A1A]">
      {/* CSS Configurations & Scrollbar Hover Effects */}
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');
        
        .font-kiosk {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        }

        /* Beautiful styled scrollbars with transition & hover scroll effects */
        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        ::-webkit-scrollbar-track {
          background: transparent;
        }
        ::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 99px;
          border: 2px solid transparent;
          background-clip: content-box;
          transition: background-color 0.2s ease-in-out;
        }
        ::-webkit-scrollbar-thumb:hover {
          background-color: #cbd5e1;
          border-width: 1px;
        }

        @keyframes pulse-custom {
          0%, 100% {
            transform: scale(1);
            opacity: 0.45;
          }
          50% {
            transform: scale(1.35);
            opacity: 0.1;
          }
        }
        @keyframes drawCheck {
          to {
            stroke-dashoffset: 0;
          }
        }
        @keyframes scaleUp {
          from {
            transform: scale(0.92);
            opacity: 0;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }
        @keyframes confetti-fall {
          0% {
            transform: translateY(-10vh) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(105vh) rotate(360deg);
            opacity: 0;
          }
        }
        @keyframes slideInDown {
          from {
            transform: translate3d(0, -100%, 0);
            opacity: 0;
          }
          to {
            transform: translate3d(0, 0, 0);
            opacity: 1;
          }
        }
        .animate-pulse-custom {
          animation: pulse-custom 2.2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        .animate-check {
          stroke-dasharray: 100;
          stroke-dashoffset: 100;
          animation: drawCheck 0.7s cubic-bezier(0.4, 0, 0.2, 1) forwards;
          animation-delay: 0.2s;
        }
        .animate-scale-up {
          animation: scaleUp 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
        .confetti-piece {
          position: absolute;
          top: -20px;
          animation: confetti-fall 3.5s linear infinite;
        }
        .animate-toast {
          animation: slideInDown 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}} />

      <KioskSystemBar
        kioskName={kioskName}
        deviceOnline={deviceOnline}
        lastHeartbeat={lastHeartbeat}
        onExit={() => setLogoutOpen(true)}
        dark={currentScreen === 1}
      />

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out this kiosk?</AlertDialogTitle>
            <AlertDialogDescription>
              This device will return to setup. Staff will need the PIN or QR code from Settings → Kiosk to activate again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#FF4500] hover:bg-[#e63e00]"
              onClick={handleLogout}
            >
              Log out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Interactive Toast popup alert */}
      {toastMessage && (
        <div className="absolute top-8 left-1/2 -translate-x-1/2 z-[100] animate-toast pointer-events-none">
          <div className="bg-[#1A1A1A]/95 text-white backdrop-blur-md px-6 py-4.5 rounded-2xl shadow-xl flex items-center gap-3 font-bold text-sm tracking-wide border border-white/10">
            <CheckCircle className="w-5 h-5 text-[#16A34A] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Main Kiosk Container */}
      <div 
        className={`flex min-h-0 flex-1 flex-col overflow-hidden transition-all duration-300 ${
          transitionState === "exit" ? "opacity-0 translate-y-3 scale-98" : "opacity-100 translate-y-0 scale-100"
        }`}
      >
        
        {/* ======================================================== */}
        {/* SCREEN 1 — Attract / Welcome Screen */}
        {/* ======================================================== */}
        {currentScreen === 1 && (
          <div 
            onClick={() => navigateTo(2)} 
            className="w-full min-h-screen flex flex-col justify-between items-center cursor-pointer overflow-hidden pb-16 relative"
          >
            {/* Background image overlay */}
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200&auto=format&fit=crop')" }}>
              <div className="absolute inset-0 bg-[#0c0502]/75 backdrop-blur-[4px]"></div>
            </div>

            {/* Top Brand Info */}
            <div className="relative z-10 pt-14 sm:pt-16 text-center px-4">
              <div className="flex items-center justify-center gap-3.5 mb-4">
                <span className="p-3 bg-[#E8612C] rounded-2xl text-white shadow-xl shadow-orange-500/30">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-10 h-10">
                    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                    <path d="M7 2v20" />
                    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
                  </svg>
                </span>
                <span className="text-4xl font-extrabold tracking-tight text-white">
                  Reserve<span className="text-[#E8612C]">Bites</span>
                </span>
              </div>
              <p className="text-gray-300 text-lg uppercase tracking-[0.2em] font-semibold">{restaurantName}</p>
              <p className="text-gray-400 text-sm mt-2 uppercase tracking-[0.15em]">Self-Service Ordering Kiosk</p>
            </div>

            {/* Centered Touch to Start area */}
            <div className="relative z-10 flex flex-col items-center justify-center my-auto px-4 py-8">
              {/* Outer pulsing ripple elements */}
              <div className="absolute w-[280px] h-[280px] rounded-full bg-[#E8612C] animate-pulse-custom"></div>
              <div className="absolute w-[220px] h-[220px] rounded-full bg-[#E8612C] opacity-40 animate-ping"></div>

              {/* Main Button */}
              <button className="relative w-44 h-44 rounded-full bg-gradient-to-tr from-[#E8612C] to-[#ff7e4a] flex flex-col justify-center items-center text-white shadow-2xl border-4 border-white/20 transition hover:scale-105 active:scale-95 duration-200">
                <span className="text-2xl font-extrabold uppercase tracking-wider">Touch</span>
                <span className="text-base text-white/80 font-normal">To Start</span>
              </button>
              
              <h1 className="text-white text-3xl font-extrabold mt-10 tracking-wide text-center">Order fresh. Pick up fast.</h1>
              <p className="text-gray-400 mt-3 text-base text-center">Tap anywhere on the touchscreen to begin</p>
            </div>

            {/* Language Selection Bottom Bar */}
            <div className="relative z-10 w-[90%] max-w-[550px] bg-white/10 backdrop-blur-md py-5 px-8 rounded-3xl border border-white/10 flex flex-col items-center justify-center gap-3.5 mb-8 mx-auto">
              <span className="text-[10px] text-white/60 uppercase tracking-widest font-bold">Select Language / भाषा चुनें</span>
              <div className="flex items-center gap-8 text-lg font-bold text-white/80">
                <span className="text-[#E8612C] border-b-2 border-[#E8612C] px-2 pb-1 font-extrabold">English (EN)</span>
                <span className="hover:text-white transition px-2 pb-1 cursor-pointer">हिंदी (हिं)</span>
                <span className="hover:text-white transition px-2 pb-1 cursor-pointer">ગુજરાતી (ગુ)</span>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 2 — Dine In or Takeaway Selection */}
        {/* ======================================================== */}
        {currentScreen === 2 && (
          <div className={`flex h-full min-h-0 flex-col overflow-y-auto ${kioskPageBg}`}>
            <KioskPageHeader
              title="Start your order"
              backLabel="Home"
              onBack={() => navigateTo(1)}
            />

            <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
              <div className="mb-8 text-center">
                <span className="inline-flex items-center gap-2 rounded-full bg-orange-100 px-4 py-1.5 text-xs font-black uppercase tracking-wider text-[#E8612C]">
                  <Sparkles className="h-3.5 w-3.5" /> {restaurantName}
                </span>
                <h2 className="mt-4 text-3xl sm:text-4xl lg:text-5xl font-black text-[#1A1A1A] tracking-tight">
                  How would you like your order?
                </h2>
                <p className="mt-3 max-w-lg text-gray-500 text-base sm:text-lg">
                  Tap an option below to browse the menu
                </p>
              </div>

              <div className="grid w-full max-w-4xl grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-8">
                <button
                  type="button"
                  onClick={() => {
                    setOrderType("dine-in");
                    navigateTo(3);
                  }}
                  className="group relative overflow-hidden rounded-[28px] border-2 border-orange-100 bg-white p-8 sm:p-10 text-center shadow-lg transition hover:border-[#E8612C] hover:shadow-xl active:scale-[0.99]"
                >
                  <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-orange-50 transition group-hover:scale-125" />
                  <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-orange-50 text-[#E8612C] shadow-inner">
                    <DineInSVG className="h-14 w-14" />
                  </div>
                  <h3 className="relative text-2xl font-black text-[#1A1A1A] group-hover:text-[#E8612C]">Dine In</h3>
                  <p className="relative mt-2 text-sm text-gray-500 leading-relaxed">
                    Sit back and relax — we&apos;ll bring your food to your table
                  </p>
                  <div className="relative mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border-2 border-gray-200 text-gray-400 transition group-hover:border-[#E8612C] group-hover:bg-[#E8612C] group-hover:text-white">
                    <ArrowRight className="h-5 w-5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderType("takeaway");
                    navigateTo(3);
                  }}
                  className="group relative overflow-hidden rounded-[28px] border-2 border-orange-100 bg-white p-8 sm:p-10 text-center shadow-lg transition hover:border-[#E8612C] hover:shadow-xl active:scale-[0.99]"
                >
                  <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-50 transition group-hover:scale-125" />
                  <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-amber-100 to-orange-50 text-[#E8612C] shadow-inner">
                    <TakeawaySVG className="h-14 w-14" />
                  </div>
                  <h3 className="relative text-2xl font-black text-[#1A1A1A] group-hover:text-[#E8612C]">Takeaway</h3>
                  <p className="relative mt-2 text-sm text-gray-500 leading-relaxed">
                    Pack and go — collect your order from the counter when ready
                  </p>
                  <div className="relative mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border-2 border-gray-200 text-gray-400 transition group-hover:border-[#E8612C] group-hover:bg-[#E8612C] group-hover:text-white">
                    <ArrowRight className="h-5 w-5" />
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 3 — Menu Browsing (Main Ordering Screen) */}
        {/* ======================================================== */}
        {currentScreen === 3 && (
          <div className={`relative flex h-full min-h-0 flex-col overflow-hidden ${kioskPageBg}`}>
            <KioskPageHeader
              title={restaurantName}
              backLabel="Mode"
              onBack={() => navigateTo(2)}
              currentScreen={3}
              showSteps
              cartCount={totalItemsCount}
              onCartClick={() => { if (cartItems.length > 0) navigateTo(4); }}
              rightSlot={
                <button
                  type="button"
                  onClick={() => navigateTo(2)}
                  className="hidden sm:flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-[10px] font-black uppercase text-[#E8612C] transition hover:bg-orange-100"
                >
                  {orderType === "dine-in" ? (
                    <><DineInSVG className="w-3.5 h-3.5" /> Dine In</>
                  ) : (
                    <><TakeawaySVG className="w-3.5 h-3.5" /> Takeaway</>
                  )}
                </button>
              }
            />

            <div className="flex flex-1 flex-col overflow-hidden min-h-0">
            <div className="lg:hidden shrink-0 border-b border-orange-100/60 bg-white/80 px-3 py-3 overflow-x-auto backdrop-blur-sm">
              <div className="flex gap-2 min-w-max">
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-extrabold whitespace-nowrap transition-all active:scale-95 ${
                        isActive
                          ? "bg-[#E8612C] text-white shadow-md shadow-orange-500/20"
                          : "bg-white text-gray-600 border border-gray-200"
                      }`}
                    >
                      <CategoryIcon name={cat} className="w-4 h-4" />
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 flex overflow-hidden min-h-0">
              {/* Desktop category sidebar */}
              <div className="hidden lg:flex w-[240px] xl:w-[260px] bg-gray-50 border-r border-gray-100 flex-col overflow-y-auto shrink-0 pb-36">
                {categories.map(cat => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`w-full py-5 xl:py-6 px-5 flex items-center gap-4 text-left border-b border-gray-100 font-extrabold transition-all duration-200 active:scale-[0.99] ${
                        isActive 
                          ? "bg-white text-[#E8612C] border-l-4 border-l-[#E8612C] shadow-sm" 
                          : "text-gray-500 hover:text-gray-800 hover:bg-gray-100/50"
                      }`}
                    >
                      <span className={`transition-colors duration-200 ${isActive ? "text-[#E8612C]" : "text-gray-400"}`}>
                        <CategoryIcon name={cat} className="w-5 h-5" />
                      </span>
                      <span className="text-sm xl:text-base tracking-wide">{cat}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 flex flex-col overflow-hidden bg-transparent px-3 sm:px-6 py-4 sm:py-6 min-w-0">
                {menuLoading ? (
                  <div className="flex flex-1 items-center justify-center">
                    <Loader2 className="h-10 w-10 animate-spin text-[#E8612C]" />
                  </div>
                ) : menuError ? (
                  <div className="flex flex-1 items-center justify-center text-center text-red-500 font-semibold px-8">
                    {menuError}
                  </div>
                ) : (
                <div className="flex-1 overflow-y-auto pb-36 sm:pb-44 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-5 content-start">
                  {visibleMenuItems.map(item => {
                    const qty = getKioskCartQtyForMenuItem(cartItems, item.menuItemId);
                    const customizable = kioskItemNeedsCustomization(item);
                    const priceLabel = customizable && item.variants.length > 1
                      ? `From ${formatCurrency(item.displayPrice)}`
                      : formatCurrency(item.displayPrice);

                    return (
                      <div 
                        key={item.gridKey}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenItem(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOpenItem(item);
                          }
                        }}
                        className="group bg-white rounded-[24px] sm:rounded-[28px] overflow-hidden shadow-sm hover:shadow-lg border border-gray-100/80 transition-all duration-300 flex flex-col cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8612C]/40"
                      >
                        <div className="h-36 sm:h-40 md:h-44 w-full overflow-hidden relative bg-gray-100 shrink-0">
                          <KioskImage 
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                          <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
                            {item.isBestSeller && (
                              <span className="bg-[#E8612C] text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm flex items-center gap-0.5">
                                <Sparkles className="w-2.5 h-2.5" /> Best Seller
                              </span>
                            )}
                            <span className="bg-white/95 backdrop-blur-sm p-1.5 rounded-xl shadow-sm flex items-center justify-center">
                              <span className={`w-3 h-3 rounded-full ${item.isVeg ? "bg-[#16A34A]" : "bg-red-600"} border-2 border-white`}></span>
                            </span>
                          </div>
                          {customizable ? (
                            <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                              Customizable
                            </span>
                          ) : null}
                        </div>

                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <h4 className="font-extrabold text-[15px] sm:text-base leading-tight text-[#1A1A1A] line-clamp-1 mb-1 group-hover:text-[#E8612C] transition-colors">
                              {item.name}
                            </h4>
                            <p className="text-[11px] sm:text-xs text-gray-400 line-clamp-2 leading-relaxed">
                              {item.description || "Tap to view details"}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-lg sm:text-xl font-black text-[#1A1A1A]">{priceLabel}</span>
                            
                            {qty > 0 ? (
                              <div
                                className="flex items-center bg-orange-50/80 border border-orange-100 rounded-full p-1 shadow-sm gap-1.5 sm:gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button 
                                  type="button"
                                  onClick={() => handleDecrementMenuItem(item)}
                                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white hover:bg-orange-100 flex items-center justify-center text-[#E8612C] font-black shadow-sm transition active:scale-90"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="w-6 sm:w-8 text-center text-sm sm:text-base font-extrabold text-[#E8612C]">{qty}</span>
                                <button 
                                  type="button"
                                  onClick={() => handleIncrementMenuItem(item)}
                                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#E8612C] hover:bg-orange-600 flex items-center justify-center text-white font-black shadow-sm transition active:scale-[0.93]"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickAdd(item);
                                }}
                                className="px-4 sm:px-5 py-2 sm:py-2.5 bg-[#E8612C] hover:bg-orange-600 text-white rounded-full font-black text-xs sm:text-sm tracking-wide shadow-md transition-all active:scale-95 flex items-center gap-1.5"
                              >
                                {customizable ? (
                                  <>Customize</>
                                ) : (
                                  <><Plus className="w-4 h-4" /> Add</>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            </div>
            </div>

            {cartItems.length > 0 && (
              <div 
                onClick={() => navigateTo(4)}
                className="absolute bottom-4 sm:bottom-8 inset-x-3 sm:inset-x-6 md:inset-x-8 min-h-[4.5rem] sm:h-20 bg-[#E8612C] hover:bg-orange-600 text-white flex items-center justify-between px-4 sm:px-8 cursor-pointer shadow-2xl transition-all duration-200 z-30 select-none animate-scale-up font-bold rounded-2xl sm:rounded-3xl border border-orange-400/20 active:scale-[0.99]"
              >
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <span className="w-8 h-8 sm:w-9 sm:h-9 bg-white/20 rounded-full flex items-center justify-center text-white font-black text-sm shrink-0">
                    {totalItemsCount}
                  </span>
                  <span className="text-sm sm:text-base md:text-lg tracking-wide font-extrabold truncate">
                    {totalItemsCount} Item{totalItemsCount > 1 ? "s" : ""} Added
                  </span>
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 text-base sm:text-xl font-black shrink-0">
                  <span className="hidden sm:inline">View Cart</span>
                  <ArrowRight className="w-5 h-5 sm:w-5.5 sm:h-5.5 animate-pulse" />
                  <span className="ml-1 sm:ml-4 px-3 sm:px-4 py-1 bg-white/25 rounded-xl sm:rounded-2xl text-sm sm:text-base font-bold">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
              </div>
            )}

            <KioskMenuItemDialog
              item={selectedItem}
              open={itemDialogOpen}
              onOpenChange={setItemDialogOpen}
              qty={selectedItem ? getKioskCartQtyForMenuItem(cartItems, selectedItem.menuItemId) : 0}
              onAdd={handleQuickAdd}
              onRemove={handleDecrementMenuItem}
              onCustomize={handleCustomizeItem}
            />

            <KioskItemCustomizeDialog
              item={customizeItem}
              open={customizeOpen}
              onOpenChange={(open) => {
                setCustomizeOpen(open);
                if (!open) setCustomizeItem(null);
              }}
              onConfirm={handleCustomizeConfirm}
            />
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 4 — Cart Review Screen */}
        {/* ======================================================== */}
        {currentScreen === 4 && (
          <KioskCartScreen
            cartItems={cartItems}
            orderType={orderType}
            subtotal={subtotal}
            discount={discount}
            gst={gst}
            grandTotal={grandTotal}
            taxPending={taxPending}
            taxUnavailable={taxUnavailable}
            taxError={taxError}
            promoCode={promoCode}
            isPromoApplied={Boolean(appliedPromo)}
            customerPhone={customerPhone}
            onCustomerPhoneChange={setCustomerPhone}
            promoValidating={promoValidating}
            formatCurrency={formatCurrency}
            onBack={() => navigateTo(3)}
            onProceed={() => {
              if (taxPending || taxUnavailable) {
                triggerToast(taxError || 'Tax is not available yet');
                return;
              }
              navigateTo(5);
            }}
            onPromoCodeChange={setPromoCode}
            onApplyPromo={() => void applyKioskPromo()}
            onRemovePromo={() => void applyKioskPromo()}
            onRemoveItem={handleRemoveItem}
            onDeleteItem={handleDeleteItem}
            onAddLine={addCartLine}
            orderTypeBadge={
              <span className="flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-black uppercase text-[#E8612C]">
                {orderType === "dine-in" ? (
                  <><DineInSVG className="w-3 h-3" /> In</>
                ) : (
                  <><TakeawaySVG className="w-3 h-3" /> Go</>
                )}
              </span>
            }
          />
        )}

        {/* ======================================================== */}
        {/* SCREEN 5 — Payment Method Screen */}
        {/* ======================================================== */}
        {currentScreen === 5 && (
          <KioskPaymentScreen
            grandTotal={grandTotal}
            formatCurrency={formatCurrency}
            orderError={orderError}
            isProcessingPayment={isProcessingPayment}
            paymentSession={paymentSession}
            onBack={() => navigateTo(4)}
            onSelectPayment={handlePaymentSelect}
            onCancelPayment={() => {
              setPaymentSession(null);
              setPaymentMethod(null);
              setOrderError(null);
              setIsProcessingPayment(false);
            }}
          />
        )}

        {/* ======================================================== */}
        {/* SCREEN 6 — Order Confirmation / Ticket Screen */}
        {/* ======================================================== */}
        {currentScreen === 6 && (
          <div className={`relative flex h-full min-h-0 flex-col overflow-y-auto ${kioskPageBg}`}>
            
            {/* CSS Confetti Overlay */}
            <div className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden z-20">
              {confetti.map(c => (
                <div 
                  key={c.id} 
                  className="confetti-piece"
                  style={{
                    left: `${c.left}%`,
                    backgroundColor: c.color,
                    width: `${c.size}px`,
                    height: `${c.size}px`,
                    animationDelay: `${c.delay}s`,
                    animationDuration: `${c.duration}s`,
                    transform: `rotate(${Math.random() * 360}deg)`
                  }}
                />
              ))}
            </div>

            <KioskPageHeader title="Order confirmed!" currentScreen={6} showSteps />

            {/* TOP SECTION (Green success banner) */}
            <div className="bg-gradient-to-r from-emerald-600 to-green-500 py-8 sm:py-10 flex flex-col items-center justify-center text-center text-white shrink-0 shadow-lg">
              <div className="w-18 h-18 rounded-full bg-white flex items-center justify-center text-[#16A34A] shadow-lg mb-3">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check">
                  <polyline points="20 6 9 17 4 12" className="animate-check" />
                </svg>
              </div>
              <h1 className="text-3xl md:text-4xl font-black tracking-tight mb-1">
                Order Placed Successfully!
              </h1>
              <p className="text-white/80 text-sm font-semibold">
                Payment Confirmed • Enjoy your fresh ReserveBites food
              </p>
            </div>

            {/* TICKET CARD */}
            <div className="flex-1 bg-gray-50 flex items-center justify-center p-6 py-10">
              <div className="w-full max-w-[500px] bg-white rounded-3xl border border-gray-200 shadow-xl overflow-hidden relative flex flex-col p-6 md:p-8 my-auto">
                
                {/* Receipt Content Header */}
                <div className="text-center pb-4.5 border-b border-dashed border-gray-200">
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <span className="p-1.5 bg-[#E8612C] rounded-lg text-white">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                        <path d="M7 2v20" />
                        <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
                      </svg>
                    </span>
                    <span className="text-xl font-black tracking-tight text-black">
                      Reserve<span className="text-[#E8612C]">Bites</span>
                    </span>
                  </div>
                  <p className="text-[10px] uppercase tracking-widest font-extrabold text-gray-400">Order Receipt Ticket</p>
                  {placedOrder?.order_number && (
                    <p className="text-xs font-bold text-gray-500 mt-1">Order #{placedOrder.order_number}</p>
                  )}
                </div>

                {/* GIANT TOKEN NUMBER */}
                <div className="text-center py-5 border-b border-dashed border-gray-200">
                  <span className="text-[10px] uppercase tracking-widest font-black text-gray-400">Token Number</span>
                  <div className="text-7.5xl font-black text-[#E8612C] tracking-tighter my-1.5 leading-none">
                    #{assignedToken ?? placedOrder?.token_number ?? "—"}
                  </div>
                  <p className="text-xs text-gray-400 font-medium">Keep this ticket for collection</p>
                </div>

                {/* TABLE NUMBER OR PICKUP INFO */}
                <div className="py-4 border-b border-dashed border-gray-200 flex items-center justify-between text-sm">
                  {orderType === "dine-in" ? (
                    <>
                      <span className="font-extrabold text-gray-400 flex items-center gap-2">
                        <ChairSVG className="w-4 h-4 text-gray-400" /> TABLE NUMBER
                      </span>
                      <span className="font-black text-xl text-[#1A1A1A]">{assignedTable}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-extrabold text-gray-400 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-gray-400" /> COLLECTION
                      </span>
                      <span className="font-black text-xl text-[#1A1A1A]">Counter 2</span>
                    </>
                  )}
                </div>

                {/* ORDER ITEMS LIST SUMMARY */}
                <div className="py-5 border-b border-dashed border-gray-200 flex-1 min-h-[120px]">
                  <span className="text-[10px] uppercase tracking-wider font-black text-gray-400 block mb-3">Items Ordered</span>
                  <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                    {cartItems.map(item => {
                      const summary = formatKioskLineSummary(item);
                      return (
                      <div key={item.cartKey} className="text-sm font-bold text-gray-700">
                        <div className="flex justify-between items-center gap-2">
                          <span className="truncate max-w-[260px]">{item.name} <span className="text-[#E8612C]">x{item.qty}</span></span>
                          <span className="font-extrabold shrink-0">{formatCurrency(item.price * item.qty)}</span>
                        </div>
                        {summary ? (
                          <p className="text-[10px] font-semibold text-gray-400 truncate mt-0.5">{summary}</p>
                        ) : null}
                      </div>
                    )})}
                  </div>
                </div>

                {/* TOTAL STATS */}
                <div className="py-5 space-y-2.5 font-bold text-sm text-gray-500">
                  <div className="flex justify-between items-center text-gray-800 font-extrabold text-base">
                    <span>Total Paid</span>
                    <span className="text-[#E8612C] text-xl font-black">{formatCurrency(grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>Payment Method</span>
                    <span className="uppercase text-gray-700 font-extrabold">{paymentMethod === "qr" ? "UPI QR" : paymentMethod === "card" ? "Credit/Debit Card" : "Cash at Counter"}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>Order Date & Time</span>
                    <span className="text-gray-700 font-extrabold">{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div className="flex justify-between text-xs items-center pt-2 border-t border-gray-100">
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Est. Ready In</span>
                    <span className="px-3 py-0.5 bg-orange-100 text-[#E8612C] rounded-full font-black text-[11px]">
                      {placedOrder?.estimated_ready_at
                        ? new Date(placedOrder.estimated_ready_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Soon'}
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* ACTION BOTTOM BUTTONS */}
            <div className="px-6 md:px-8 py-6 border-t border-gray-100 bg-white flex items-center justify-between gap-4 shrink-0 max-w-[600px] w-full mx-auto rounded-3xl shadow-sm">
              {/* Print Ticket */}
              <button 
                onClick={handlePrintTicket}
                className="flex-1 py-4 border-2 border-[#E8612C] text-[#E8612C] hover:bg-orange-50 rounded-2xl font-black text-lg flex items-center justify-center gap-2 transition active:scale-[0.99]"
              >
                <Printer className="w-5 h-5" /> Print Ticket
              </button>

              {/* Start New Order */}
              <button 
                onClick={resetApp}
                className="flex-1 py-4 bg-[#E8612C] hover:bg-orange-600 text-white rounded-2xl font-black text-lg flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/25 active:scale-[0.99]"
              >
                New Order <ArrowRight className="w-5 h-5 animate-pulse" />
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
