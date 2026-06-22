import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AnimatePresence, motion } from "framer-motion";
import { Bike, QrCode, Sparkles, Timer, Truck, UserRound } from "lucide-react";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type LogisticsStatus = "queued" | "packing" | "ready" | "handoff";

type LogisticsOrder = {
  id: string;
  title: string;
  mode: "Pickup" | "Drive" | "Delivery";
  status: LogisticsStatus;
  courier: string;
  etaMinutes: number;
  delayed: boolean;
};

const seed: LogisticsOrder[] = [
  { id: "TD-1", title: "Takeaway #41", mode: "Pickup", status: "packing", courier: "Counter", etaMinutes: 6, delayed: false },
  { id: "TD-2", title: "Drive Through #42", mode: "Drive", status: "ready", courier: "Lane 2", etaMinutes: 2, delayed: false },
  { id: "TD-3", title: "Takeaway #43", mode: "Pickup", status: "queued", courier: "Counter", etaMinutes: 14, delayed: true },
  { id: "TD-4", title: "Delivery #44", mode: "Delivery", status: "handoff", courier: "Rider Aman", etaMinutes: 18, delayed: false },
];

const stages: LogisticsStatus[] = ["queued", "packing", "ready", "handoff"];

const tone: Record<LogisticsStatus, string> = {
  queued: "bg-slate-50 text-slate-700 border-slate-100",
  packing: "bg-orange-50 text-orange-700 border-orange-100",
  ready: "bg-emerald-50 text-emerald-700 border-emerald-100",
  handoff: "bg-sky-50 text-sky-700 border-sky-100",
};

const stageTitle: Record<LogisticsStatus, string> = {
  queued: "Queued",
  packing: "Packing",
  ready: "Ready",
  handoff: "Handoff",
};

const stageHint: Record<LogisticsStatus, string> = {
  queued: "Waiting to be packed",
  packing: "Staff are preparing it",
  ready: "Ready at the counter",
  handoff: "Going to rider or guest",
};

const KdsColumn = ({ stage, count, children, isActiveDrop }: { stage: LogisticsStatus; count: number; children: React.ReactNode; isActiveDrop: boolean }) => {
  const { setNodeRef } = useDroppable({ id: stage });

  return (
    <motion.section
      ref={setNodeRef}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn(
        "min-h-[520px] overflow-hidden rounded-3xl border border-slate-100 bg-white p-3 shadow-lg shadow-slate-200/45",
        isActiveDrop && "ring-2 ring-orange-300/70",
      )}
    >
      <div className={cn("flex items-center justify-between rounded-2xl border px-3 py-2", tone[stage])}>
        <div>
          <p className="text-sm font-semibold">{stageTitle[stage]}</p>
          <p className="text-[11px] text-current/70">{stageHint[stage]}</p>
        </div>
        <Badge className="rounded-full border border-white/60 bg-white/75 text-xs text-slate-700">{count}</Badge>
      </div>

      <div className="mt-3 space-y-3">{children}</div>
    </motion.section>
  );
};

const KdsOrderCard = ({ order, dragging }: { order: LogisticsOrder; dragging?: boolean }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: order.id });
  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  return (
    <motion.article
      ref={setNodeRef}
      style={style}
      layout
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      {...listeners}
      {...attributes}
      className={cn(
        "cursor-grab rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm transition-all active:cursor-grabbing",
        (isDragging || dragging) && "z-50 rotate-1 scale-[1.02] border-orange-300 shadow-xl shadow-orange-100/70",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{order.title}</p>
          <p className="text-xs text-slate-500">{order.mode}</p>
        </div>
        <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px] capitalize", tone[order.status])}>{order.status}</Badge>
      </div>

      <div className="mt-3 grid gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1">
          {order.mode === "Drive" ? <Bike className="h-3.5 w-3.5 text-orange-500" /> : <Truck className="h-3.5 w-3.5 text-orange-500" />}
          {order.mode}
        </span>
        <span className="inline-flex items-center gap-1">
          <UserRound className="h-3.5 w-3.5 text-orange-500" />
          {order.courier}
        </span>
        <span className="inline-flex items-center gap-1">
          <Timer className="h-3.5 w-3.5 text-orange-500" />
          ETA {order.etaMinutes}m
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button variant="outline" className="h-8 rounded-xl border-orange-100 text-xs hover:bg-orange-50">
          <QrCode className="mr-1.5 h-3.5 w-3.5" /> Verify QR
        </Button>
        {order.delayed ? <span className="rounded-full bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">Delayed</span> : null}
      </div>
    </motion.article>
  );
};

