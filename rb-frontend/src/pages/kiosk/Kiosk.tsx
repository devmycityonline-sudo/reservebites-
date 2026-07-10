import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  ShoppingBag, 
  ChevronLeft, 
  Plus, 
  Minus, 
  Trash2, 
  CreditCard, 
  QrCode, 
  Coins, 
  Printer, 
  ArrowRight, 
  Sparkles,
  Info,
  Clock,
  MapPin,
  CheckCircle,
  HelpCircle,
  UtensilsCrossed,
  Loader2,
  LogOut,
  Wifi,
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
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";
import { clearKioskSession, getKioskName, isKioskAuthenticated } from "@/lib/kioskAuth";
import kioskApi, { type KioskOrderResponse, type KioskPaymentSession } from "@/services/kioskApi";
import { offerApi } from "@/services/offerService";
import { randomUUID } from "@/lib/uuid";
import { mapPublicMenuToKiosk, type KioskMenuItem } from "@/utils/kioskMenuMapper";
import { printKioskCustomerTicket } from "@/utils/printReceipt";
import { resolveMediaUrl } from "@/lib/mediaUrl";

// Types
interface MenuItem extends KioskMenuItem {}

interface CartItem extends MenuItem {
  qty: number;
}

type ScreenType = 1 | 2 | 3 | 4 | 5 | 6;
type OrderType = "dine-in" | "takeaway";
type PaymentMethod = "card" | "qr" | "cash";

