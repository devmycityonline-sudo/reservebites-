import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, MapPin, MessageSquare, Navigation2, PhoneCall, Sparkles, Truck, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";

import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { activeAssignment, assignmentSteps, incomingOrder } from "@/data/deliveryAgentMockData";
import scooterImage from "@/assets/delivery_scooter.png";

const stepLabels = {
  Assigned: "Mark as Picked Up",
  "Picked Up": "Mark as On the Way",
  "On the Way": "Mark as Delivered",
  Delivered: "Completed",
} as const;

const DeliveryAgentHome = () => {
  const [hasAssignment, setHasAssignment] = useState(true);
  const [incomingOpen, setIncomingOpen] = useState(true);
  const [countdown, setCountdown] = useState(incomingOrder.countdownSec);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [burst, setBurst] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), 650);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!incomingOpen) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          toast.error("Incoming order timed out");
          setIncomingOpen(false);
          return 0;
        }
        if (prev === 3) toast.warning("Incoming order expiring soon");
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [incomingOpen]);

  const currentStep = assignmentSteps[currentStepIndex];
  const nextLabel = stepLabels[currentStep];
  const isDelivered = currentStep === "Delivered";

  const onAdvance = () => {
    if (isDelivered) return;
    setBurst(true);
    window.setTimeout(() => setBurst(false), 700);
    setCurrentStepIndex((prev) => Math.min(assignmentSteps.length - 1, prev + 1));
    toast.success(nextLabel);
  };

  const statusText = useMemo(() => (hasAssignment ? currentStep : "No active order"), [currentStep, hasAssignment]);

  return (
    <PanelLayout role="delivery_agent" brand="ReserveBites" profileName="Driver">
      <div className={cn("space-y-6 transition-all duration-300", !hasAssignment && "opacity-90")}>
        <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Live status</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-800">{statusText}</h2>
              </div>
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-1 shadow-sm">
                {([true, false] as const).map((state) => (
                  <button
                    key={String(state)}
                    type="button"
                    className={cn(
                      "rounded-full px-4 py-2 text-xs font-semibold transition-all duration-300 hover:scale-[1.01]",
                      hasAssignment === state ? "border border-orange-100 bg-orange-50 text-orange-500 shadow-sm" : "text-slate-500",
                    )}
                    onClick={() => {
                      setHasAssignment(state);
                      toast.success(state ? "Assignment restored" : "No active order state shown");
                    }}
                  >
                    {state ? "Assigned" : "No Order"}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-100 bg-slate-50/70 p-4 shadow-sm">
              {hasAssignment ? (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-orange-100 border-l-4 border-l-orange-400 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md">
                  <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-500">
                        <Truck className="h-3.5 w-3.5" /> Assigned delivery
                      </p>
                      <h3 className="mt-3 text-2xl font-bold text-slate-800">{activeAssignment.restaurant.name}</h3>
                      <p className="mt-1 text-sm text-slate-500">{activeAssignment.restaurant.address}</p>
                      <p className="mt-1 text-sm font-medium text-slate-600">Distance: {activeAssignment.restaurant.distanceKm} km</p>
                    </div>
                    <div className="rounded-2xl border border-orange-100 bg-white px-4 py-3 text-right shadow-sm">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Earnings</p>
                      <p className="text-2xl font-bold text-orange-500">Rs {activeAssignment.earnings}</p>
                      <p className="text-xs text-slate-500">+ Rs {activeAssignment.tip} tip</p>
                    </div>
                  </div>

                  <div className="relative z-10 mt-4 grid gap-4 lg:grid-cols-[1fr_260px]">
                    <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Customer</p>
                          <p className="mt-1 text-lg font-bold text-slate-800">{activeAssignment.customer.name}</p>
                          <p className="text-sm text-slate-500">{activeAssignment.customer.address}</p>
                        </div>
                        <div className="text-right text-sm text-slate-500">
                          <p className="font-semibold text-slate-800">ETA {activeAssignment.etaMin} min</p>
                          <p>Order value Rs {activeAssignment.orderValue}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-sm text-slate-600">
                        {activeAssignment.items.map((item) => (
                          <span key={item} className="rounded-full bg-white px-3 py-1 shadow-sm">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Button className="w-full rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md active:scale-[0.98]">
                        <Navigation2 className="mr-2 h-4 w-4" /> Open in Maps
                      </Button>
                      <Button variant="outline" className="w-full rounded-2xl border-slate-200 bg-white transition-all duration-300 hover:scale-[1.01] hover:border-orange-200 hover:bg-orange-50 active:scale-[0.98]">
                        <PhoneCall className="mr-2 h-4 w-4" /> Call Customer
                      </Button>
                      <Button variant="outline" className="w-full rounded-2xl border-slate-200 bg-white transition-all duration-300 hover:scale-[1.01] hover:border-orange-200 hover:bg-orange-50 active:scale-[0.98]">
                        <MessageSquare className="mr-2 h-4 w-4" /> Message Customer
                      </Button>
                    </div>
                  </div>

                  <div className="relative z-10 mt-5">
                    <div className="hidden md:flex items-center gap-3">
                      {assignmentSteps.map((step, index) => {
                        const completed = index < currentStepIndex;
                        const active = index === currentStepIndex;
                        return (
                          <div key={step} className="flex-1">
                            <div className="mb-2 flex items-center gap-2">
                              <span
                                className={cn(
                                  "grid h-6 w-6 place-items-center rounded-full border text-[11px] font-bold transition-all duration-300",
                                  completed ? "border-orange-200 bg-orange-50 text-orange-500" : active ? "border-orange-200 bg-white text-orange-500 shadow-sm shadow-orange-100" : "border-slate-200 bg-white text-slate-400",
                                )}
                              >
                                {completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
                              </span>
                              <span className="text-xs font-semibold text-slate-500">{step}</span>
                            </div>
                            <div className="h-1 rounded-full bg-slate-100">
                              <div className={cn("h-1 rounded-full transition-all duration-300", completed ? "bg-orange-300" : active ? "bg-orange-500" : "bg-transparent")} style={{ width: completed ? "100%" : active ? "55%" : "0%" }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-2 md:hidden">
                      {assignmentSteps.map((step, index) => {
                        const completed = index < currentStepIndex;
                        const active = index === currentStepIndex;
                        return (
                          <div key={step} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                            <span className={cn("grid h-8 w-8 place-items-center rounded-full border font-bold", completed ? "border-orange-100 bg-orange-50 text-orange-500" : active ? "border-orange-100 bg-white text-orange-500 shadow-sm" : "border-slate-200 bg-slate-100 text-slate-400")}>
                              {completed ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                            </span>
                            <div className="flex-1">
                              <p className="text-sm font-semibold text-slate-800">{step}</p>
                              <div className="h-1.5 rounded-full bg-slate-100 mt-2">
                                <div className={cn("h-1.5 rounded-full transition-all duration-300", completed ? "bg-orange-300" : active ? "bg-orange-500" : "bg-transparent")} style={{ width: completed ? "100%" : active ? "55%" : "0%" }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <Button className="rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md active:scale-[0.98]" onClick={onAdvance} disabled={isDelivered}>
                        {nextLabel}
                      </Button>
                      <Button variant="outline" className="rounded-2xl border-slate-200 bg-white transition-all duration-300 hover:border-orange-200 hover:bg-orange-50" onClick={() => {
                        setHasAssignment(false);
                        toast.success("Marked as delivered");
                      }}>
                        Complete & Clear
                      </Button>
                    </div>
                  </div>

                  {burst ? (
                    <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
                      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1.2, opacity: 0 }} transition={{ duration: 0.7 }} className="grid h-24 w-24 place-items-center rounded-full bg-orange-50 text-orange-500">
                        <Sparkles className="h-10 w-10" />
                      </motion.div>
                    </div>
                  ) : null}
                </motion.div>
              ) : (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid min-h-[520px] place-items-center rounded-3xl border border-dashed border-slate-200 bg-white p-6 text-center shadow-sm">
                  <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }} className="flex flex-col items-center">
                    <img src={scooterImage} alt="Delivery scooter" className="h-44 w-44 object-contain drop-shadow-md" />
                    <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-green-500 animate-pulse" /> Ready for assignment
                    </div>
                    <h3 className="mt-4 text-2xl font-bold text-slate-800">Waiting for orders...</h3>
                    <p className="mt-2 max-w-md text-sm text-slate-500">Stay online to receive deliveries in real time. New assignments will appear here instantly.</p>
                    <Button className="mt-5 rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md active:scale-[0.98]" onClick={() => setHasAssignment(true)}>
                      Stay Online
                    </Button>
                  </motion.div>
                </motion.div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Incoming order</p>
              <div className="mt-3 rounded-3xl border border-slate-100 bg-slate-50/70 p-4">
                <p className="text-lg font-bold text-slate-800">{incomingOrder.restaurant}</p>
                <p className="mt-1 text-sm text-slate-500">{incomingOrder.distanceKm} km away</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                    <p className="text-xs text-slate-400">Earnings</p>
                    <p className="mt-1 font-bold text-orange-500">Rs {incomingOrder.earnings}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                    <p className="text-xs text-slate-400">ETA</p>
                    <p className="mt-1 font-bold text-slate-800">{incomingOrder.etaMin} min</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                    <p className="text-xs text-slate-400">Timer</p>
                    <p className={cn("mt-1 font-bold", countdown <= 3 ? "text-red-600" : "text-orange-600")}>
                      {String(countdown).padStart(2, "0")}s
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <Button className="flex-1 rounded-2xl bg-green-600 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-green-700 hover:shadow-md active:scale-[0.98]" onClick={() => {
                    toast.success("Order accepted");
                    setIncomingOpen(false);
                  }}>
                    Accept
                  </Button>
                  <Button variant="outline" className="flex-1 rounded-2xl border-slate-200 bg-white text-slate-700 transition-all duration-300 hover:scale-[1.01] hover:border-orange-200 hover:bg-orange-50 active:scale-[0.98]" onClick={() => {
                    setIncomingOpen(false);
                    toast.error("Order declined");
                  }}>
                    Decline
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Today summary</p>
                <Clock3 className="h-4 w-4 text-orange-500" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {[
                  { label: "Active orders", value: 3 },
                  { label: "Earnings", value: `Rs ${activeAssignment.earnings + 320}` },
                  { label: "Tips", value: `Rs ${activeAssignment.tip + 40}` },
                  { label: "On-time", value: "97%" },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                    <p className="text-xs text-slate-400">{item.label}</p>
                    <p className="mt-1 text-lg font-bold text-slate-800">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <AnimatePresence>
        {incomingOpen ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-white/60 p-4 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }} className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-xl">
              <div className="relative p-5">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">New assignment</p>
                  <button type="button" onClick={() => setIncomingOpen(false)} className="rounded-full bg-slate-100 p-2 text-slate-500 transition-all duration-300 hover:scale-[1.02] hover:bg-slate-200">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid place-items-center">
                  <motion.div animate={{ rotate: [0, 8, -8, 0] }} transition={{ repeat: Infinity, duration: 3.2 }} className="mb-4 grid h-20 w-20 place-items-center rounded-full border border-orange-100 bg-orange-50 text-orange-500 shadow-sm">
                    <Truck className="h-9 w-9" />
                  </motion.div>
                </div>
                <h3 className="text-center text-2xl font-bold text-slate-800">{incomingOrder.restaurant}</h3>
                <p className="mt-1 text-center text-sm text-slate-500">{incomingOrder.distanceKm} km away • Rs {incomingOrder.earnings} payout</p>

                <div className="mt-4 rounded-3xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-600">
                  <p className="font-semibold text-slate-800">Estimated delivery time</p>
                  <p className="mt-1 text-2xl font-bold text-orange-500">{incomingOrder.etaMin} min</p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                    <motion.div initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: incomingOrder.countdownSec, ease: "linear" }} className={cn("h-full rounded-full", countdown <= 3 ? "bg-red-500" : "bg-orange-400")} />
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button className="flex-1 rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md active:scale-[0.98]" onClick={() => {
                    setIncomingOpen(false);
                    toast.success("Incoming order accepted");
                  }}>
                    Accept
                  </Button>
                  <Button variant="outline" className="flex-1 rounded-2xl border-slate-200 bg-white text-slate-700 transition-all duration-300 hover:scale-[1.01] hover:border-orange-200 hover:bg-orange-50 active:scale-[0.98]" onClick={() => {
                    setIncomingOpen(false);
                    toast.error("Incoming order declined");
                  }}>
                    Decline
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {!isLoading ? null : <div className="fixed inset-0 z-[60] bg-white" />}
    </PanelLayout>
  );
};

export default DeliveryAgentHome;