const RestaurantStaffTakeaway = () => {
  const [list, setList] = useState(seed);
  const [dragId, setDragId] = useState<string | null>(null);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
  );

  const grouped = useMemo(() => stages.map((stage) => ({ stage, items: list.filter((item) => item.status === stage) })), [list]);
  const delayedCount = list.filter((item) => item.delayed).length;
  const activeOrder = useMemo(() => list.find((item) => item.id === dragId) ?? null, [list, dragId]);
  const openOrder = useMemo(() => list.find((item) => item.id === openOrderId) ?? null, [list, openOrderId]);

  const updateStatus = (id: string, status: LogisticsStatus) => {
    setList((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const onDragStart = (event: DragStartEvent) => {
    setDragId(String(event.active.id));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const orderId = String(event.active.id);
    const target = event.over?.id;
    if (target && stages.includes(target as LogisticsStatus)) {
      updateStatus(orderId, target as LogisticsStatus);
    }
    setDragId(null);
  };

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Takeaway & Drive">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Logistics Console
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Takeaway & Drive</h1>
                <p className="mt-1 text-sm text-slate-500">Drag any card with touch or mouse to move it between queue, packing, ready, and handoff.</p>
              </div>
              <div className={cn("rounded-2xl border px-3 py-2 text-xs font-semibold", delayedCount ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700")}>
                {delayedCount ? `${delayedCount} delayed alerts` : "All on time"}
              </div>
            </div>
          </section>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
              {grouped.map((group, colIdx) => (
                <motion.div key={group.stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: colIdx * 0.04 }}>
                  <KdsColumn stage={group.stage} count={group.items.length} isActiveDrop={dragId !== null}>
                    <AnimatePresence>
                      {group.items.map((order) => (
                        <motion.div key={order.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                          <div onClick={() => setOpenOrderId(order.id)}>
                            <KdsOrderCard order={order} />
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </KdsColumn>
                </motion.div>
              ))}
            </div>

            <DragOverlay>{activeOrder ? <KdsOrderCard order={activeOrder} dragging /> : null}</DragOverlay>
          </DndContext>
        </div>

        <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && setOpenOrderId(null)}>
          <SheetContent side="right" className="w-full max-w-[520px] border-l border-orange-100 bg-white/95 p-0 shadow-2xl shadow-slate-300/40 backdrop-blur-xl sm:max-w-[520px]">
            {openOrder ? (
              <div className="flex h-full flex-col">
                <SheetHeader className="border-b border-orange-100 px-5 py-4">
                  <SheetTitle className="text-xl text-slate-900">{openOrder.title}</SheetTitle>
                  <p className="text-sm text-slate-500">
                    {openOrder.mode} • {openOrder.courier}
                  </p>
                </SheetHeader>

                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-slate-100 bg-white p-3">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Status</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700 capitalize">{openOrder.status}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-100 bg-white p-3">
                      <p className="text-xs uppercase tracking-wide text-slate-400">ETA</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">{openOrder.etaMinutes} min</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Live Details</p>
                    <div className="mt-3 space-y-2 text-sm text-slate-600">
                      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span>Order</span>
                        <span className="font-semibold text-slate-800">{openOrder.title}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span>Courier</span>
                        <span className="font-semibold text-slate-800">{openOrder.courier}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span>Mode</span>
                        <span className="font-semibold text-slate-800">{openOrder.mode}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span>Delayed</span>
                        <span className="font-semibold text-slate-800">{openOrder.delayed ? "Yes" : "No"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Quick Actions</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button variant="outline" className="rounded-xl border-orange-100 hover:bg-orange-50">Mark Ready</Button>
                      <Button variant="outline" className="rounded-xl border-orange-100 hover:bg-orange-50">Print Slip</Button>
                      <Button variant="outline" className="rounded-xl border-orange-100 hover:bg-orange-50">Call Rider</Button>
                      <Button variant="outline" className="rounded-xl border-orange-100 hover:bg-orange-50">Add Note</Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </SheetContent>
        </Sheet>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTakeaway;