import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  ChevronDown,
  Clock3,
  History,
  MapPin,
  Navigation2,
  PhoneCall,
  Sparkles,
  Truck,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";

import DeliveryAgentPanelLayout from "@/components/panel/DeliveryAgentPanelLayout";
import { Button } from "@/components/ui/button";
import {
  clearDeclinedHistory,
  loadDeclinedOrders,
  saveDeclinedOrder,
  type DeclinedOrderEntry,
} from "@/lib/agentOrderHistory";
import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { deliveryAgentApi } from "@/services/customerApi";
import { deliveryEarningsApi } from "@/services/deliveryEarningsApi";
import type { DeliveryAgentProfile, DeliveryOrder } from "@/types/customer";
import scooterImage from "@/assets/delivery_scooter.png";

const agentSteps = ["Picked Up", "Out for Delivery", "Delivered"] as const;
const ACTIVE_STATUSES = ["picked_up", "out_for_delivery"];
const INCOMING_TIMEOUT_SEC = 30;

const stepIndexFromStatus = (status: string) => {
  if (status === "picked_up") return 0;
  if (status === "out_for_delivery") return 1;
  if (status === "delivered") return 2;
  return 0;
};

const stepLabels: Record<string, string> = {
  picked_up: "Mark Out for Delivery",
  out_for_delivery: "Mark as Delivered",
};

const playIncomingChime = () => {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 740;
    gain.gain.value = 0.04;
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch {
    // audio blocked
  }
};

function AvailableOrderCard({
  order,
  accepting,
  onAccept,
  onDecline,
  onView,
  compact,
}: {
  order: DeliveryOrder;
  accepting: boolean;
  onAccept: (n: string) => void;
  onDecline: (o: DeliveryOrder) => void;
  onView: (o: DeliveryOrder) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border bg-white p-3 shadow-sm transition hover:border-orange-200",
        compact && "p-2.5",
      )}
    >
      <button type="button" className="w-full text-left" onClick={() => onView(order)}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-bold text-slate-800">{order.restaurant_name}</p>
            <p className="text-xs text-slate-500">#{order.order_number}</p>
          </div>
          <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#f05a28]">
            ₹{order.delivery_fee}
          </span>
          {order.is_cod ? (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
              COD ₹{order.cod_amount ?? order.total_amount}
            </span>
          ) : null}
        </div>
        <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
          {order.items.slice(0, compact ? 2 : 4).map((item) => (
            <li key={`${order.order_number}-${item.menu_item_name}`}>
              {item.quantity}× {item.menu_item_name}
            </li>
          ))}
          {order.items.length > (compact ? 2 : 4) ? (
            <li className="text-slate-400">+{order.items.length - (compact ? 2 : 4)} more</li>
          ) : null}
        </ul>
      </button>
      <div className="mt-2 flex gap-1.5">
        <Button
          size="sm"
          className="h-8 flex-1 bg-green-600 text-white hover:bg-green-700 text-xs"
          disabled={accepting}
          onClick={() => onAccept(order.order_number)}
        >
          Accept
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 flex-1 text-xs text-red-600 hover:bg-red-50 hover:border-red-200"
          disabled={accepting}
          onClick={() => onDecline(order)}
        >
          Decline
        </Button>
      </div>
    </div>
  );
}

