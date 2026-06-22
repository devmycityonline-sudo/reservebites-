import { useEffect, useMemo, useState } from "react";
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
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BellRing,
  ChefHat,
  CircleCheck,
  Clock3,
  Flame,
  GripVertical,
  MoreHorizontal,
  Printer,
  Sparkles,
  Truck,
  UserCircle2,
} from "lucide-react";
import { toast } from "sonner";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const stages = ["New", "Accepted", "Preparing", "Ready", "Dispatched", "Completed"] as const;

type StageKey = (typeof stages)[number];
type Priority = "high" | "medium" | "low";

type KdsOrder = {
  id: string;
  stage: StageKey;
  ticket: string;
  customer: string;
  orderType: "Dine-in" | "Takeaway" | "Delivery";
  payment: "Paid" | "Pending";
  value: number;
  etaMinutes: number;
  elapsedMinutes: number;
  priority: Priority;
  chef: string;
  chefInitials: string;
  items: Array<{ name: string; qty: number; done: boolean }>;
  tags: string[];
  allergens: string[];
  notes: string;
  activity: string[];
};

const initialOrders: KdsOrder[] = [
  {
    id: "KDS-901",
    stage: "New",
    ticket: "#901",
    customer: "Aarav M",
    orderType: "Dine-in",
    payment: "Paid",
    value: 1420,
    etaMinutes: 16,
    elapsedMinutes: 2,
    priority: "high",
    chef: "Chef Nidhi",
    chefInitials: "CN",
    items: [
      { name: "Paneer Tikka", qty: 2, done: false },
      { name: "Butter Naan", qty: 4, done: false },
      { name: "Mango Lassi", qty: 2, done: false },
    ],
    tags: ["VIP", "No onion"],
    allergens: ["Dairy"],
    notes: "Serve starters first, then mains after 10 min.",
    activity: ["Order created", "Kitchen ticket synced", "Chef assignment pending"],
  },
  {
    id: "KDS-902",
    stage: "Accepted",
    ticket: "#902",
    customer: "Meera P",
    orderType: "Takeaway",
    payment: "Paid",
    value: 720,
    etaMinutes: 12,
    elapsedMinutes: 6,
    priority: "medium",
    chef: "Chef Arjun",
    chefInitials: "CA",
    items: [
      { name: "Veg Biryani", qty: 1, done: true },
      { name: "Raita", qty: 1, done: false },
    ],
    tags: ["Express"],
    allergens: [],
    notes: "Pack cutlery and tissue.",
    activity: ["Order accepted", "Rice prep started", "Packaging queued"],
  },
  {
    id: "KDS-903",
    stage: "Preparing",
    ticket: "#903",
    customer: "Kabir S",
    orderType: "Delivery",
    payment: "Pending",
    value: 980,
    etaMinutes: 18,
    elapsedMinutes: 11,
    priority: "high",
    chef: "Chef Isha",
    chefInitials: "CI",
    items: [
      { name: "Pasta Alfredo", qty: 1, done: false },
      { name: "Garlic Bread", qty: 1, done: true },
    ],
    tags: ["COD", "Call on arrival"],
    allergens: ["Gluten", "Dairy"],
    notes: "Reduce pepper, extra cheese.",
    activity: ["Order accepted", "Sauce station started", "Courier slot reserved"],
  },
  {
    id: "KDS-904",
    stage: "Ready",
    ticket: "#904",
    customer: "Riya D",
    orderType: "Takeaway",
    payment: "Paid",
    value: 560,
    etaMinutes: 5,
    elapsedMinutes: 15,
    priority: "low",
    chef: "Chef Vikram",
    chefInitials: "CV",
    items: [
      { name: "Masala Dosa", qty: 2, done: true },
      { name: "Filter Coffee", qty: 2, done: true },
    ],
    tags: ["Counter Pickup"],
    allergens: [],
    notes: "Customer waiting at front desk.",
    activity: ["Order prepared", "Quality check complete", "Pickup alert sent"],
  },
  {
    id: "KDS-905",
    stage: "Dispatched",
    ticket: "#905",
    customer: "Dev R",
    orderType: "Delivery",
    payment: "Paid",
    value: 1310,
    etaMinutes: 24,
    elapsedMinutes: 19,
    priority: "medium",
    chef: "Chef Nidhi",
    chefInitials: "CN",
    items: [
      { name: "Thai Curry", qty: 1, done: true },
      { name: "Jasmine Rice", qty: 1, done: true },
    ],
    tags: ["Rider: Akash"],
    allergens: ["Peanut"],
    notes: "Ring the bell twice.",
    activity: ["Packed", "Dispatched", "Courier tracking active"],
  },
  {
    id: "KDS-906",
    stage: "Completed",
    ticket: "#906",
    customer: "Sana A",
    orderType: "Dine-in",
    payment: "Paid",
    value: 850,
    etaMinutes: 0,
    elapsedMinutes: 23,
    priority: "low",
    chef: "Chef Arjun",
    chefInitials: "CA",
    items: [
      { name: "Dal Makhani", qty: 1, done: true },
      { name: "Jeera Rice", qty: 1, done: true },
    ],
    tags: ["Guest feedback: Great"],
    allergens: [],
    notes: "Completed and cleared.",
    activity: ["Served", "Payment captured", "Closed"],
  },
];

