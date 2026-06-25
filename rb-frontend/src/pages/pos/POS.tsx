import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type OrderType = "dine" | "takeaway" | "drive";
type PaymentMethod = "cash" | "card" | "split";
type VegType = "veg" | "nonveg" | "vegan";
type TableStatus = "free" | "occupied" | "reserved" | "inactive";

type Table = {
  id: number;
  label: string;
  capacity: number;
  status: TableStatus;
  section: string;
};

type MenuItem = {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  vegType: VegType;
  available: boolean;
  prepTime: string;
  accent: string;
  image: string;
};

type CartItem = MenuItem & { qty: number; notes: string };

type ActiveOrder = {
  id: string;
  title: string;
  orderType: OrderType;
  tableLabel: string;
  customerLabel: string;
  itemCount: number;
  total: number;
  elapsed: number;
  items: Array<{ menuId: number; qty: number }>;
};

const orderTypes: Array<{ id: OrderType; label: string; hint: string }> = [
  { id: "dine", label: "Dine-In", hint: "Floor tables" },
  { id: "takeaway", label: "Takeaway", hint: "Counter pickup" },
  { id: "drive", label: "Drive-Through", hint: "Lane token" },
];

const categories = ["All", "Starters", "Mains", "Breads", "Beverages", "Desserts", "Specials"];

const initialTables: Table[] = [
  { id: 1, label: "T1", capacity: 2, status: "free", section: "Window" },
  { id: 2, label: "T2", capacity: 4, status: "occupied", section: "Main" },
  { id: 3, label: "T3", capacity: 6, status: "reserved", section: "Main" },
  { id: 4, label: "T4", capacity: 4, status: "free", section: "Patio" },
  { id: 5, label: "T5", capacity: 2, status: "inactive", section: "Patio" },
  { id: 6, label: "T6", capacity: 4, status: "free", section: "Main" },
  { id: 7, label: "T7", capacity: 8, status: "occupied", section: "Hall" },
  { id: 8, label: "T8", capacity: 4, status: "free", section: "Window" },
  { id: 9, label: "T9", capacity: 2, status: "reserved", section: "Hall" },
  { id: 10, label: "T10", capacity: 6, status: "free", section: "Main" },
  { id: 11, label: "T11", capacity: 4, status: "free", section: "Patio" },
  { id: 12, label: "T12", capacity: 2, status: "occupied", section: "Window" },
];

