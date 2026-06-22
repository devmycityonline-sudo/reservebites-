import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { motion } from "framer-motion";
import { Coins, DollarSign, HandCoins, ReceiptText } from "lucide-react";

import PanelLayout from "@/components/panel/PanelLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { earningsSeries } from "@/data/deliveryAgentMockData";

type WindowKey = "today" | "week" | "month";

const counters = {
  today: {
    ordersDone: 18,
    totalEarned: 1840,
    tips: 320,
    avg: 102,
    payout: "Paid",
    pending: 0,
    date: "Today 9:30 PM",
  },
  week: {
    ordersDone: 104,
    totalEarned: 10740,
    tips: 1460,
    avg: 103,
    payout: "Processing",
    pending: 2140,
    date: "Expected on Friday",
  },
  month: {
    ordersDone: 428,
    totalEarned: 42880,
    tips: 6780,
    avg: 100,
    payout: "Failed",
    pending: 5180,
    date: "Retry scheduled",
  },
} as const;

const DeliveryAgentEarnings = () => {
  const [windowKey, setWindowKey] = useState<WindowKey>("today");
  const data = useMemo(() => earningsSeries[windowKey], [windowKey]);
  const stats = counters[windowKey];

  return (
    <PanelLayout role="delivery_agent" brand="ReserveBites" profileName="Driver">
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Earnings</p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-800">Revenue and payouts</h2>
          </div>
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1 shadow-sm">
            {(["today", "week", "month"] as WindowKey[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setWindowKey(item)}
                className={cn("rounded-full px-4 py-2 text-xs font-semibold transition-all duration-300 hover:scale-[1.01]", windowKey === item ? "border border-orange-100 bg-orange-50 text-orange-500 shadow-sm" : "text-slate-500")}
              >
                {item === "today" ? "Today" : item === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Orders Done", value: stats.ordersDone, icon: ReceiptText },
            { label: "Total Earned", value: `Rs ${stats.totalEarned}`, icon: Coins },
            { label: "Tips", value: `Rs ${stats.tips}`, icon: HandCoins },
            { label: "Avg per Order", value: `Rs ${stats.avg}`, icon: DollarSign },
          ].map((item, index) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-md"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">{item.label}</span>
                <item.icon className="h-5 w-5 text-orange-500" />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-800">{item.value}</p>
            </motion.div>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-slate-800">Earnings chart</h3>
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-600">Animated load</span>
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 16, border: "1px solid #E2E8F0", boxShadow: "0 12px 32px rgba(15,23,42,0.08)", background: "#fff" }}
                />
                <Bar dataKey="value" fill="#F59E0B" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
              <p className="text-sm font-semibold text-slate-800">Payout summary</p>
              <div className="mt-3 grid gap-3">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">Pending amount</p>
                  <p className="mt-1 text-xl font-bold text-slate-800">Rs {stats.pending}</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm">
                  <p className="text-xs text-slate-400">Expected payout date</p>
                  <p className="mt-1 text-xl font-bold text-slate-800">{stats.date}</p>
                </div>
                <div className={cn("rounded-2xl px-3 py-2 text-sm font-semibold", stats.payout === "Paid" ? "bg-green-50 text-green-700" : stats.payout === "Processing" ? "bg-orange-50 text-orange-600" : "bg-red-50 text-red-700") }>
                  Status: {stats.payout}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-orange-100">
              <p className="text-sm font-semibold text-slate-800">Performance note</p>
              <p className="mt-2 text-sm text-slate-500">You are outperforming your weekly average on tips. Keep accepting high-density lunch slots to maximize earnings.
              </p>
              <Button className="mt-4 rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md">View payout details</Button>
            </div>
          </div>
        </div>
      </motion.div>
    </PanelLayout>
  );
};

export default DeliveryAgentEarnings;