// Fallback Image Component to recover broken URLs
const ImageWithFallback = ({ src, alt, className }: { src: string; alt: string; className: string }) => {
  const [error, setError] = useState(false);
  if (error) {
    return (
      <div className={`${className} bg-orange-50/70 flex flex-col items-center justify-center text-orange-400 gap-2 p-4`}>
        <UtensilsCrossed className="w-10 h-10 stroke-[1.5]" />
        <span className="text-[10px] uppercase font-black tracking-widest text-orange-500/60">ReserveBites</span>
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} onError={() => setError(true)} loading="lazy" />;
};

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
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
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
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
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

  // Handle item quantity addition
  const handleAddItem = (item: MenuItem) => {
    setCartItems(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, qty: i.qty + 1 } : i);
      } else {
        triggerToast(`Added ${item.name} to cart!`);
        return [...prev, { ...item, qty: 1 }];
      }
    });
  };

  // Handle item subtraction
  const handleRemoveItem = (itemId: string) => {
    setCartItems(prev => {
      const existing = prev.find(i => i.id === itemId);
      if (existing && existing.qty > 1) {
        return prev.map(i => i.id === itemId ? { ...i, qty: i.qty - 1 } : i);
      } else {
        const itemInfo = prev.find(i => i.id === itemId);
        if (itemInfo) triggerToast(`Removed ${itemInfo.name}`);
        return prev.filter(i => i.id !== itemId);
      }
    });
  };

  // Handle delete
  const handleDeleteItem = (itemId: string) => {
    const itemInfo = cartItems.find(i => i.id === itemId);
    if (itemInfo) triggerToast(`Removed ${itemInfo.name}`);
    setCartItems(prev => prev.filter(i => i.id !== itemId));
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

  const gst = useMemo(() => {
    return Math.round((subtotal - discount) * 0.05);
  }, [subtotal, discount]);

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
        triggerToast(res.data.errors[0] ?? "Invalid promo code");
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
        quantity: item.qty,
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
      tokenNumber: placedOrder.token_number,
      tableNumber: placedOrder.table_number,
      items: cartItems.map((item) => ({ name: item.name, qty: item.qty, price: item.price })),
      total: grandTotal,
      paymentMethod: paymentMethod ?? placedOrder.payment_method,
      restaurantName,
    });
    if (!ok) triggerToast("Allow pop-ups to print the ticket.");
  };

  return (
    <div className="font-kiosk relative w-screen h-screen bg-[#F9F9F9] flex justify-center items-center overflow-hidden select-none text-[#1A1A1A]">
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

      {/* Staff exit / device status */}
      <div className="absolute top-4 left-4 z-[90]">
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black/70"
        >
          <LogOut className="h-3.5 w-3.5" />
          Exit kiosk
        </button>
      </div>

      <div className="absolute top-4 right-4 z-[90] flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
        <span className="max-w-[120px] truncate text-white/80">{kioskName}</span>
        <span className="text-white/30">·</span>
        <Wifi className={`h-3.5 w-3.5 ${deviceOnline ? "text-green-400" : "text-red-400"}`} />
        {deviceOnline ? "Connected" : "Offline"}
        {lastHeartbeat ? (
          <span className="text-white/50">· {lastHeartbeat.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        ) : null}
      </div>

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
        className={`w-full h-full bg-[#F9F9F9] flex flex-col justify-between overflow-y-auto relative transition-all duration-300 ${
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
            <div className="relative z-10 pt-24 text-center px-4">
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
          <div className="w-full min-h-screen flex flex-col justify-between bg-white px-8 md:px-16 py-12 md:py-20 overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between shrink-0 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="p-2.5 bg-[#E8612C] rounded-2xl text-white">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                    <path d="M7 2v20" />
                    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
                  </svg>
                </span>
                <span className="text-2xl font-black tracking-tight text-black">
                  Reserve<span className="text-[#E8612C]">Bites</span>
                </span>
              </div>
              <span className="px-4 py-1.5 bg-orange-100 text-[#E8612C] font-extrabold rounded-full text-xs tracking-wider uppercase">
                New Order
              </span>
            </div>

            {/* Body */}
            <div className="flex-1 flex flex-col items-center justify-center my-6 py-4">
              <h2 className="text-3xl md:text-4xl font-black text-[#1A1A1A] text-center tracking-tight mb-3">
                How would you like your order?
              </h2>
              <p className="text-gray-500 text-base md:text-lg mb-10 md:mb-12 text-center max-w-lg leading-relaxed">
                Choose your dining preference below to continue to our interactive menu
              </p>

              {/* Responsive Cards Stack */}
              <div className="flex flex-col sm:flex-row gap-6 md:gap-8 justify-center w-full max-w-[900px] px-2">
                
                {/* Dine In */}
                <div 
                  onClick={() => {
                    setOrderType("dine-in");
                    navigateTo(3);
                  }}
                  className="group flex-1 bg-white rounded-[32px] border-3 border-gray-100 hover:border-[#E8612C] shadow-lg hover:shadow-orange-500/10 transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between items-center p-8 md:p-10 text-center min-h-[380px] md:min-h-[440px]"
                >
                  <div className="w-28 h-28 md:w-32 md:h-32 rounded-full bg-orange-50 group-hover:bg-orange-100 transition-colors flex items-center justify-center text-[#E8612C]">
                    <DineInSVG className="w-14 h-14 md:w-16 md:h-16" />
                  </div>
                  <div className="my-4">
                    <h3 className="text-2.5xl font-black text-[#1A1A1A] mb-2 group-hover:text-[#E8612C] transition-colors">Dine In</h3>
                    <p className="text-gray-500 text-sm leading-relaxed px-2">
                      Relax at the restaurant. We will deliver the food directly to your designated table.
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-full border-2 border-gray-200 group-hover:bg-[#E8612C] group-hover:border-[#E8612C] transition-all flex items-center justify-center text-gray-400 group-hover:text-white">
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </div>

                {/* Takeaway */}
                <div 
                  onClick={() => {
                    setOrderType("takeaway");
                    navigateTo(3);
                  }}
                  className="group flex-1 bg-white rounded-[32px] border-3 border-gray-100 hover:border-[#E8612C] shadow-lg hover:shadow-orange-500/10 transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between items-center p-8 md:p-10 text-center min-h-[380px] md:min-h-[440px]"
                >
                  <div className="w-28 h-28 md:w-32 md:h-32 rounded-full bg-orange-50 group-hover:bg-orange-100 transition-colors flex items-center justify-center text-[#E8612C]">
                    <TakeawaySVG className="w-14 h-14 md:w-16 md:h-16" />
                  </div>
                  <div className="my-4">
                    <h3 className="text-2.5xl font-black text-[#1A1A1A] mb-2 group-hover:text-[#E8612C] transition-colors">Takeaway</h3>
                    <p className="text-gray-500 text-sm leading-relaxed px-2">
                      Pack and go. Collect your freshly prepared order from our counter once ready.
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-full border-2 border-gray-200 group-hover:bg-[#E8612C] group-hover:border-[#E8612C] transition-all flex items-center justify-center text-gray-400 group-hover:text-white">
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </div>

              </div>
            </div>

            {/* Cancel Button */}
            <div className="flex justify-center border-t border-gray-100 pt-8 shrink-0 pb-6">
              <button 
                onClick={() => navigateTo(1)} 
                className="flex items-center gap-1.5 text-gray-450 hover:text-gray-600 font-extrabold text-base transition"
              >
                <ChevronLeft className="w-5 h-5" /> Cancel Order & Return
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 3 — Menu Browsing (Main Ordering Screen) */}
        {/* ======================================================== */}
        {currentScreen === 3 && (
          <div className="w-full h-screen min-h-screen flex flex-col bg-white overflow-hidden relative">
            {/* Top Bar Header */}
            <div className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-6 shrink-0 shadow-sm z-10">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-[#E8612C] rounded-xl text-white">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                    <path d="M7 2v20" />
                    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
                  </svg>
                </span>
                <span className="text-xl font-black text-black">
                  Reserve<span className="text-[#E8612C]">Bites</span>
                </span>
              </div>

              {/* Mode Badge Indicator + Click to Change */}
              <button 
                onClick={() => navigateTo(2)} 
                className="flex items-center gap-2 px-4 py-2 bg-orange-50 hover:bg-orange-100 border border-orange-100 rounded-full text-[#E8612C] font-extrabold text-xs tracking-wide transition active:scale-95"
              >
                {orderType === "dine-in" ? (
                  <>
                    <DineInSVG className="w-4 h-4 shrink-0" />
                    <span>Dine In</span>
                  </>
                ) : (
                  <>
                    <TakeawaySVG className="w-4 h-4 shrink-0" />
                    <span>Takeaway</span>
                  </>
                )}
                <span className="text-[9px] text-orange-400 font-bold ml-1 uppercase">(Change)</span>
              </button>

              {/* Cart Preview Button */}
              <div 
                className="relative p-2.5 bg-gray-50 hover:bg-gray-100 rounded-full cursor-pointer text-gray-600 transition" 
                onClick={() => { if (cartItems.length > 0) navigateTo(4); }}
              >
                <ShoppingBag className="w-6 h-6" />
                {totalItemsCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#E8612C] text-white text-[11px] font-black w-5.5 h-5.5 rounded-full flex items-center justify-center animate-bounce shadow-md">
                    {totalItemsCount}
                  </span>
                )}
              </div>
            </div>

            {/* Content Layout */}
            <div className="flex-1 flex overflow-hidden">
              
              {/* Left Category Sidebar (260px) */}
              <div className="w-[240px] md:w-[260px] bg-gray-50 border-r border-gray-100 flex flex-col overflow-y-auto shrink-0 pb-36">
                {categories.map(cat => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`w-full py-6 px-5 flex items-center gap-4 text-left border-b border-gray-100 font-extrabold transition-all duration-200 ${
                        isActive 
                          ? "bg-white text-[#E8612C] border-l-4 border-l-[#E8612C] shadow-sm" 
                          : "text-gray-500 hover:text-gray-800 hover:bg-gray-100/50"
                      }`}
                    >
                      <span className={`transition-colors duration-200 ${isActive ? "text-[#E8612C]" : "text-gray-400"}`}>
                        <CategoryIcon name={cat} className="w-5.5 h-5.5" />
                      </span>
                      <span className="text-sm md:text-base tracking-wide">{cat}</span>
                    </button>
                  );
                })}
              </div>

              {/* Main Menu Cards Area (Scrollable grid) */}
              <div className="flex-1 flex flex-col overflow-hidden bg-[#F9F9F9] px-6 py-6">
                {menuLoading ? (
                  <div className="flex flex-1 items-center justify-center">
                    <Loader2 className="h-10 w-10 animate-spin text-[#E8612C]" />
                  </div>
                ) : menuError ? (
                  <div className="flex flex-1 items-center justify-center text-center text-red-500 font-semibold px-8">
                    {menuError}
                  </div>
                ) : (
                <div className="flex-1 overflow-y-auto pb-44 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 content-start">
                  
                  {visibleMenuItems.map(item => {
                    const cartItem = cartItems.find(i => i.id === item.id);
                    const qty = cartItem ? cartItem.qty : 0;

                    return (
                      <div 
                        key={item.id}
                        className="bg-white rounded-[28px] overflow-hidden shadow-sm hover:shadow-md hover:scale-[1.01] border border-gray-100/80 transition-all duration-350 flex flex-col justify-between h-[360px]"
                      >
                        {/* Food Image */}
                        <div className="h-44 w-full overflow-hidden relative bg-gray-100 shrink-0">
                          <ImageWithFallback 
                            src={resolveMediaUrl(item.image)}
                            alt={item.name}
                            className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                          />
                          {/* Badges overlay */}
                          <div className="absolute top-3.5 left-3.5 flex flex-col gap-1.5 items-start">
                            {item.isBestSeller && (
                              <span className="bg-[#E8612C] text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm flex items-center gap-0.5 animate-pulse">
                                <Sparkles className="w-2.5 h-2.5" /> Best Seller
                              </span>
                            )}
                            
                            {/* Veg / Non-veg dot indicator */}
                            <span className="bg-white/95 backdrop-blur-sm p-1.5 rounded-xl shadow-sm flex items-center justify-center">
                              <span className={`w-3 h-3 rounded-full ${item.isVeg ? "bg-[#16A34A]" : "bg-red-600"} border-2 border-white`}></span>
                            </span>
                          </div>
                        </div>

                        {/* Details */}
                        <div className="p-5 flex-1 flex flex-col justify-between min-h-0">
                          <div>
                            <h4 className="font-extrabold text-[15px] leading-tight text-[#1A1A1A] line-clamp-1 mb-1">{item.name}</h4>
                            <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed mb-3">{item.description}</p>
                          </div>

                          <div className="flex items-center justify-between mt-auto shrink-0 pb-1">
                            <span className="text-xl font-black text-[#1A1A1A]">{formatCurrency(item.price)}</span>
                            
                            {/* Qty controller / Stepper (Spacious with gap and shadows) */}
                            {qty > 0 ? (
                              <div className="flex items-center bg-orange-50/70 border border-orange-100 rounded-full p-1 shadow-sm gap-2">
                                <button 
                                  onClick={() => handleRemoveItem(item.id)}
                                  className="w-9 h-9 rounded-full bg-white hover:bg-orange-100 flex items-center justify-center text-[#E8612C] font-black shadow-md transition active:scale-90"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="w-8 text-center text-base font-extrabold text-[#E8612C]">{qty}</span>
                                <button 
                                  onClick={() => handleAddItem(item)}
                                  className="w-9 h-9 rounded-full bg-[#E8612C] hover:bg-orange-600 flex items-center justify-center text-white font-black shadow-md transition active:scale-[0.93]"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              /* Clean spacious Pill Button */
                              <button 
                                onClick={() => handleAddItem(item)}
                                className="px-5 py-2.5 bg-[#E8612C] hover:bg-orange-600 text-white rounded-full font-black text-sm tracking-wide shadow-md transition-all duration-150 active:scale-95 flex items-center gap-1.5"
                              >
                                <Plus className="w-4 h-4" /> Add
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

            {/* FLOATING BOTTOM CART BAR */}
            {cartItems.length > 0 && (
              <div 
                onClick={() => navigateTo(4)}
                className="absolute bottom-8 inset-x-6 md:inset-x-8 h-20 bg-[#E8612C] hover:bg-orange-600 text-white flex items-center justify-between px-8 cursor-pointer shadow-2xl transition-all duration-200 z-30 select-none animate-scale-up font-bold rounded-3xl border border-orange-400/20"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 bg-white/20 rounded-full flex items-center justify-center text-white font-black text-sm">
                    {totalItemsCount}
                  </span>
                  <span className="text-base md:text-lg tracking-wide font-extrabold">Item{totalItemsCount > 1 ? "s" : ""} Added</span>
                </div>
                <div className="flex items-center gap-1.5 text-xl font-black">
                  View Cart <ArrowRight className="w-5.5 h-5.5 ml-1 animate-pulse" /> <span className="ml-4 px-4 py-1 bg-white/25 rounded-2xl text-base font-bold">{formatCurrency(subtotal)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 4 — Cart Review Screen */}
        {/* ======================================================== */}
        {currentScreen === 4 && (
          <div className="w-full min-h-screen flex flex-col bg-white overflow-y-auto pb-12">
            {/* Header */}
            <div className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-6 shrink-0 shadow-sm z-10">
              <button 
                onClick={() => navigateTo(3)} 
                className="flex items-center gap-1.5 text-gray-500 hover:text-gray-700 font-extrabold text-sm"
              >
                <ChevronLeft className="w-5 h-5" /> Back to Menu
              </button>
              
              <h2 className="text-lg font-black text-black tracking-tight">Your Order</h2>
              
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 border border-orange-100 rounded-full text-[#E8612C] font-extrabold text-xs uppercase">
                {orderType === "dine-in" ? (
                  <><DineInSVG className="w-3.5 h-3.5 shrink-0" /> Dine In</>
                ) : (
                  <><TakeawaySVG className="w-3.5 h-3.5 shrink-0" /> Takeaway</>
                )}
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 px-6 md:px-8 py-6 bg-gray-50">
              {cartItems.length === 0 ? (
                <div className="flex-1 h-full flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-36 h-36 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 mb-5">
                    <ShoppingBag className="w-16 h-16" />
                  </div>
                  <h3 className="text-2xl font-black text-gray-700 mb-2.5">Your cart is empty</h3>
                  <p className="text-gray-455 mb-6 max-w-sm text-sm">Please add some tasty items from our menu to get started!</p>
                  <button 
                    onClick={() => navigateTo(3)} 
                    className="bg-[#E8612C] text-white px-8 py-3.5 rounded-2xl font-extrabold hover:bg-orange-600 transition shadow-lg shadow-orange-500/20"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                <div className="space-y-4 max-w-[800px] mx-auto">
                  {cartItems.map(item => (
                    <div 
                      key={item.id} 
                      className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-4 transition hover:shadow-md duration-200"
                    >
                      {/* Image Thumbnail */}
                      <ImageWithFallback 
                        src={resolveMediaUrl(item.image)} 
                        alt={item.name} 
                        className="w-20 h-20 rounded-xl object-cover shrink-0 bg-gray-100" 
                      />

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`w-3 h-3 rounded-full shrink-0 ${item.isVeg ? "bg-[#16A34A]" : "bg-red-500"} border border-white shadow-sm`}></span>
                          <h4 className="font-extrabold text-[15px] text-[#1A1A1A] truncate">{item.name}</h4>
                        </div>
                        <p className="text-[11px] text-gray-400 truncate mb-1">{item.description}</p>
                        <span className="text-xs font-semibold text-gray-400">{formatCurrency(item.price)} each</span>
                      </div>

                      {/* Stepper qty */}
                      <div className="flex items-center bg-gray-50 border border-gray-100 rounded-full p-1 shrink-0 mx-2 shadow-inner gap-1.5">
                        <button 
                          onClick={() => handleRemoveItem(item.id)}
                          className="w-8 h-8 rounded-full bg-white hover:bg-gray-100 flex items-center justify-center text-[#E8612C] font-bold shadow-sm transition active:scale-90"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm font-black text-gray-700">{item.qty}</span>
                        <button 
                          onClick={() => handleAddItem(item)}
                          className="w-8 h-8 rounded-full bg-white hover:bg-gray-100 flex items-center justify-center text-[#E8612C] font-bold shadow-sm transition active:scale-90"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Sum Price & Delete Button */}
                      <div className="flex flex-col items-end shrink-0 pl-2">
                        <span className="font-black text-base text-[#1A1A1A] mb-1">
                          {formatCurrency(item.price * item.qty)}
                        </span>
                        <button 
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1 text-gray-300 hover:text-red-500 transition"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ORDER SUMMARY CARD */}
            {cartItems.length > 0 && (
              <div className="bg-white border-t border-gray-100 shadow-xl shrink-0 px-6 md:px-8 pt-8 pb-12 z-10">
                <div className="max-w-[800px] mx-auto space-y-6">
                  
                  {/* Coupon Code / Promo Row */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="tel"
                        placeholder="Phone (for limited promos)"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        disabled={promoValidating}
                        className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-sm placeholder:text-gray-400 focus:outline-none focus:border-[#E8612C] disabled:bg-gray-100 disabled:text-gray-400"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                    <input 
                      type="text" 
                      placeholder="Enter promo code" 
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      disabled={Boolean(appliedPromo) || promoValidating}
                      className="flex-1 px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl font-bold uppercase text-sm placeholder:text-gray-400 focus:outline-none focus:border-[#E8612C] disabled:bg-gray-100 disabled:text-gray-400"
                    />
                    {appliedPromo ? (
                      <button 
                        onClick={() => void applyKioskPromo()}
                        className="px-6 py-3.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl font-bold text-sm transition"
                      >
                        Remove
                      </button>
                    ) : (
                      <button 
                        onClick={() => void applyKioskPromo()}
                        disabled={promoValidating}
                        className="px-6 py-3.5 bg-[#E8612C] text-white hover:bg-orange-600 rounded-xl font-bold text-sm transition disabled:opacity-60"
                      >
                        {promoValidating ? "…" : "Apply"}
                      </button>
                    )}
                  </div>
                  </div>

                  {/* Calculations Details grid */}
                  <div className="space-y-2.5 text-sm text-gray-500 font-semibold border-b border-gray-100 pb-4">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="text-gray-800">{formatCurrency(subtotal)}</span>
                    </div>
                    {appliedPromo ? (
                      <div className="flex justify-between text-[#16A34A]">
                        <span>Promo ({appliedPromo.code})</span>
                        <span>-{formatCurrency(discount)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between">
                      <span>GST (5%)</span>
                      <span className="text-gray-800">{formatCurrency(gst)}</span>
                    </div>
                  </div>

                  {/* Grand total row */}
                  <div className="flex justify-between items-center pb-2">
                    <span className="text-lg font-extrabold text-[#1A1A1A]">Grand Total</span>
                    <span className="text-3xl font-black text-[#E8612C]">{formatCurrency(grandTotal)}</span>
                  </div>

                  {/* Proceed to Payment Button */}
                  <button 
                    onClick={() => navigateTo(5)}
                    className="w-full bg-[#E8612C] hover:bg-orange-600 text-white py-4.5 rounded-2xl font-black text-xl flex items-center justify-center gap-2.5 transition shadow-lg shadow-orange-500/20 active:scale-[0.99]"
                  >
                    Proceed to Payment <ArrowRight className="w-5.5 h-5.5" />
                  </button>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 5 — Payment Method Screen */}
        {/* ======================================================== */}
        {currentScreen === 5 && (
          <div className="w-full min-h-screen flex flex-col bg-white overflow-y-auto pb-12 relative">
            
            {/* Payment simulation loading spinner overlay */}
            {isProcessingPayment && !paymentSession && (
              <div className="absolute inset-0 bg-white/95 backdrop-blur-sm z-50 flex flex-col justify-center items-center p-8">
                <div className="w-20 h-20 border-4 border-gray-100 border-t-[#E8612C] rounded-full animate-spin mb-8"></div>
                <h3 className="text-3xl font-black text-[#1A1A1A] mb-3">Processing Payment</h3>
                <p className="text-gray-500 text-lg text-center max-w-sm leading-relaxed">
                  Please wait while we prepare your checkout...
                </p>
              </div>
            )}

            {/* Digital payment QR / terminal overlay */}
            {paymentSession && (
              <div className="absolute inset-0 bg-white/98 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-8 overflow-y-auto">
                <h3 className="text-3xl font-black text-[#1A1A1A] mb-2">Complete Payment</h3>
                <p className="text-gray-500 text-center mb-6 max-w-md">
                  Use the Razorpay window to pay {formatCurrency(Number(paymentSession.amount))}.
                  {paymentSession.payment_method === "upi"
                    ? " UPI, cards, and other methods are supported."
                    : " Card and other online methods are supported."}
                </p>

                <div className="mb-6 rounded-3xl border-2 border-orange-100 bg-orange-50 px-10 py-8 text-center max-w-md">
                  <p className="text-sm font-bold uppercase tracking-widest text-gray-500">Payment Reference</p>
                  <p className="mt-2 text-3xl font-black text-[#E8612C]">{paymentSession.reference}</p>
                  <p className="mt-3 text-2xl font-black text-[#1A1A1A]">
                    {formatCurrency(Number(paymentSession.amount))}
                  </p>
                  <p className="mt-4 text-sm text-gray-600">
                    Waiting for Razorpay to confirm your payment…
                  </p>
                </div>

                <button
                  onClick={() => {
                    setPaymentSession(null);
                    setPaymentMethod(null);
                    setOrderError(null);
                    setIsProcessingPayment(false);
                  }}
                  className="mt-2 text-sm font-semibold text-gray-500 hover:text-gray-700"
                >
                  Choose a different method
                </button>
              </div>
            )}

            {/* Legacy processing overlay when confirming digital payment */}
            {isProcessingPayment && paymentSession && (
              <div className="absolute inset-0 bg-white/80 z-[60] flex items-center justify-center">
                <Loader2 className="h-12 w-12 animate-spin text-[#E8612C]" />
              </div>
            )}

            {/* Header */}
            <div className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-6 shrink-0 shadow-sm">
              <button 
                onClick={() => navigateTo(4)} 
                className="flex items-center gap-1.5 text-gray-500 hover:text-gray-700 font-extrabold text-sm"
              >
                <ChevronLeft className="w-5 h-5" /> Back to Cart
              </button>
              
              <h2 className="text-xl font-black text-black">Payment</h2>
              
              <span className="text-sm font-extrabold text-gray-500 bg-gray-100 px-3.5 py-1.5 rounded-full">
                Total: {formatCurrency(grandTotal)}
              </span>
            </div>

            {/* Body Choose Payment option */}
            <div className="flex-1 flex flex-col justify-center px-8 md:px-12 py-10">
              <div className="max-w-[700px] w-full mx-auto">
                <h2 className="text-3xl font-black text-[#1A1A1A] text-center mb-2">Choose Payment Method</h2>
                <p className="text-gray-400 text-base text-center mb-10">Select your secure payment checkout option below</p>
                {orderError && (
                  <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-600">
                    {orderError}
                  </div>
                )}

                <div className="space-y-5">
                  {/* Card / UPI */}
                  <div 
                    onClick={() => handlePaymentSelect("card")}
                    className="group border-2 border-gray-100 hover:border-[#E8612C] bg-white rounded-3xl p-5 md:p-6 flex items-center justify-between cursor-pointer transition shadow-sm hover:shadow-md hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-14 bg-orange-50 text-[#E8612C] rounded-2xl flex items-center justify-center shrink-0">
                        <CreditCard className="w-7 h-7" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-[#1A1A1A] group-hover:text-[#E8612C] transition-colors">Pay via Card / UPI</h3>
                        <p className="text-gray-400 text-sm mt-0.5">Debit Card, Credit Card, Tap & Pay terminal</p>
                      </div>
                    </div>
                    <ArrowRight className="w-6 h-6 text-gray-300 group-hover:text-[#E8612C] transition-colors" />
                  </div>

                  {/* UPI QR Code */}
                  <div 
                    onClick={() => handlePaymentSelect("qr")}
                    className="group border-2 border-gray-100 hover:border-[#E8612C] bg-white rounded-3xl p-5 md:p-6 flex items-center justify-between cursor-pointer transition shadow-sm hover:shadow-md hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-14 bg-orange-50 text-[#E8612C] rounded-2xl flex items-center justify-center shrink-0">
                        <QrCode className="w-7 h-7" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-[#1A1A1A] group-hover:text-[#E8612C] transition-colors">UPI QR Code</h3>
                        <p className="text-gray-400 text-sm mt-0.5">Scan to pay with any secure UPI application</p>
                      </div>
                    </div>
                    <ArrowRight className="w-6 h-6 text-gray-300 group-hover:text-[#E8612C] transition-colors" />
                  </div>

                  {/* Cash at Counter */}
                  <div 
                    onClick={() => handlePaymentSelect("cash")}
                    className="group border-2 border-gray-100 hover:border-[#E8612C] bg-white rounded-3xl p-5 md:p-6 flex items-center justify-between cursor-pointer transition shadow-sm hover:shadow-md hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-14 bg-orange-50 text-[#E8612C] rounded-2xl flex items-center justify-center shrink-0">
                        <Coins className="w-7 h-7" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-[#1A1A1A] group-hover:text-[#E8612C] transition-colors">Cash at Counter</h3>
                        <p className="text-gray-400 text-sm mt-0.5">Pay with physical cash to the cashier upon receipt</p>
                      </div>
                    </div>
                    <ArrowRight className="w-6 h-6 text-gray-300 group-hover:text-[#E8612C] transition-colors" />
                  </div>

                </div>
              </div>
            </div>
            
            {/* Footer */}
            <div className="h-20 border-t border-gray-100 flex items-center justify-center pb-6">
              <span className="text-xs text-gray-400 font-extrabold tracking-widest uppercase">Safe & Encrypted Kiosk Checkout</span>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 6 — Order Confirmation / Ticket Screen */}
        {/* ======================================================== */}
        {currentScreen === 6 && (
          <div className="w-full min-h-screen flex flex-col bg-white overflow-y-auto pb-16 relative">
            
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

            {/* TOP SECTION (Green success banner) */}
            <div className="bg-[#16A34A] py-10 flex flex-col items-center justify-center text-center text-white shrink-0 shadow-md">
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
                    {cartItems.map(item => (
                      <div key={item.id} className="flex justify-between items-center text-sm font-bold text-gray-700">
                        <span className="truncate max-w-[260px]">{item.name} <span className="text-[#E8612C]">x{item.qty}</span></span>
                        <span className="font-extrabold">{formatCurrency(item.price * item.qty)}</span>
                      </div>
                    ))}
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