const stageTone: Record<StageKey, string> = {
  New: "from-orange-100/90 to-orange-50 border-orange-200 text-orange-700",
  Accepted: "from-amber-100/90 to-amber-50 border-amber-200 text-amber-800",
  Preparing: "from-violet-100/90 to-violet-50 border-violet-200 text-violet-700",
  Ready: "from-emerald-100/90 to-emerald-50 border-emerald-200 text-emerald-700",
  Dispatched: "from-sky-100/90 to-sky-50 border-sky-200 text-sky-700",
  Completed: "from-slate-100/90 to-slate-50 border-slate-200 text-slate-700",
};

const priorityTone: Record<Priority, string> = {
  high: "bg-red-500",
  medium: "bg-amber-500",
  low: "bg-emerald-500",
};

const pulseStage: StageKey[] = ["New", "Preparing"];

const KdsColumn = ({
  stage,
  count,
  children,
  isActiveDrop,
}: {
  stage: StageKey;
  count: number;
  children: React.ReactNode;
  isActiveDrop: boolean;
}) => {
  const { setNodeRef } = useDroppable({ id: stage });

  return (
    <motion.div
      ref={setNodeRef}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
     className={cn(
  "relative w-[340px] min-w-[340px] max-w-[340px] h-full min-h-[560px] overflow-y-auto overflow-x-hidden rounded-3xl [scrollbar-width:none][-ms-overflow-style:none][&::-webkit-scrollbar]:hidden border border-white/70 bg-white/75 shadow-xl shadow-slate-200/50 backdrop-blur-xl",
)}
    >
      <div className={cn("sticky top-0 z-10 border-b bg-gradient-to-r px-4 py-3 backdrop-blur", stageTone[stage])}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold">{stage}</p>
            {pulseStage.includes(stage) ? (
              <motion.span
                animate={{ opacity: [0.35, 0.9, 0.35] }}
                transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
                className="h-2 w-2 rounded-full bg-orange-500"
              />
            ) : null}
          </div>
          <Badge className="rounded-full border border-white/60 bg-white/70 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {count}
          </Badge>
        </div>
      </div>

      <div className="space-y-3 p-3">{children}</div>
    </motion.div>
  );
};