const DeliveryAgentHome = () => {
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [countdown, setCountdown] = useState(INCOMING_TIMEOUT_SEC);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [burst, setBurst] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [profile, setProfile] = useState<DeliveryAgentProfile | null>(null);
  const [activeOrder, setActiveOrder] = useState<DeliveryOrder | null>(null);
  const [availableOrders, setAvailableOrders] = useState<DeliveryOrder[]>([]);
  const [modalOrder, setModalOrder] = useState<DeliveryOrder | null>(null);
  const [declinedHistory, setDeclinedHistory] = useState<DeclinedOrderEntry[]>(() =>
    loadDeclinedOrders(),
  );
  const [showDeclined, setShowDeclined] = useState(false);

  const dismissedModalsRef = useRef<Set<string>>(new Set());
  const prevAvailableRef = useRef<Set<string>>(new Set());
  const declinedNumbersRef = useRef<Set<string>>(
    new Set(loadDeclinedOrders().map((e) => e.order.order_number)),
  );

  const loadData = useCallback(async () => {
    try {
      const [profileRes, myRes, availRes] = await Promise.all([
        deliveryAgentApi.getProfile(),
        deliveryAgentApi.myOrders(),
        deliveryAgentApi.availableOrders(),
      ]);
      setProfile(profileRes.data);

      const active =
        myRes.data.find((order) => ACTIVE_STATUSES.includes(order.status)) ?? null;
      setActiveOrder(active);
      if (active) setCurrentStepIndex(stepIndexFromStatus(active.status));

      const available = availRes.data.filter(
        (o) => !declinedNumbersRef.current.has(o.order_number),
      );
      setAvailableOrders(available);

      if (active || !profileRes.data.is_online) {
        setIncomingOpen(false);
        prevAvailableRef.current = new Set(available.map((o) => o.order_number));
        return;
      }

      const currentNumbers = new Set(available.map((o) => o.order_number));
      const brandNew = available.find(
        (o) =>
          !prevAvailableRef.current.has(o.order_number) &&
          !dismissedModalsRef.current.has(o.order_number),
      );

      if (brandNew) {
        setModalOrder(brandNew);
        setCountdown(INCOMING_TIMEOUT_SEC);
        setIncomingOpen(true);
        playIncomingChime();
      }

      prevAvailableRef.current = currentNumbers;
    } catch {
      toast.error("Failed to load delivery data");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsLoading(false);
      void loadData();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    if (!profile?.is_online) return;
    const poll = window.setInterval(() => void loadData(), 10_000);
    return () => window.clearInterval(poll);
  }, [profile?.is_online, loadData]);

  const handleDismissModal = useCallback(() => {
    if (modalOrder) {
      dismissedModalsRef.current.add(modalOrder.order_number);
    }
    setIncomingOpen(false);
    toast.message("Order moved to sidebar — you can accept it anytime");
  }, [modalOrder]);

  const handleDecline = useCallback(
    (order: DeliveryOrder) => {
      declinedNumbersRef.current.add(order.order_number);
      const next = saveDeclinedOrder(order);
      setDeclinedHistory(next);
      setAvailableOrders((prev) => prev.filter((o) => o.order_number !== order.order_number));
      dismissedModalsRef.current.add(order.order_number);
      if (modalOrder?.order_number === order.order_number) {
        setIncomingOpen(false);
        setModalOrder(null);
      }
      toast.message("Order declined — saved to history");
    },
    [modalOrder],
  );

  useEffect(() => {
    if (!incomingOpen || !modalOrder) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          handleDismissModal();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [incomingOpen, modalOrder, handleDismissModal]);

  const openOrderModal = (order: DeliveryOrder) => {
    setModalOrder(order);
    setCountdown(INCOMING_TIMEOUT_SEC);
    setIncomingOpen(true);
  };

  const handleAccept = async (orderNumber: string) => {
    if (accepting) return;
    setAccepting(true);
    try {
      await deliveryAgentApi.acceptOrder(orderNumber);
      setIncomingOpen(false);
      setModalOrder(null);
      dismissedModalsRef.current.delete(orderNumber);
      toast.success("Order accepted — head to restaurant for pickup");
      await loadData();
    } catch {
      toast.error("Could not accept order. It may have been taken by another agent.");
      await loadData();
    } finally {
      setAccepting(false);
    }
  };

  const handleToggleOnline = async () => {
    try {
      const { data } = await deliveryAgentApi.toggleOnline();
      setProfile((prev) => (prev ? { ...prev, is_online: data.is_online } : prev));
      toast.success(data.is_online ? "You are now online" : "You are now offline");
      if (data.is_online) await loadData();
    } catch {
      toast.error("Could not update online status");
    }
  };

  const onAdvance = async () => {
    if (!activeOrder || activeOrder.status === "delivered") return;
    setBurst(true);
    window.setTimeout(() => setBurst(false), 700);
    try {
      if (activeOrder.status === "picked_up") {
        await deliveryAgentApi.updateStatus(activeOrder.order_number, "out_for_delivery");
        setCurrentStepIndex(1);
        toast.success("Marked out for delivery");
      } else if (activeOrder.status === "out_for_delivery") {
        await deliveryAgentApi.updateStatus(activeOrder.order_number, "delivered");
        setCurrentStepIndex(2);
        toast.success("Marked as delivered");
        if (activeOrder.is_cod) {
          try {
            await deliveryEarningsApi.markCodCollected(activeOrder.id);
            toast.info(`COD ₹${activeOrder.cod_amount ?? activeOrder.total_amount} marked as collected`);
          } catch {
            toast.error("Delivered, but could not record COD collection");
          }
        }
      }
      await loadData();
    } catch {
      toast.error("Could not update order status");
    }
  };

  const nextLabel = activeOrder ? stepLabels[activeOrder.status] ?? "Update" : "";
  const isDelivered = activeOrder?.status === "delivered";
  const currentStep = agentSteps[currentStepIndex] ?? "Picked Up";
  const statusText = useMemo(
    () => (activeOrder ? currentStep : "No active order"),
    [currentStep, activeOrder],
  );

  const modalOrderData = modalOrder;

  return (
    <DeliveryAgentPanelLayout>
      <div className="space-y-6">
        {/* Online toggle bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Status</p>
            <p className="font-semibold text-slate-800">
              {profile?.is_online ? "You are online" : "You are offline"}
            </p>
          </div>
          <Button
            className={cn(
              "rounded-xl",
              profile?.is_online
                ? "bg-green-600 hover:bg-green-700"
                : "bg-[#f05a28] hover:bg-[#d94f21]",
            )}
            onClick={() => void handleToggleOnline()}
          >
            {profile?.is_online ? "Go Offline" : "Go Online"}
          </Button>
        </div>

        <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          {/* Main delivery area */}
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Active delivery
              </p>
              <h2 className="text-xl font-semibold text-slate-800">{statusText}</h2>
            </div>

            {activeOrder ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative overflow-hidden rounded-2xl border border-l-4 border-l-[#f05a28] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-[#f05a28]">
                      <Truck className="h-3.5 w-3.5" /> On delivery
                    </p>
                    <h3 className="mt-2 text-xl font-bold text-slate-800">
                      {activeOrder.restaurant_name}
                    </h3>
                    <p className="text-sm text-slate-500">{activeOrder.restaurant_address}</p>
                  </div>
                  <div className="rounded-xl border border-orange-100 bg-orange-50 px-3 py-2 text-right">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Earn</p>
                    <p className="text-xl font-bold text-[#f05a28]">₹{activeOrder.delivery_fee}</p>
                    {activeOrder.is_cod ? (
                      <p className="mt-1 text-xs font-bold text-red-600">
                        COD ₹{activeOrder.cod_amount ?? activeOrder.total_amount}
                      </p>
                    ) : null}
                    {activeOrder.surge_active ? (
                      <p className="text-[10px] font-semibold text-orange-600">🔥 Surge</p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase text-slate-400">Customer</p>
                  <p className="font-bold text-slate-800">{activeOrder.customer_name}</p>
                  <p className="mt-1 text-sm text-slate-500">{activeOrder.delivery_address_full}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeOrder.items.map((item) => (
                      <span
                        key={`${item.menu_item_name}-${item.quantity}`}
                        className="rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-600 shadow-sm"
                      >
                        {item.quantity}× {item.menu_item_name}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button className="rounded-xl bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={onAdvance} disabled={isDelivered}>
                    {nextLabel}
                  </Button>
                  {activeOrder.customer_phone ? (
                    <Button
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => window.open(`tel:${activeOrder.customer_phone}`)}
                    >
                      <PhoneCall className="mr-2 h-4 w-4" /> Call
                    </Button>
                  ) : null}
                  <Button variant="outline" className="rounded-xl">
                    <Navigation2 className="mr-2 h-4 w-4" /> Maps
                  </Button>
                </div>

                {burst ? (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1.2, opacity: 0 }} className="grid h-20 w-20 place-items-center rounded-full bg-orange-50 text-[#f05a28]">
                      <Sparkles className="h-8 w-8" />
                    </motion.div>
                  </div>
                ) : null}
              </motion.div>
            ) : (
              <div className="grid min-h-[360px] place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <div>
                  <img src={scooterImage} alt="" className="mx-auto h-36 object-contain" />
                  <h3 className="mt-4 text-lg font-bold text-slate-800">
                    {profile?.is_online ? "Waiting for orders…" : "Go online to receive orders"}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Available orders appear in the panel on the right
                  </p>
                  {!profile?.is_online ? (
                    <Button className="mt-4 bg-[#f05a28] text-white" onClick={() => void handleToggleOnline()}>
                      Go Online
                    </Button>
                  ) : (
                    <Button variant="outline" className="mt-4" onClick={() => void loadData()}>
                      Refresh
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Available orders */}
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold text-slate-800">
                  Available orders
                  {availableOrders.length > 0 ? (
                    <span className="ml-2 rounded-full bg-[#f05a28] px-2 py-0.5 text-[10px] text-white">
                      {availableOrders.length}
                    </span>
                  ) : null}
                </p>
              </div>

              {availableOrders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                  {profile?.is_online ? "No orders available right now" : "Go online to see orders"}
                </p>
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {availableOrders.map((order) => (
                    <AvailableOrderCard
                      key={order.order_number}
                      order={order}
                      accepting={accepting}
                      onAccept={(n) => void handleAccept(n)}
                      onDecline={handleDecline}
                      onView={openOrderModal}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Declined history */}
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <button
                type="button"
                className="flex w-full items-center justify-between"
                onClick={() => setShowDeclined((v) => !v)}
              >
                <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <History className="h-4 w-4 text-slate-400" />
                  Declined orders
                  {declinedHistory.length > 0 ? (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                      {declinedHistory.length}
                    </span>
                  ) : null}
                </p>
                <ChevronDown className={cn("h-4 w-4 text-slate-400 transition", showDeclined && "rotate-180")} />
              </button>

              {showDeclined ? (
                <div className="mt-3 space-y-2">
                  {declinedHistory.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No declined orders yet</p>
                  ) : (
                    <>
                      {declinedHistory.map((entry) => (
                        <div
                          key={entry.order.order_number}
                          className="rounded-xl border border-red-100 bg-red-50/40 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-800">
                                {entry.order.restaurant_name}
                              </p>
                              <p className="text-xs text-slate-500">#{entry.order.order_number}</p>
                            </div>
                            <span className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                              <XCircle className="h-3 w-3" />
                              Declined
                            </span>
                          </div>
                          <ul className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                            {entry.order.items.slice(0, 3).map((item) => (
                              <li key={`d-${item.menu_item_name}`}>
                                {item.quantity}× {item.menu_item_name}
                              </li>
                            ))}
                          </ul>
                          <p className="mt-1.5 text-[10px] text-slate-400">
                            {formatDistanceToNow(new Date(entry.declinedAt), { addSuffix: true })}
                          </p>
                        </div>
                      ))}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-xs text-slate-500"
                        onClick={() => {
                          clearDeclinedHistory();
                          declinedNumbersRef.current = new Set();
                          setDeclinedHistory([]);
                          toast.message("Declined history cleared");
                        }}
                      >
                        Clear history
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
            </div>

            {/* Summary */}
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Today</p>
                <Clock3 className="h-4 w-4 text-[#f05a28]" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { label: "Active", value: activeOrder ? 1 : 0 },
                  { label: "Available", value: availableOrders.length },
                  { label: "Deliveries", value: profile?.total_deliveries ?? 0 },
                  { label: "Rating", value: profile?.rating ? `${profile.rating}★` : "—" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-slate-50 p-2.5">
                    <p className="text-[10px] text-slate-400">{item.label}</p>
                    <p className="text-lg font-bold text-slate-800">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Incoming modal — close ≠ decline */}
      <AnimatePresence>
        {incomingOpen && modalOrderData ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              <div className="bg-gradient-to-r from-[#f05a28] to-orange-400 px-5 py-4 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                      New delivery request
                    </p>
                    <p className="text-lg font-bold">Respond in {countdown}s</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDismissModal}
                    className="rounded-full bg-white/20 p-2 hover:bg-white/30"
                    title="Close — order stays in sidebar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/30">
                  <motion.div
                    className="h-full rounded-full bg-white"
                    animate={{ width: `${(countdown / INCOMING_TIMEOUT_SEC) * 100}%` }}
                    transition={{ duration: 1, ease: "linear" }}
                  />
                </div>
              </div>

              <div className="p-5">
                <h3 className="text-xl font-bold text-slate-800">{modalOrderData.restaurant_name}</h3>
                <p className="text-sm text-slate-500">{modalOrderData.restaurant_address}</p>

                <div className="mt-4 rounded-xl border border-orange-100 bg-orange-50/50 p-3">
                  <p className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-[#f05a28]">
                    <UtensilsCrossed className="h-3.5 w-3.5" />
                    Items to deliver
                  </p>
                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {modalOrderData.items.map((item) => (
                      <li key={`m-${item.menu_item_name}`} className="flex justify-between gap-2">
                        <span>
                          <span className="font-bold">{item.quantity}×</span> {item.menu_item_name}
                          {item.variant_name ? ` · ${item.variant_name}` : ""}
                        </span>
                        <span className="text-slate-400">₹{formatMoneyAmount(item.item_total)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 border-t border-orange-100 pt-2 text-sm font-bold text-[#f05a28]">
                    Earn ₹{modalOrderData.delivery_fee} · Order ₹{modalOrderData.total_amount}
                  </p>
                </div>

                <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f05a28]" />
                  <span>
                    <span className="font-semibold">{modalOrderData.customer_name}</span>
                    <br />
                    <span className="text-xs">{modalOrderData.delivery_address_full}</span>
                  </span>
                </p>

                <p className="mt-3 text-center text-xs text-slate-400">
                  Closing this popup keeps the order in your sidebar
                </p>

                <div className="mt-4 flex gap-2">
                  <Button
                    className="flex-1 bg-green-600 text-white hover:bg-green-700"
                    disabled={accepting}
                    onClick={() => void handleAccept(modalOrderData.order_number)}
                  >
                    {accepting ? "Accepting…" : "Accept Order"}
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
                    disabled={accepting}
                    onClick={() => handleDecline(modalOrderData)}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {isLoading ? <div className="fixed inset-0 z-[60] bg-white" /> : null}
    </DeliveryAgentPanelLayout>
  );
};

export default DeliveryAgentHome;
