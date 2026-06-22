import { useEffect, useMemo, useState } from "react";
import { BellRing, Check, ChefHat, CircleCheck, CircleX, Timer, Truck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { ownerLiveOrders, type OwnerOrderType } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const columns = ["Incoming", "Preparing", "Ready", "Completed"] as const;

const OwnerLiveOrders = () => {
  const [orders, setOrders] = useState(ownerLiveOrders);
  const [filter, setFilter] = useState<OwnerOrderType | "all">("all");
  const [soundOn, setSoundOn] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<(typeof ownerLiveOrders)[number] | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setOrders((prev) => prev.map((order) => ({ ...order, elapsedSec: order.elapsedSec + 1 })));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!soundOn) return;
    const timeout = window.setTimeout(() => {
      const ctx = new AudioContext();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.frequency.value = 880;
      gain.gain.value = 0.02;
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.12);
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [soundOn]);

  const filtered = useMemo(() => (filter === "all" ? orders : orders.filter((order) => order.type === filter)), [orders, filter]);

  const moveOrder = (id: string, nextStatus: (typeof columns)[number]) => {
    setOrders((prev) => prev.map((order) => (order.id === id ? { ...order, status: nextStatus } : order)));
  };

  const handleDrop = (nextStatus: (typeof columns)[number]) => {
    if (!draggingId) return;
    moveOrder(draggingId, nextStatus);
    setDraggingId(null);
  };

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-800">Live Orders</h1>
          <div className="flex items-center gap-2">
            {(["all", "delivery", "dine-in", "takeaway", "drive-through"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                className={cn("rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 hover:scale-[1.02]", filter === item ? "bg-orange-500 text-white shadow-md shadow-orange-100" : "bg-white text-slate-600 shadow-sm hover:bg-orange-50")}
              >
                {item}
              </button>
            ))}
            <Button variant="outline" className="rounded-xl transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" onClick={() => setSoundOn((prev) => !prev)}>
              <BellRing className="mr-2 h-4 w-4" /> {soundOn ? "Sound On" : "Sound Off"}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-4">
          {columns.map((column) => (
            <div
              key={column}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => handleDrop(column)}
              className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm transition-all duration-300 hover:shadow-md"
            >
              <h2 className="mb-2 inline-flex items-center gap-2 text-sm font-bold text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> {column}
                <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-600">
                  {filtered.filter((order) => order.status === column).length}
                </span>
              </h2>
              <div className={cn("min-h-[240px] space-y-2 rounded-xl border border-dashed border-transparent p-1 transition-all duration-300", draggingId ? "border-orange-200 bg-orange-50/30" : "") }>
                {filtered
                  .filter((order) => order.status === column)
                  .map((order) => (
                    <div
                      key={order.id}
                      draggable
                      onDragStart={() => setDraggingId(order.id)}
                      onDragEnd={() => setDraggingId(null)}
                      onClick={() => setSelectedOrder(order)}
                      className={cn(
                        "cursor-pointer rounded-xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-3 transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-md",
                        draggingId === order.id && "scale-[0.98] shadow-lg",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-sm font-semibold text-slate-800">{order.id}</p>
                        <StatusPill
                          label={order.type}
                          tone={order.type === "delivery" ? "blue" : order.type === "dine-in" ? "amber" : order.type === "drive-through" ? "red" : "green"}
                        />
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2">{order.items.join(" • ")}</p>
                      <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-semibold", order.elapsedSec > 900 ? "text-red-600" : "text-orange-600")}>
                        <Timer className={cn("h-3.5 w-3.5", order.elapsedSec > 900 && "animate-pulse")} /> {Math.floor(order.elapsedSec / 60)}m {order.elapsedSec % 60}s
                      </p>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {column === "Incoming" ? (
                          <>
                            <Button size="sm" className="h-7 rounded-lg bg-emerald-600 transition-all duration-300 hover:scale-[1.02] hover:bg-emerald-700 active:scale-[0.98]" onClick={(e) => { e.stopPropagation(); moveOrder(order.id, "Preparing"); }}>
                              <Check className="mr-1 h-3.5 w-3.5" /> Accept
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 rounded-lg transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" onClick={(e) => { e.stopPropagation(); moveOrder(order.id, "Completed"); }}>
                              <CircleX className="mr-1 h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        ) : null}
                        {column === "Preparing" ? (
                          <Button size="sm" className="h-7 rounded-lg bg-amber-500 transition-all duration-300 hover:scale-[1.02] hover:bg-amber-600 active:scale-[0.98]" onClick={(e) => { e.stopPropagation(); moveOrder(order.id, "Ready"); }}>
                            <ChefHat className="mr-1 h-3.5 w-3.5" /> Mark Ready
                          </Button>
                        ) : null}
                        {column === "Ready" ? (
                          <Button size="sm" className="h-7 rounded-lg bg-sky-600 transition-all duration-300 hover:scale-[1.02] hover:bg-sky-700 active:scale-[0.98]" onClick={(e) => { e.stopPropagation(); moveOrder(order.id, "Completed"); }}>
                            <Truck className="mr-1 h-3.5 w-3.5" /> Dispatch / Serve
                          </Button>
                        ) : null}
                        {column === "Completed" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CircleCheck className="h-3.5 w-3.5" /> Completed</span>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>

        <AnimatePresence>
          {selectedOrder ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm"
              onClick={() => setSelectedOrder(null)}
            >
              <motion.div
                initial={{ x: 80 }}
                animate={{ x: 0 }}
                exit={{ x: 80 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="absolute right-0 top-0 h-full w-full max-w-[440px] bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="border-b p-4">
                  <p className="text-lg font-bold text-slate-800">{selectedOrder.id}</p>
                  <p className="text-sm text-slate-500">{selectedOrder.guest}</p>
                </div>
                <div className="space-y-4 p-4 text-sm text-slate-600">
                  <div>
                    <p className="mb-1 font-semibold text-slate-800">Items</p>
                    <ul className="space-y-1 rounded-xl bg-slate-50 p-3">
                      {selectedOrder.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-slate-800">Payment</p>
                    <div className="rounded-xl border border-slate-100 p-3">Paid via UPI • Rs 0 pending</div>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-slate-800">Status History</p>
                    <div className="space-y-2 rounded-xl border border-slate-100 p-3">
                      <p>Incoming • Created 2m ago</p>
                      <p>Preparing • Assigned to kitchen</p>
                      <p>Ready • Awaiting serve/dispatch</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </OwnerPanelLayout>
  );
};

export default OwnerLiveOrders;