const menuSeed: MenuItem[] = [
  { id: 101, name: "Paneer Tikka", description: "Smoky, charred, and finished with mint oil", price: 240, category: "Starters", vegType: "veg", available: true, prepTime: "12 min", accent: "from-orange-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=400&h=300&fit=crop&auto=format" },
  { id: 102, name: "Chicken 65", description: "Crispy fried bites with curry leaf tempering", price: 280, category: "Starters", vegType: "nonveg", available: true, prepTime: "14 min", accent: "from-rose-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?w=400&h=300&fit=crop&auto=format" },
  { id: 103, name: "Manchow Soup", description: "Hearty broth with crunchy garlic toppings", price: 160, category: "Starters", vegType: "vegan", available: true, prepTime: "8 min", accent: "from-amber-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1547592180-85f173990554?w=400&h=300&fit=crop&auto=format" },
  { id: 104, name: "Dal Tadka", description: "Slow-cooked lentils with cumin and ghee", price: 190, category: "Mains", vegType: "veg", available: true, prepTime: "16 min", accent: "from-orange-100 via-amber-50 to-white", image: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=400&h=300&fit=crop&auto=format" },
  { id: 105, name: "Butter Chicken", description: "Creamy tomato gravy, signature house finish", price: 320, category: "Mains", vegType: "nonveg", available: true, prepTime: "18 min", accent: "from-rose-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=400&h=300&fit=crop&auto=format" },
  { id: 106, name: "Veg Handi", description: "Seasonal vegetables in a rich handi sauce", price: 260, category: "Mains", vegType: "veg", available: false, prepTime: "0 min", accent: "from-slate-100 via-slate-50 to-white", image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=400&h=300&fit=crop&auto=format" },
  { id: 107, name: "Tandoori Roti", description: "Freshly stretched, blistered, and soft", price: 35, category: "Breads", vegType: "veg", available: true, prepTime: "5 min", accent: "from-orange-100 via-yellow-50 to-white", image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&h=300&fit=crop&auto=format" },
  { id: 108, name: "Garlic Naan", description: "Buttery naan with roasted garlic and coriander", price: 55, category: "Breads", vegType: "veg", available: true, prepTime: "6 min", accent: "from-orange-100 via-amber-50 to-white", image: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400&h=300&fit=crop&auto=format" },
  { id: 109, name: "Mango Lassi", description: "Chilled yogurt drink with ripe mango pulp", price: 120, category: "Beverages", vegType: "veg", available: true, prepTime: "3 min", accent: "from-amber-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=400&h=300&fit=crop&auto=format" },
  { id: 110, name: "Masala Coke", description: "Citrusy, spiced, and extremely refreshing", price: 90, category: "Beverages", vegType: "vegan", available: true, prepTime: "2 min", accent: "from-orange-100 via-amber-50 to-white", image: "https://images.unsplash.com/photo-1527960471264-932f39eb5846?w=400&h=300&fit=crop&auto=format" },
  { id: 111, name: "Gulab Jamun", description: "Warm syrup-soaked milk dumplings", price: 110, category: "Desserts", vegType: "veg", available: true, prepTime: "4 min", accent: "from-orange-100 via-rose-50 to-white", image: "https://images.unsplash.com/photo-1666985214986-f9408b0b3b8e?w=400&h=300&fit=crop&auto=format" },
  { id: 112, name: "Brownie Sizzler", description: "Hot brownie with ice cream and chocolate sauce", price: 180, category: "Desserts", vegType: "veg", available: true, prepTime: "7 min", accent: "from-amber-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1564355808539-22fda35bed7e?w=400&h=300&fit=crop&auto=format" },
  { id: 113, name: "Chef's Special Platter", description: "Three-course tasting plate for quick service", price: 460, category: "Specials", vegType: "nonveg", available: true, prepTime: "20 min", accent: "from-orange-100 via-rose-50 to-white", image: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=400&h=300&fit=crop&auto=format" },
  { id: 114, name: "Seasonal Thali", description: "Balanced vegetarian thali with daily rotation", price: 350, category: "Specials", vegType: "veg", available: true, prepTime: "15 min", accent: "from-emerald-100 via-orange-50 to-white", image: "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=400&h=300&fit=crop&auto=format" },
];

const activeOrdersSeed: ActiveOrder[] = [
  { id: "rb-1001", title: "Table 2", orderType: "dine", tableLabel: "T2", customerLabel: "Anita", itemCount: 4, total: 920, elapsed: 11, items: [{ menuId: 104, qty: 2 }, { menuId: 107, qty: 2 }] },
  { id: "rb-1002", title: "Table 7", orderType: "dine", tableLabel: "T7", customerLabel: "Corporate lunch", itemCount: 6, total: 1540, elapsed: 27, items: [{ menuId: 105, qty: 2 }, { menuId: 108, qty: 4 }] },
  { id: "rb-1003", title: "Takeaway", orderType: "takeaway", tableLabel: "Counter", customerLabel: "Rahul", itemCount: 3, total: 510, elapsed: 6, items: [{ menuId: 101, qty: 1 }, { menuId: 109, qty: 2 }] },
];

const formatCurrency = (value: number) => `₹${value.toLocaleString("en-IN")}`;

const formatClock = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);

const highlight = (label: string, query: string) => {
  if (!query) return label;
  const index = label.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) return label;
  const before = label.slice(0, index);
  const match = label.slice(index, index + query.length);
  const after = label.slice(index + query.length);
  return (
    <>
      {before}
      <span className="text-orange-500">{match}</span>
      {after}
    </>
  );
};

const POS: React.FC = () => {
  const [orderType, setOrderType] = useState<OrderType>("dine");
  const [tables, setTables] = useState<Table[]>(initialTables);
  const [selectedTableId, setSelectedTableId] = useState<number | null>(2);
  const [takeawayName, setTakeawayName] = useState("Rahul");
  const [driveToken, setDriveToken] = useState("12");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [splitPeople, setSplitPeople] = useState(2);
  const [splitCustom, setSplitCustom] = useState(false);
  const [splitAmounts, setSplitAmounts] = useState<number[]>([0, 0]);
  const [cashReceived, setCashReceived] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [animatedGrandTotal, setAnimatedGrandTotal] = useState(0);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const cashRef = useRef<HTMLInputElement | null>(null);

  const selectedTable = useMemo(() => tables.find((table) => table.id === selectedTableId) ?? null, [selectedTableId, tables]);

  const selectedOrderLabel =
    orderType === "dine"
      ? selectedTable
        ? `${selectedTable.label} • ${selectedTable.capacity}`
        : "Select a table"
      : orderType === "takeaway"
        ? takeawayName
          ? `Takeaway • ${takeawayName}`
          : "Takeaway order"
        : driveToken
          ? `Drive-Through • Token ${driveToken}`
          : "Drive-Through order";

  const filteredMenu = useMemo(() => {
    return menuSeed.filter((item) => {
      const matchesQuery = !search || `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = category === "All" || item.category === category;
      return matchesQuery && matchesCategory;
    });
  }, [category, search]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.qty, 0), [cart]);
  const gst = Math.round(subtotal * 0.05);
  const grandTotal = subtotal + gst;
  const change = paymentMethod === "cash" ? Math.max(Number(cashReceived || 0) - grandTotal, 0) : 0;
  const shortBy = paymentMethod === "cash" ? Math.max(grandTotal - Number(cashReceived || 0), 0) : 0;
  const canConfirm = cart.length > 0 && (orderType !== "dine" || selectedTableId !== null) && !(paymentMethod === "cash" && shortBy > 0) && !processing;

  useEffect(() => {
    const start = window.setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => window.clearInterval(start);
  }, []);

  useEffect(() => {
    const target = grandTotal;
    const startValue = animatedGrandTotal;
    const delta = target - startValue;
    const duration = 220;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const next = Math.round(startValue + delta * progress);
      setAnimatedGrandTotal(next);
      if (progress < 1) {
        requestAnimationFrame(tick);
      }
    };

    requestAnimationFrame(tick);
  }, [grandTotal]);

  useEffect(() => {
    if (!splitCustom) {
      setSplitAmounts(Array.from({ length: splitPeople }, () => Math.round(grandTotal / Math.max(splitPeople, 1))));
      return;
    }
    setSplitAmounts((current) => Array.from({ length: splitPeople }, (_, index) => current[index] ?? 0));
  }, [grandTotal, splitCustom, splitPeople]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") {
        if (receiptOpen) {
          setReceiptOpen(false);
        }
        setShowShortcuts(false);
        setConfirmClear(false);
      }
      if (event.key === "1") setOrderType("dine");
      if (event.key === "2") setOrderType("takeaway");
      if (event.key === "3") setOrderType("drive");
      if (event.key.toLowerCase() === "p") setPaymentMethod("cash");
      if (event.key.toLowerCase() === "c") cashRef.current?.focus();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [receiptOpen]);

  const updateTableStatus = (tableId: number, status: TableStatus) => {
    setTables((current) => current.map((table) => (table.id === tableId ? { ...table, status } : table)));
  };

  const selectTable = (table: Table) => {
    if (table.status === "inactive") return;
    setOrderType("dine");
    setSelectedTableId(table.id);
    if (table.status === "free") {
      updateTableStatus(table.id, "occupied");
      toast.success(`${table.label} selected`);
    } else {
      toast.message(`${table.label} selected`);
    }
  };

  const startNewOrder = () => {
    const firstFreeTable = tables.find((table) => table.status === "free");
    if (!firstFreeTable) {
      toast.error("No free tables available");
      return;
    }
    selectTable(firstFreeTable);
    setOrderType("dine");
    setCart([]);
    setOrderNotes("");
    toast.success(`Order started on ${firstFreeTable.label}`);
  };

  const loadActiveOrder = (order: ActiveOrder) => {
    setOrderType(order.orderType);
    if (order.orderType === "dine") {
      const tableNumber = Number(order.tableLabel.replace(/\D/g, ""));
      setSelectedTableId(Number.isFinite(tableNumber) ? tableNumber : null);
      if (Number.isFinite(tableNumber)) {
        updateTableStatus(tableNumber, "occupied");
      }
    }
    if (order.orderType === "takeaway") {
      setTakeawayName(order.customerLabel);
      setDriveToken("");
    }
    if (order.orderType === "drive") {
      setDriveToken(order.customerLabel.replace(/\D/g, "") || "12");
      setTakeawayName("");
    }

    const loadedCart = order.items
      .map((line) => {
        const item = menuSeed.find((menuItem) => menuItem.id === line.menuId);
        return item ? { ...item, qty: line.qty, notes: "" } : null;
      })
      .filter(Boolean) as CartItem[];
    setCart(loadedCart);
    toast.success(`Loaded ${order.title}`);
  };

  const addItem = (item: MenuItem) => {
    if (!item.available) {
      toast.error("Kitchen marked this item unavailable");
      return;
    }
    if (orderType === "dine" && !selectedTableId) {
      toast.error("Please select a table first");
      return;
    }

    setCart((current) => {
      const existing = current.find((line) => line.id === item.id);
      if (existing) {
        toast.success(`${item.name} quantity updated`);
        return current.map((line) => (line.id === item.id ? { ...line, qty: line.qty + 1 } : line));
      }
      toast.success(`${item.name} added`);
      return [...current, { ...item, qty: 1, notes: "" }];
    });
  };

  const setQuantity = (id: number, qty: number) => {
    setCart((current) => {
      if (qty <= 0) {
        return current.filter((line) => line.id !== id);
      }
      return current.map((line) => (line.id === id ? { ...line, qty } : line));
    });
  };

  const removeItem = (id: number) => {
    setCart((current) => current.filter((line) => line.id !== id));
    toast.message("Item removed");
  };

  const clearOrder = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      toast.message("Tap clear again to confirm");
      return;
    }
    setCart([]);
    setOrderNotes("");
    setCashReceived("");
    setConfirmClear(false);
    toast.success("Order cleared");
  };

  const applySplitAmount = (index: number, value: number) => {
    setSplitAmounts((current) => current.map((amount, currentIndex) => (currentIndex === index ? value : amount)));
  };

  const confirmPayment = () => {
    if (!canConfirm) {
      if (cart.length === 0) toast.error("Add at least one item first");
      else if (orderType === "dine" && !selectedTableId) toast.error("Please select a table first");
      else if (paymentMethod === "cash" && shortBy > 0) toast.error("Amount received is not enough");
      return;
    }

    setProcessing(true);
    toast.message("Processing payment...");
    window.setTimeout(() => {
      setProcessing(false);
      setSuccessOpen(true);
      toast.success("Payment successful");
      window.setTimeout(() => setReceiptOpen(true), 1200);
      window.setTimeout(() => setSuccessOpen(false), 1300);
    }, 700);
  };

  const resetForNewOrder = () => {
    if (orderType === "dine" && selectedTableId) {
      updateTableStatus(selectedTableId, "free");
    }
    setCart([]);
    setOrderNotes("");
    setCashReceived("");
    setSelectedTableId(null);
    setReceiptOpen(false);
    setPaymentMethod("cash");
    setConfirmClear(false);
    toast.success("Ready for new order");
  };

  const activeOrders = useMemo(() => activeOrdersSeed, []);
  const splitRemaining = splitAmounts.reduce((sum, amount) => sum + amount, 0) - grandTotal;

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F8FAFC] text-slate-800">
<<<<<<< HEAD
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
        POS prototype — demo data only. Live menu, tables, and payments are not connected yet.
      </div>
      <div className="flex h-[calc(100%-2.5rem)] min-h-0 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="text-2xl font-black tracking-tight text-[#F97316]">ReserveBites</div>
            <div className="h-6 w-px bg-slate-200" />
=======
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-14 items-center justify-between bg-slate-900 px-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="text-xl font-black tracking-tight text-orange-400">ReserveBites</div>
            <div className="h-5 w-px bg-slate-700" />
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
            <div>
              <div className="text-sm font-semibold text-white">Spice Garden <span className="text-slate-500">›</span> MG Road</div>
              <div className="text-[11px] text-slate-400">Restaurant POS</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              Active Orders: <span className="text-white">{activeOrders.length}</span>
            </div>
            <div className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              In Cart: <span className="text-white">{cart.length}</span>
            </div>
            <div className="rounded-full bg-orange-500 px-3 py-1 font-mono text-xs font-bold text-white tabular-nums">
              {clock}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-2xl bg-slate-800 px-2.5 py-1">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500/20 text-xs font-bold text-orange-400">RB</div>
              <div className="text-sm">
                <div className="font-semibold text-white">Cashier Rahul</div>
                <div className="text-[11px] text-slate-400">Front desk</div>
              </div>
            </div>
            <button
              type="button"
              title="Exit POS"
              className="rounded-2xl border border-red-500/60 px-3 py-1.5 text-sm font-semibold text-red-400 transition duration-150 hover:bg-red-600 hover:text-white"
              onClick={() => toast.message("Hook this to your role-based exit flow")}
            >
              Exit POS
            </button>
          </div>
        </div>

        <div className="grid flex-1 min-h-0 grid-cols-[minmax(320px,30%)_minmax(420px,45%)_minmax(360px,25%)] overflow-hidden">
          <section className="flex min-h-0 h-full flex-col border-r border-slate-200 bg-slate-50">
            <div className="border-b border-slate-200 px-3 py-3">
              <div className="grid grid-cols-3 rounded-2xl bg-slate-200/80 p-1">
                {orderTypes.map((tab) => {
                  const active = orderType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      title={tab.hint}
                      className={`rounded-2xl px-2 py-1.5 text-left text-sm font-semibold transition duration-150 ${active ? "bg-white text-[#F97316] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                      onClick={() => {
                        setOrderType(tab.id);
                        if (tab.id !== "dine") setSelectedTableId(null);
                      }}
                    >
                      <div>{tab.label}</div>
                      <div className="text-[11px] font-normal text-slate-400">{tab.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-scroll px-3 py-3 pos-scrollbar [scrollbar-gutter:stable]">
              {orderType === "dine" ? (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <div className="text-base font-bold text-slate-900">Floor Plan</div>
                      <div className="text-xs text-slate-500">Tap a live table to load or continue service</div>
                    </div>
                    <button
                      type="button"
                      title="Auto-pick first free table"
                      className="rounded-2xl bg-[#F97316] px-3 py-1.5 text-sm font-semibold text-white transition duration-150 hover:scale-[1.02] hover:bg-[#ea6b0f]"
                      onClick={startNewOrder}
                    >
                      Start New Order
                    </button>
                  </div>

                  <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600">
                    {([
                      ["free", "bg-emerald-500", "Free"],
                      ["occupied", "bg-orange-500", "Occupied"],
                      ["reserved", "bg-blue-500", "Reserved"],
                      ["inactive", "bg-slate-400", "Inactive"],
                    ] as const).map(([, dotClass, label]) => (
                      <span key={label} className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                        {label}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {tables.map((table) => {
                      const active = selectedTableId === table.id;
                      const colors: Record<TableStatus, string> = {
                        free: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:shadow-md hover:scale-[1.02]",
                        occupied: "border-orange-200 bg-orange-50 text-orange-700",
                        reserved: "border-blue-200 bg-blue-50 text-blue-700",
                        inactive: "border-slate-200 bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed",
                      };
                      const dotColors: Record<TableStatus, string> = {
                        free: "bg-emerald-500",
                        occupied: "bg-orange-500",
                        reserved: "bg-blue-500",
                        inactive: "bg-slate-400",
                      };

                      return (
                        <button
                          key={table.id}
                          type="button"
                          title={`${table.label} • ${table.section}`}
                          className={`relative rounded-2xl border p-2.5 text-left transition duration-150 ${colors[table.status]} ${active ? "ring-2 ring-[#F97316] bg-orange-50 scale-[1.03]" : ""}`}
                          onClick={() => selectTable(table)}
                          disabled={table.status === "inactive"}
                        >
                          <span className={`absolute right-2 top-2 h-2 w-2 rounded-full ${dotColors[table.status]}`} />
                          <div className="flex items-center justify-between pr-3">
                            <div>
                              <div className="text-sm font-extrabold">{table.label}</div>
                              <div className="text-[10px] font-medium uppercase tracking-wide">{table.section}</div>
                            </div>
                            <div className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold">{table.capacity}</div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide">
                            <span>{table.status}</span>
                            <span>#{table.id}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-sm font-semibold text-slate-800">Active Orders</div>
                      <div className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-600">{activeOrders.length}</div>
                    </div>
                    <div className="space-y-2">
                      {activeOrders.map((order) => {
                        const minutes = order.elapsed;
                        const urgency = minutes < 15 ? "text-emerald-600" : minutes < 30 ? "text-orange-600" : "text-red-600";
                        const barColor = minutes < 15 ? "bg-emerald-500" : minutes < 30 ? "bg-orange-500" : "bg-red-500";
                        const barWidth = `${Math.min((minutes / 30) * 100, 100)}%`;
                        return (
                          <button
                            key={order.id}
                            type="button"
                            title="Load active order"
                            className="flex w-full flex-col rounded-2xl border border-slate-200 bg-white px-3 py-2 text-left transition duration-150 hover:-translate-y-0.5 hover:bg-orange-50"
                            onClick={() => loadActiveOrder(order)}
                          >
                            <div className="flex w-full items-center justify-between">
                              <div>
                                <div className="text-sm font-bold text-slate-900">{order.title}</div>
                                <div className="text-xs text-slate-500">{order.customerLabel} • {order.itemCount} items</div>
                              </div>
                              <div className={`text-right text-xs font-bold ${urgency}`}>
                                <div>{minutes} min</div>
                                <div>{formatCurrency(order.total)}</div>
                              </div>
                            </div>
                            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                              <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: barWidth }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="mb-3 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-2">
                    <div className="rounded-2xl bg-orange-50 p-2 text-center">
                      <div className="text-[10px] font-bold uppercase text-orange-500">Queue</div>
                      <div className="mt-0.5 text-lg font-black text-slate-900">12</div>
                    </div>
                    <div className="rounded-2xl bg-amber-50 p-2 text-center">
                      <div className="text-[10px] font-bold uppercase text-amber-600">Ready</div>
                      <div className="mt-0.5 text-lg font-black text-slate-900">8</div>
                    </div>
                    <div className="rounded-2xl bg-slate-100 p-2 text-center">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Lane</div>
                      <div className="mt-0.5 text-lg font-black text-slate-900">4</div>
                    </div>
                  </div>
                  <div className="mb-2 text-base font-bold text-slate-900">
                    {orderType === "takeaway" ? "Takeaway token" : "Drive-through token"}
                  </div>
                  {orderType === "takeaway" ? (
                    <>
                      <label className="mb-2 block text-sm font-medium text-slate-600">Customer name</label>
                      <input
                        value={takeawayName}
                        onChange={(event) => setTakeawayName(event.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 outline-none transition duration-150 focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
                        placeholder="Enter customer name"
                      />
                    </>
                  ) : (
                    <>
                      <label className="mb-2 block text-sm font-medium text-slate-600">Token number</label>
                      <input
                        value={driveToken}
                        onChange={(event) => setDriveToken(event.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-3xl font-black tracking-tight outline-none transition duration-150 focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
                        placeholder="12"
                      />
                    </>
                  )}
                  <button
                    type="button"
                    className="mt-3 w-full rounded-2xl bg-[#F97316] px-3 py-2.5 text-sm font-bold text-white transition duration-150 hover:scale-[1.02] hover:bg-[#ea6b0f]"
                    onClick={() => toast.success("Order token started")}
                  >
                    Start Order
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="flex min-h-0 h-full flex-col border-r border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-white px-3 py-3">
              <div className="relative">
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search menu items..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 pr-16 text-sm outline-none transition duration-150 focus:border-[#F97316] focus:bg-white focus:ring-2 focus:ring-orange-100"
                  title="Press / to focus search"
                />
                {search ? (
                  <button
                    type="button"
                    title="Clear search"
                    className="absolute right-2 top-1.5 rounded-2xl px-2 py-1 text-sm font-semibold text-slate-500 transition hover:bg-slate-100"
                    onClick={() => setSearch("")}
                  >
                    ×
                  </button>
                ) : null}
              </div>

              <div className="mt-3 overflow-x-auto pb-1 pos-scrollbar">
                <div className="flex min-w-max gap-2">
                  {categories.map((item) => {
                    const active = category === item;
                    const catCount = menuSeed.filter(
                      (m) => (item === "All" || m.category === item) && m.available,
                    ).length;
                    return (
                      <button
                        key={item}
                        type="button"
                        title={`Filter by ${item}`}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition duration-150 ${active ? "border-[#F97316] bg-[#F97316] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-[#F97316] hover:text-[#F97316]"}`}
                        onClick={() => {
                          if (active) return;
                          setCategory(item);
                        }}
                      >
                        {item}
                        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}>
                          {catCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-scroll px-3 py-3 pos-scrollbar [scrollbar-gutter:stable]">
              <div className="mb-3 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <span><span className="text-slate-900">{filteredMenu.length}</span> items</span>
                <span className="text-slate-300">|</span>
                <span><span className="text-slate-900">{category}</span></span>
                <span className="text-slate-300">|</span>
                <span><span className="text-orange-600">{cart.length}</span> in cart</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {filteredMenu.map((item, index) => {
                  const cartCount = cart.find((line) => line.id === item.id)?.qty ?? 0;
                  const isUnavailable = !item.available;
                  const vegBorder =
                    item.vegType === "veg"
                      ? "border-l-emerald-500"
                      : item.vegType === "vegan"
                        ? "border-l-amber-500"
                        : "border-l-red-500";
                  return (
                    <article
                      key={item.id}
                      className={`group relative overflow-hidden rounded-2xl border border-slate-200 border-l-4 bg-white p-2 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md ${vegBorder}`}
                      style={{ transitionDelay: `${Math.min(index * 18, 180)}ms` }}
                      title={isUnavailable ? "Unavailable" : "Tap to add"}
                    >
                      {isUnavailable ? (
                        <div className="pointer-events-none absolute left-0 right-0 top-3 z-10 mx-auto w-fit -rotate-12 rounded-2xl bg-red-600 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-md">
                          Sold Out
                        </div>
                      ) : null}
                      <button
                        type="button"
                        className="block w-full text-left"
                        onClick={() => addItem(item)}
                        disabled={isUnavailable}
                      >
                        <div className={`flex h-24 items-center justify-between rounded-2xl bg-gradient-to-br p-2 ${item.accent} ${isUnavailable ? "grayscale opacity-50" : ""}`}>
                          <div className="flex flex-col gap-1">
                            <div className="inline-flex items-center gap-1 rounded-full bg-white/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                              <span className={`inline-block h-2 w-2 rounded-sm border ${item.vegType === "veg" ? "border-emerald-500 bg-emerald-500" : item.vegType === "vegan" ? "border-amber-500 bg-amber-500" : "border-red-500 bg-red-500"}`} />
                              {item.vegType}
                            </div>
                            <div className="rounded-2xl bg-white/75 px-2 py-1 text-[10px] font-black uppercase tracking-[0.15em] text-slate-700 shadow-sm">Chef plate</div>
                          </div>
                          <img
                            src={item.image}
                            alt={item.name}
                            onError={(event) => {
                              event.currentTarget.src = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=300&fit=crop&auto=format";
                            }}
                            className="h-16 w-20 rounded-2xl object-cover shadow-md ring-1 ring-white/60"
                            loading="lazy"
                          />
                          <div className="text-right">
                            <div className="text-[10px] font-semibold text-slate-500">Prep</div>
                            <div className="text-sm font-black text-slate-800">{item.prepTime}</div>
                          </div>
                        </div>

                        <div className="mt-2 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-900">{highlight(item.name, search)}</div>
                            <div className="mt-0.5 line-clamp-2 text-xs leading-4 text-slate-500">{highlight(item.description, search)}</div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-base font-black text-[#F97316]">{formatCurrency(item.price)}</div>
                            {!isUnavailable && cartCount > 0 ? (
                              <div className="mt-1 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">×{cartCount}</div>
                            ) : !isUnavailable ? (
                              <div className="mt-1 rounded-full bg-[#F97316] px-2 py-0.5 text-[10px] font-bold text-white">Add</div>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="flex min-h-0 h-full flex-col border-l-4 border-l-orange-500 bg-white">
            <div className="border-b border-slate-200 px-3 py-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Live order</div>
                  <div className="mt-0.5 text-lg font-black text-slate-900">{selectedOrderLabel}</div>
                </div>
                <button
                  type="button"
                  title="Clear order with confirmation"
                  className={`rounded-2xl border px-3 py-1.5 text-sm font-semibold transition duration-150 ${confirmClear ? "border-red-500 bg-red-50 text-red-600" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                  onClick={clearOrder}
                >
                  {confirmClear ? "Tap again to clear" : "Clear"}
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-scroll px-3 py-3 pos-scrollbar [scrollbar-gutter:stable]">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <div className="text-6xl">🍽️</div>
                  <div className="mt-3 text-xl font-black text-slate-900">Cart is empty</div>
                  <div className="mt-1 text-sm text-slate-500">Tap menu items to start building an order</div>
                  <div className="mt-2 text-xs text-slate-400">Select a table first for dine-in orders</div>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map((item) => {
                    const vegBorder =
                      item.vegType === "veg"
                        ? "border-l-emerald-500"
                        : item.vegType === "vegan"
                          ? "border-l-amber-500"
                          : "border-l-red-500";
                    return (
                    <article key={item.id} className={`rounded-2xl border border-slate-200 border-l-4 bg-white p-2 shadow-sm transition duration-150 hover:shadow-md ${vegBorder}`}>
                      <div className="flex items-start gap-2">
                        <img
                          src={item.image}
                          alt={item.name}
                          onError={(event) => {
                            event.currentTarget.src = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=300&fit=crop&auto=format";
                          }}
                          className="h-10 w-10 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200"
                          loading="lazy"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-slate-900">{item.name}</div>
                              <div className="text-[11px] text-slate-500">{formatCurrency(item.price)} each</div>
                            </div>
                            <button
                              type="button"
                              title="Remove item"
                              className="rounded-full px-1.5 py-0.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              onClick={() => removeItem(item.id)}
                            >
                              ×
                            </button>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <div className="inline-flex items-center overflow-hidden rounded-2xl border border-slate-200">
                              <button
                                type="button"
                                title="Decrease quantity"
                                className="px-2.5 py-1 text-sm font-bold text-[#F97316] transition hover:bg-orange-50"
                                onClick={() => setQuantity(item.id, item.qty - 1)}
                              >
                                −
                              </button>
                              <div className="min-w-8 px-2 py-1 text-center text-sm font-black text-slate-900">{item.qty}</div>
                              <button
                                type="button"
                                title="Increase quantity"
                                className="px-2.5 py-1 text-sm font-bold text-[#F97316] transition hover:bg-orange-50"
                                onClick={() => setQuantity(item.id, item.qty + 1)}
                              >
                                +
                              </button>
                            </div>
                            <div className="text-sm font-black text-[#F97316]">{formatCurrency(item.qty * item.price)}</div>
                          </div>

                          <textarea
                            value={item.notes}
                            onChange={(event) => setCart((current) => current.map((line) => (line.id === item.id ? { ...line, notes: event.target.value } : line)))}
                            placeholder="Add note for kitchen..."
                            rows={2}
                            className="mt-1.5 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs outline-none transition focus:border-[#F97316] focus:bg-white"
                            title="Kitchen note"
                          />
                        </div>
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">Order notes / allergies</label>
                <textarea
                  value={orderNotes}
                  onChange={(event) => setOrderNotes(event.target.value)}
                  placeholder="Add special instructions, allergies, or spice adjustments..."
                  rows={2}
                  className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
                />
              </div>

              <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50 p-3">
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-sm text-slate-600">
                  <span>GST 5%</span>
                  <span>{formatCurrency(gst)}</span>
                </div>
                <div className="my-2 border-t border-dashed border-orange-200" />
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-orange-600/70">Grand Total</div>
                    <div className="text-4xl font-black text-[#F97316]">{formatCurrency(animatedGrandTotal)}</div>
                  </div>
                  <div className="rounded-2xl bg-white/80 px-2 py-1 text-right text-[11px] font-semibold text-orange-700">
                    {cart.length} item{cart.length === 1 ? "" : "s"}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {([
                  ["cash", "💵", "Cash"],
                  ["card", "💳", "Card / UPI"],
                  ["split", "👥", "Split"],
                ] as const).map(([id, emoji, label]) => {
                  const active = paymentMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={`Select ${label}`}
                      className={`flex flex-col items-center justify-center rounded-2xl border py-3 text-sm font-semibold transition duration-150 ${active ? "border-[#F97316] bg-[#F97316] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-orange-50 hover:text-[#F97316]"}`}
                      onClick={() => setPaymentMethod(id)}
                    >
                      <span className="text-2xl leading-none">{emoji}</span>
                      <span className="mt-1 text-[11px]">{label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === "cash" ? (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Amount received</label>
                  <input
                    ref={cashRef}
                    value={cashReceived}
                    onChange={(event) => setCashReceived(event.target.value)}
                    placeholder="₹0"
                    inputMode="numeric"
                    className="w-full rounded-2xl border border-slate-200 px-3 py-2 text-2xl font-black outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
                    title="Cash amount received"
                  />
                  <div className={`mt-2 rounded-2xl px-2 py-1.5 text-sm font-semibold ${shortBy > 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}`}>
                    {shortBy > 0 ? `Need ${formatCurrency(shortBy)} more` : `Return ${formatCurrency(change)}`}
                  </div>
                </div>
              ) : null}

              {paymentMethod === "card" ? (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="rounded-2xl bg-gradient-to-br from-orange-50 to-white p-3">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Terminal</div>
                    <div className="mt-0.5 text-base font-black text-slate-900">Swipe, insert, or scan UPI</div>
                    <div className="mt-1 text-sm text-slate-500">Amount: {formatCurrency(grandTotal)}</div>
                  </div>
                </div>
              ) : null}

              {paymentMethod === "split" ? (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-slate-700">Split into</div>
                    <div className="inline-flex overflow-hidden rounded-2xl border border-slate-200">
                      <button type="button" className="px-2.5 py-1 text-sm font-bold text-[#F97316]" onClick={() => setSplitPeople((value) => Math.max(2, value - 1))}>−</button>
                      <div className="min-w-8 px-2 py-1 text-center text-sm font-black">{splitPeople}</div>
                      <button type="button" className="px-2.5 py-1 text-sm font-bold text-[#F97316]" onClick={() => setSplitPeople((value) => Math.min(8, value + 1))}>+</button>
                    </div>
                  </div>

                  <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input type="checkbox" checked={splitCustom} onChange={(event) => setSplitCustom(event.target.checked)} />
                    Custom split amounts
                  </label>

                  <div className="mt-2 space-y-2">
                    {Array.from({ length: splitPeople }, (_, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
                        <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                          <span>Person {index + 1}</span>
                          <span>{formatCurrency(splitCustom ? splitAmounts[index] ?? 0 : Math.round(grandTotal / splitPeople))}</span>
                        </div>
                        {splitCustom ? (
                          <input
                            value={splitAmounts[index] ?? 0}
                            onChange={(event) => applySplitAmount(index, Number(event.target.value || 0))}
                            className="mt-1.5 w-full rounded-2xl border border-slate-200 px-2 py-1.5 outline-none focus:border-[#F97316]"
                            inputMode="numeric"
                          />
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {splitCustom ? (
                    <div className={`mt-2 rounded-2xl px-2 py-1.5 text-sm font-semibold ${splitRemaining === 0 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}>
                      {splitRemaining === 0 ? "Amounts balanced" : `Remaining mismatch: ${formatCurrency(Math.abs(splitRemaining))}`}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl bg-orange-50 px-2 py-1.5 text-sm font-semibold text-orange-700">
                      Equal split: {formatCurrency(Math.round(grandTotal / splitPeople))} per person
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="border-t border-slate-200 bg-white p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)]">
              <button
                type="button"
                className={`flex w-full items-center justify-center rounded-2xl px-3 py-3.5 text-sm font-black text-white transition duration-150 ${canConfirm ? "bg-[#F97316] hover:scale-[1.01] hover:bg-[#ea6b0f]" : "cursor-not-allowed bg-slate-300"}`}
                disabled={!canConfirm}
                onClick={confirmPayment}
                title="Confirm and print bill"
              >
                {processing
                  ? "Processing..."
                  : `Confirm & Print · ${cart.length} item${cart.length === 1 ? "" : "s"} · ${formatCurrency(grandTotal)}`}
              </button>
              <div className="mt-1.5 text-center text-[10px] text-slate-500">Press P to jump to payment. Press / to search.</div>
            </div>
          </section>
        </div>
      </div>

      <button
        type="button"
        title="Keyboard shortcuts"
        className="fixed bottom-4 left-4 z-40 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-base font-black text-orange-400 shadow-lg ring-1 ring-slate-700 transition hover:scale-105 hover:bg-slate-800"
        onClick={() => setShowShortcuts(true)}
      >
        ?
      </button>

      {showShortcuts ? (
        <div className="fixed inset-0 z-50 bg-slate-900/40" onClick={() => setShowShortcuts(false)}>
          <div
            className="absolute bottom-4 left-4 w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-base font-black text-white">Keyboard shortcuts</div>
                <div className="text-xs text-slate-400">Fast POS actions</div>
              </div>
              <button type="button" className="rounded-2xl px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white" onClick={() => setShowShortcuts(false)}>×</button>
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-xs">
              <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-3 py-2"><span className="font-bold text-orange-400">/</span><span className="text-slate-400">Focus search</span></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-3 py-2"><span className="font-bold text-orange-400">1 / 2 / 3</span><span className="text-slate-400">Switch order type</span></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-3 py-2"><span className="font-bold text-orange-400">P</span><span className="text-slate-400">Focus payment</span></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-3 py-2"><span className="font-bold text-orange-400">C</span><span className="text-slate-400">Focus cash input</span></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-3 py-2"><span className="font-bold text-orange-400">Esc</span><span className="text-slate-400">Close overlays</span></div>
            </div>
          </div>
        </div>
      ) : null}

      {successOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90">
          <div className="relative text-center">
            <div className="absolute inset-0 mx-auto flex h-28 w-28 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400/30" />
            </div>
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-orange-500 text-5xl text-white shadow-lg ring-4 ring-orange-300/50">✓</div>
            <div className="mt-5 text-3xl font-black text-white">Payment Successful!</div>
            <div className="mt-2 text-sm text-slate-300">{selectedOrderLabel} • {formatCurrency(grandTotal)} received</div>
          </div>
        </div>
      ) : null}

      {receiptOpen ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-4" onClick={() => setReceiptOpen(false)}>
          <div className="w-full max-w-md rounded-t-2xl bg-[#faf8f5] font-mono shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-dashed border-slate-300 px-4 py-4 text-center">
              <div className="text-sm font-black tracking-widest text-slate-900">SPICE GARDEN</div>
              <div className="text-[10px] text-slate-500">MG Road • ReserveBites POS</div>
              <div className="mt-2 text-[10px] text-slate-500">Order #RB-3045</div>
              <div className="text-[10px] text-slate-500">{clock}</div>
            </div>

            <div className="max-h-[55vh] overflow-y-auto px-4 py-3">
              <div className="space-y-1.5 text-xs">
                {cart.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{item.name}</div>
                      <div className="text-slate-500">{item.qty} x {formatCurrency(item.price)}</div>
                    </div>
                    <div className="shrink-0 font-semibold text-slate-800">{formatCurrency(item.qty * item.price)}</div>
                  </div>
                ))}
              </div>

              <div className="my-3 border-t border-dashed border-slate-300" />

              <div className="space-y-1 text-xs text-slate-700">
                <div className="flex items-center justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                <div className="flex items-center justify-between"><span>GST</span><span>{formatCurrency(gst)}</span></div>
                <div className="flex items-center justify-between text-sm font-black text-slate-900"><span>TOTAL</span><span>{formatCurrency(grandTotal)}</span></div>
              </div>

              <div className="my-3 border-t border-dashed border-slate-300" />

              <div className="text-xs text-slate-600">
                <div className="font-semibold text-slate-800">Payment: {paymentMethod === "card" ? "Card / UPI" : paymentMethod}</div>
                {paymentMethod === "cash" ? <div className="mt-1">Rcvd {formatCurrency(Number(cashReceived || 0))} • Chg {formatCurrency(change)}</div> : null}
                {orderNotes ? <div className="mt-1 text-slate-500">{orderNotes}</div> : null}
              </div>

              <div className="mt-4 text-center text-xs italic text-slate-600">Thank you for dining with us!</div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-dashed border-slate-300 px-4 py-3">
              <button type="button" className="rounded-2xl border border-slate-400 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100" onClick={() => window.print()}>
                Print Receipt
              </button>
              <button type="button" className="rounded-2xl bg-slate-900 px-3 py-2.5 text-xs font-black text-white transition hover:bg-slate-800" onClick={resetForNewOrder}>
                New Order
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default POS;