const KdsOrderCard = ({
  order,
  dragging,
  onOpen,
  onAction,
}: {
  order: KdsOrder;
  dragging?: boolean;
  onOpen?: () => void;
  onAction?: (action: string) => void;
}) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({ id: order.id });
  const style = transform
    ? {
        transform: CSS.Translate.toString(transform),
      }
    : undefined;

  const progressDone = order.items.filter((item) => item.done).length;
  const progressPct = Math.round((progressDone / Math.max(1, order.items.length)) * 100);
  const urgent = order.priority === "high" || order.elapsedMinutes > order.etaMinutes;

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      layout
      whileHover={{ y: -4, rotateX: 1.5, rotateY: -1.5 }}
      whileTap={{ scale: 0.985 }}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen?.();
        }
      }}
      {...listeners}
      {...attributes}
      className={cn(
        "group relative cursor-grab overflow-hidden rounded-3xl border border-white/70 bg-white p-4 shadow-lg shadow-slate-200/55 transition-all duration-[250ms] active:cursor-grabbing",
        "before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.12),transparent_45%)]",
        (isDragging || dragging) && "z-50 rotate-2 scale-[1.02] border-orange-300 shadow-2xl shadow-orange-200/70",
      )}
      onClick={onOpen}
    >
      <div className={cn("absolute left-0 top-0 h-full w-1.5", priorityTone[order.priority])} />

      <div ref={setActivatorNodeRef} className="relative flex items-start justify-between gap-3 pl-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{order.ticket}</p>
          <p className="text-xs text-slate-500">{order.customer}</p>
        </div>
        <GripVertical className="h-4 w-4 text-slate-300" />
      </div>

      <div className="relative mt-3 flex flex-wrap items-center gap-2 pl-2">
        <Badge className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700">{order.orderType}</Badge>
        <Badge className={cn("rounded-full border px-2 py-0.5 text-[11px]", order.payment === "Paid" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700")}>
          {order.payment}
        </Badge>
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700">
          <Clock3 className="h-3 w-3" /> {order.etaMinutes}m ETA
        </span>
      </div>

      <div className="relative mt-3 pl-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Progress</span>
          <span>{progressPct}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="h-full rounded-full bg-gradient-to-r from-orange-400 to-orange-500"
          />
        </div>
      </div>

      <div className="relative mt-3 space-y-1.5 pl-2">
        {order.items.slice(0, 2).map((item) => (
          <div key={item.name} className="flex items-center justify-between text-xs text-slate-600">
            <span className="truncate">{item.name}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium">x{item.qty}</span>
          </div>
        ))}
      </div>

      <div className="relative mt-3 flex items-center justify-between pl-2">
        <div className="flex items-center gap-2">
          <Avatar className="h-6 w-6 border border-orange-100">
            <AvatarFallback className="bg-orange-50 text-[10px] text-orange-700">{order.chefInitials}</AvatarFallback>
          </Avatar>
          <span className="text-xs text-slate-600">{order.chef}</span>
        </div>
        <span className="text-xs font-semibold text-slate-700">Rs {order.value}</span>
      </div>

      <div className="relative mt-3 flex items-center justify-between pl-2">
        <div className="flex flex-wrap gap-1.5">
          {order.allergens.map((allergen) => (
            <span key={allergen} className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-700">
              <AlertTriangle className="h-2.5 w-2.5" /> {allergen}
            </span>
          ))}
        </div>
        {urgent ? (
          <motion.span
            animate={{ scale: [1, 1.07, 1] }}
            transition={{ repeat: Infinity, duration: 1.3 }}
            className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700"
          >
            <Flame className="h-2.5 w-2.5" /> Urgent
          </motion.span>
        ) : null}
      </div>

      {onAction ? (
        <div className="relative mt-3 pl-2" onClick={(event) => event.stopPropagation()}>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="h-8 w-full justify-between rounded-xl border-orange-100 bg-white text-xs hover:bg-orange-50">
                Quick actions
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 rounded-2xl border-orange-100 p-2">
              {[
                "Assign chef",
                "Mark priority",
                "Add kitchen note",
                "Print receipt",
                "Call waiter",
                "Split item prep",
                "Mark item unavailable",
                "Delay order",
                "Set prep timer",
                "Ready notification",
              ].map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => onAction(action)}
                  className="block w-full rounded-lg px-2.5 py-2 text-left text-xs text-slate-600 transition-colors duration-[250ms] hover:bg-orange-50 hover:text-orange-700"
                >
                  {action}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
      ) : null}
    </motion.div>
  );
};

const KdsSkeleton = () => (
  <div className="flex gap-4 overflow-x-auto pb-2">
    {[0, 1, 2, 3].map((idx) => (
      <div key={idx} className="w-[320px] shrink-0 rounded-3xl border border-slate-100 bg-white p-4">
        <div className="h-10 animate-pulse rounded-2xl bg-slate-100" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((card) => (
            <div key={card} className="h-40 animate-pulse rounded-2xl bg-gradient-to-r from-slate-100 to-slate-50" />
          ))}
        </div>
      </div>
    ))}
  </div>
);

