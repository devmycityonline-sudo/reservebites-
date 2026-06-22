import { useMemo, useState } from "react";
import { ChevronDown, Clock3, MapPin, Navigation2, PackageCheck, Timer } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { deliveryHistory } from "@/data/deliveryAgentMockData";

type WindowKey = "today" | "week" | "month";

const DeliveryAgentHistory = () => {
  const [windowKey, setWindowKey] = useState<WindowKey>("today");
  const [expandedId, setExpandedId] = useState<string | null>(deliveryHistory[0]?.id ?? null);

  const rows = useMemo(() => {
    const filter = (date: string) => {
      if (windowKey === "today") return date === "2026-05-19";
      if (windowKey === "week") return ["2026-05-19", "2026-05-18", "2026-05-17"].includes(date);
      return true;
    };
    return deliveryHistory.filter((row) => filter(row.date));
  }, [windowKey]);

  return (
    <PanelLayout role="delivery_agent" brand="ReserveBites" profileName="Driver">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Delivery history</p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-800">Order history</h2>
          </div>
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1 shadow-sm">
            {(["today", "week", "month"] as WindowKey[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setWindowKey(item)}
                className={cn("rounded-full px-4 py-2 text-xs font-semibold transition-all duration-300 hover:scale-[1.01]", windowKey === item ? "border border-orange-100 bg-orange-50 text-orange-500 shadow-sm" : "text-slate-500")}
              >
                {item === "today" ? "Today" : item === "week" ? "This Week" : "This Month"}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {rows.map((row, index) => {
            const expanded = expandedId === row.id;
            return (
              <motion.button
                key={row.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                onClick={() => setExpandedId((prev) => (prev === row.id ? null : row.id))}
                className="w-full rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold text-slate-800">{row.restaurant}</p>
                    <p className="mt-1 text-sm text-slate-500 inline-flex items-center gap-1"><MapPin className="h-4 w-4 text-orange-500" /> {row.area}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-orange-500">Rs {row.amount}</p>
                    <p className="text-xs text-slate-400">{row.date}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex rounded-full px-3 py-1 text-xs font-semibold",
                      row.status === "Delivered"
                        ? "bg-green-50 text-green-700"
                        : row.status === "Cancelled"
                          ? "bg-red-50 text-red-700"
                          : "bg-orange-50 text-orange-500",
                    )}
                  >
                    {row.status}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Clock3 className="h-3.5 w-3.5" /> {row.durationMin ? `${row.durationMin} min` : "No delivery"}
                  </span>
                  <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform duration-300", expanded && "rotate-180")} />
                </div>

                <AnimatePresence initial={false}>
                  {expanded ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-4 grid gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 md:grid-cols-[1fr_1fr]">
                        <div className="space-y-2 text-sm text-slate-600">
                          <p className="font-semibold text-slate-800">Route summary</p>
                          <p>{row.route}</p>
                          <p className="inline-flex items-center gap-2"><Navigation2 className="h-4 w-4 text-orange-500" /> Smooth navigation path and delivery duration tracking.</p>
                        </div>
                        <div className="space-y-2 text-sm text-slate-600">
                          <p className="font-semibold text-slate-800">Earnings breakdown</p>
                          <p>Base: Rs {row.breakdown.base}</p>
                          <p>Tips: Rs {row.breakdown.tips}</p>
                          <p>Surge: Rs {row.breakdown.surge}</p>
                          <p className="font-semibold text-slate-800">Total: Rs {row.amount}</p>
                        </div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>

        {!rows.length ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center shadow-sm">
            <PackageCheck className="mx-auto h-12 w-12 text-orange-500" />
            <p className="mt-3 text-xl font-semibold text-slate-800">No history yet</p>
            <p className="mt-1 text-sm text-slate-500">Completed deliveries will appear here automatically.</p>
            <Button className="mt-5 rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md">Stay Online</Button>
          </div>
        ) : null}
      </div>
    </PanelLayout>
  );
};

export default DeliveryAgentHistory;
