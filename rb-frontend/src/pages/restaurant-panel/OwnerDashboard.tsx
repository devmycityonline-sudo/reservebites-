import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, Clock3, Flame, IndianRupee, ShoppingBag, TableProperties, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { motion } from "framer-motion";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { ownerLiveOrders, ownerRevenueSeries, ownerReviews, ownerStats, tableGrid } from "@/data/panelMockData";
import { cn } from "@/lib/utils";

const AnimatedValue = ({ value, prefix = "" }: { value: number; prefix?: string }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const totalFrames = 24;
    const increment = value / totalFrames;
    let frame = 0;
    const id = window.setInterval(() => {
      frame += 1;
      setDisplay(Math.min(value, Math.round(increment * frame)));
      if (frame >= totalFrames) window.clearInterval(id);
    }, 18);
    return () => window.clearInterval(id);
  }, [value]);

  return <span>{prefix}{display.toLocaleString()}</span>;
};

const OwnerDashboard = () => {
  const [range, setRange] = useState<"today" | "week" | "month">("today");
  const [feed, setFeed] = useState(ownerLiveOrders);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFeed((prev) =>
        prev.map((order, idx) =>
          idx === 0
            ? { ...order, elapsedSec: order.elapsedSec + 15 }
            : order,
        ),
      );
    }, 15000);

    const timer = window.setTimeout(() => setLoading(false), 650);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(timer);
    };
  }, []);

  const selectedTableData = useMemo(() => tableGrid.find((table) => table.id === selectedTable), [selectedTable]);

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}>
        <motion.h1 className="text-2xl font-bold text-slate-800" variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
          Restaurant Dashboard
        </motion.h1>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Today's Orders", icon: ShoppingBag, value: ownerStats.todaysOrders },
            { label: "Revenue", icon: IndianRupee, value: ownerStats.revenue, prefix: "Rs " },
            { label: "Active Tables", icon: TableProperties, value: ownerStats.activeTables },
            { label: "Pending Bookings", icon: Clock3, value: ownerStats.pendingBookings },
          ].map((stat) => (
            <motion.div
              key={stat.label}
              variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
              className="rounded-2xl border-l-2 border-l-transparent bg-white p-4 shadow-sm transition-all duration-300 ease-in-out hover:-translate-y-1 hover:border-l-orange-500 hover:shadow-lg hover:shadow-orange-100/70"
            >
              <div className="mb-3 flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">{stat.label}</span>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-orange-500">
                  <stat.icon className="h-5 w-5" />
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-800"><AnimatedValue value={loading ? 0 : stat.value} prefix={stat.prefix} /></p>
              <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-600">
                <Flame className="h-3.5 w-3.5" /> Live
              </p>
            </motion.div>
          ))}
        </div>

        <motion.section
          variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-orange-600">
                <Building2 className="h-3.5 w-3.5" /> Restaurants & Branches
              </p>
              <h2 className="mt-3 text-xl font-bold text-slate-800">Manage every restaurant and branch from one place.</h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-500">
                Switch between brands, inspect branch performance, and open the full restaurant control center for detailed edits and branch operations.
              </p>
            </div>

            <Link
              to="/restaurant-panel/restaurants"
              className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-100 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]"
            >
              Open Restaurant Manager <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              { label: "Restaurants", value: "3 active" },
              { label: "Branches", value: "9 live" },
              { label: "Branch Uptime", value: "98.4%" },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                <p className="mt-2 text-lg font-bold text-slate-800">{item.value}</p>
              </div>
            ))}
          </div>
        </motion.section>

        <div className="grid gap-4 xl:grid-cols-[1.05fr_1fr]">
          <motion.div className="rounded-2xl bg-white p-4 shadow-sm" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Revenue Trend</h2>
              <div className="flex rounded-xl bg-slate-100 p-1">
                {(["today", "week", "month"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setRange(item)}
                    className={cn("rounded-lg px-3 py-1 text-xs font-semibold transition-all duration-300 hover:scale-[1.02]", range === item ? "bg-white text-orange-600 shadow-md shadow-orange-100" : "text-slate-500")}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={ownerRevenueSeries[range]}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 16, border: "1px solid #FED7AA", boxShadow: "0 12px 32px rgba(249,115,22,0.12)", background: "#fff" }}
                />
                <Line type="monotone" dataKey="value" stroke="#f97316" strokeWidth={3} dot={{ fill: "#f59e0b", r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>

          <motion.div className="rounded-2xl bg-white p-4 shadow-sm" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Live Orders Feed</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-600">
                <Flame className="h-3.5 w-3.5" /> Real-time
              </span>
            </div>
            <div className="space-y-2">
              {feed.map((order) => (
                <div key={order.id} className="rounded-xl border border-slate-100 bg-gradient-to-r from-white to-orange-50/40 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-sm">
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-800">{order.id} • {order.guest}</p>
                    <StatusPill
                      label={order.type}
                      tone={order.type === "delivery" ? "blue" : order.type === "dine-in" ? "green" : order.type === "drive-through" ? "amber" : "slate"}
                    />
                  </div>
                  <p className="text-xs text-slate-500">{order.items.join(", ")}</p>
                  <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium", order.elapsedSec > 900 ? "text-red-600" : "text-orange-600")}>
                    <Timer className={cn("h-3.5 w-3.5", order.elapsedSec > 900 && "animate-pulse")} /> {Math.floor(order.elapsedSec / 60)}m {order.elapsedSec % 60}s
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <motion.div className="rounded-2xl bg-white p-4 shadow-sm" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
            <h2 className="mb-3 text-lg font-bold text-slate-800">Table Occupancy Grid</h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {tableGrid.map((table) => (
                <button
                  key={table.id}
                  type="button"
                  onClick={() => setSelectedTable(table.id)}
                  className={cn(
                    "rounded-xl border p-2 text-left transition-all duration-300 ease-in-out hover:-translate-y-1 hover:shadow-md",
                    table.status === "free" ? "border-emerald-200 bg-emerald-50" : table.status === "occupied" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50",
                    selectedTable === table.id ? "ring-2 ring-orange-500" : "",
                  )}
                >
                  <p className="text-xs font-bold">{table.id}</p>
                  <p className="text-[11px] text-gray-600">{table.capacity} seats</p>
                </button>
              ))}
            </div>
          </motion.div>

          <motion.div className="rounded-2xl bg-white p-4 shadow-sm" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
            <h2 className="mb-3 text-lg font-bold text-slate-800">Selected Table</h2>
            {selectedTableData ? (
              <div className="space-y-2 text-sm text-slate-600">
                <p><span className="font-semibold">Table:</span> {selectedTableData.id}</p>
                <p><span className="font-semibold">Capacity:</span> {selectedTableData.capacity}</p>
                <p><span className="font-semibold">Area:</span> {selectedTableData.area}</p>
                <p><span className="font-semibold">Status:</span> {selectedTableData.status}</p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Click any table tile to inspect details.</p>
            )}
          </motion.div>
        </div>

        <motion.div className="rounded-2xl bg-white p-4 shadow-sm" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
          <h2 className="mb-3 text-lg font-bold text-slate-800">Recent Reviews</h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {ownerReviews.map((review) => (
              <div key={review.id} className="min-w-[280px] rounded-xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm">
                <p className="text-sm font-semibold">{review.user}</p>
                <p className="text-xs text-gray-500">{review.date}</p>
                <p className="mt-1 text-sm text-gray-700">{review.comment}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </OwnerPanelLayout>
  );
};

export default OwnerDashboard;