const RestaurantStaffLiveOrders = () => {
  const [orders, setOrders] = useState(initialOrders);
  const [dragId, setDragId] = useState<string | null>(null);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [readyPulseId, setReadyPulseId] = useState<string | null>(null);
  const [hydrating, setHydrating] = useState(true);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }));

  useEffect(() => {
    const id = window.setTimeout(() => setHydrating(false), 650);
    return () => window.clearTimeout(id);
  }, []);

  const grouped = useMemo(
    () => stages.map((stage) => ({ stage, orders: orders.filter((order) => order.stage === stage) })),
    [orders],
  );

  const activeOrder = useMemo(() => orders.find((order) => order.id === dragId) ?? null, [orders, dragId]);
  const openOrder = useMemo(() => orders.find((order) => order.id === openOrderId) ?? null, [orders, openOrderId]);

  const moveOrder = (orderId: string, stage: StageKey) => {
    setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, stage, activity: [`Moved to ${stage}`, ...order.activity] } : order)));
    if (stage === "Completed") {
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.82 }, colors: ["#F97316", "#FDBA74", "#FACC15", "#10B981"] });
      setReadyPulseId(orderId);
      window.setTimeout(() => setReadyPulseId(null), 1100);
      toast.success("Order completed");
    }
  };

  const onDragStart = (event: DragStartEvent) => {
    setDragId(String(event.active.id));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const orderId = String(event.active.id);
    const target = event.over?.id;
    if (target && stages.includes(target as StageKey)) {
      moveOrder(orderId, target as StageKey);
    }
    setDragId(null);
  };

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Live Orders / KDS">
      <AppPageTransition>
        <div className="space-y-6">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45"
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.16),transparent_35%)]" />
            <div className="relative flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Kitchen Operations Grid
                </p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-900">Live Orders / KDS</h1>
                <p className="mt-1 text-sm text-slate-500">Enterprise workflow board with drag physics, status pulses, and a real-time command flow.</p>
              </div>
              <div className="flex items-center gap-2 rounded-2xl border border-orange-100 bg-orange-50/70 px-3 py-2 text-xs font-semibold text-orange-700">
                <BellRing className="h-4 w-4" />
                {orders.filter((item) => item.stage !== "Completed").length} active tickets
              </div>
            </div>
          </motion.section>

          {hydrating ? (
            <KdsSkeleton />
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
    <div
  className="
    h-[calc(100vh-260px)]
    overflow-x-auto
    overflow-y-auto
    pb-2
    pr-2
    pos-scrollbar
    [scrollbar-width:none]
    [-ms-overflow-style:none]
    [&::-webkit-scrollbar]:hidden
  "
>
<div className="flex gap-5 items-start w-max">
                  {grouped.map((group, idx) => (
                    <motion.div key={group.stage} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: idx * 0.04 }}>
                      <KdsColumn stage={group.stage} count={group.orders.length} isActiveDrop={dragId !== null}>
                        <AnimatePresence mode="popLayout">
                          {group.orders.map((order) => (
                            <motion.div key={order.id} layout transition={{ duration: 0.25 }} className={cn(readyPulseId === order.id && "animate-pulse")}>
                              <KdsOrderCard
                                order={order}
                                onOpen={() => setOpenOrderId(order.id)}
                                onAction={(action) => toast.success(`${action} - ${order.ticket}`)}
                              />
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </KdsColumn>
                    </motion.div>
                  ))}
                </div>
              </div>

              <DragOverlay>
                {activeOrder ? <KdsOrderCard order={activeOrder} dragging /> : null}
              </DragOverlay>
            </DndContext>
          )}
        </div>

        <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && setOpenOrderId(null)}>
          <SheetContent
            side="right"
            className="w-full max-w-[560px] border-l border-orange-100 bg-white/90 p-0 shadow-2xl shadow-slate-300/40 backdrop-blur-xl sm:max-w-[560px]"
          >
            {openOrder ? (
              <div className="flex h-full flex-col">
                <SheetHeader className="border-b border-orange-100 px-5 py-4">
                  <SheetTitle className="text-xl text-slate-900">Order {openOrder.ticket}</SheetTitle>
                  <p className="text-sm text-slate-500">{openOrder.customer} • {openOrder.orderType}</p>
                </SheetHeader>

                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-slate-100 bg-white p-3">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Payment</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">{openOrder.payment}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-100 bg-white p-3">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Order Value</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">Rs {openOrder.value}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Preparation Tracking</p>
                    <div className="mt-3 space-y-2">
                      {openOrder.items.map((item) => (
                        <div key={item.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                          <span>{item.name}</span>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            x{item.qty} {item.done ? <CircleCheck className="h-3.5 w-3.5 text-emerald-600" /> : null}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Kitchen Notes</p>
                    <p className="mt-2 text-sm text-slate-600">{openOrder.notes}</p>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Assigned Staff</p>
                    <div className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                      <UserCircle2 className="h-4 w-4 text-orange-500" />
                      {openOrder.chef}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Live Activity Log</p>
                    <div className="mt-3 space-y-2">
                      {openOrder.activity.map((entry, idx) => (
                        <div key={`${entry}-${idx}`} className="flex items-center gap-2 text-sm text-slate-600">
                          <span className="h-2 w-2 rounded-full bg-orange-400" />
                          {entry}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-orange-100 bg-white/80 p-4 backdrop-blur">
                  <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">
                    <ChefHat className="mr-2 h-4 w-4" /> Assign Chef
                  </Button>
                  <Button variant="outline" className="rounded-xl border-slate-200 hover:bg-orange-50">
                    <Printer className="mr-2 h-4 w-4" /> Print Receipt
                  </Button>
                  <Button variant="outline" className="rounded-xl border-slate-200 hover:bg-orange-50">
                    <Truck className="mr-2 h-4 w-4" /> Notify Dispatch
                  </Button>
                  <Button variant="outline" className="rounded-xl border-slate-200 hover:bg-orange-50">
                    <BellRing className="mr-2 h-4 w-4" /> Call Waiter
                  </Button>
                </div>
              </div>
            ) : null}
          </SheetContent>
        </Sheet>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffLiveOrders;
