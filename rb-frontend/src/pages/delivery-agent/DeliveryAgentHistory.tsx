import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ChevronDown, Clock3, Loader2, MapPin, Navigation2, PackageCheck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import DeliveryAgentPanelLayout from "@/components/panel/DeliveryAgentPanelLayout";
import { Button } from "@/components/ui/button";
import { useDeliveryAgentPanelData } from "@/hooks/useDeliveryAgentPanelData";
import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import {
  deliveryDurationMinutes,
  filterHistoryOrders,
  orderEarnings,
  statusLabel,
  type WindowKey,
} from "@/utils/deliveryAgentOrders";

const DeliveryAgentHistory = () => {
  const { orders, loading } = useDeliveryAgentPanelData();
  const [windowKey, setWindowKey] = useState<WindowKey>("today");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rows = useMemo(() => filterHistoryOrders(orders, windowKey), [orders, windowKey]);

  return (
    <DeliveryAgentPanelLayout>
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

        {loading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row, index) => {
              const expanded = expandedId === row.order_number;
              const duration = deliveryDurationMinutes(row);
              const label = statusLabel(row.status);
              return (
                <motion.button
                  key={row.order_number}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => setExpandedId((prev) => (prev === row.order_number ? null : row.order_number))}
                  className="w-full rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-slate-800">{row.restaurant_name}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-sm text-slate-500">
                        <MapPin className="h-4 w-4 text-orange-500" />
                        {row.delivery_address_full || row.restaurant_address || '—'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-orange-500">₹{orderEarnings(row)}</p>
                      <p className="text-xs text-slate-400">
                        {format(new Date(row.delivered_at || row.created_at), 'dd MMM yyyy')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-3 py-1 text-xs font-semibold",
                        label === "Delivered"
                          ? "bg-green-50 text-green-700"
                          : label === "Cancelled"
                            ? "bg-red-50 text-red-700"
                            : "bg-orange-50 text-orange-500",
                      )}
                    >
                      {label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock3 className="h-3.5 w-3.5" />
                      {duration != null ? `${duration} min` : '—'}
                    </span>
                    <span className="text-xs text-slate-400">#{row.order_number}</span>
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
                            <p className="font-semibold text-slate-800">Delivery details</p>
                            <p><span className="font-medium">Customer:</span> {row.customer_name}</p>
                            <p><span className="font-medium">Phone:</span> {row.customer_phone || '—'}</p>
                            <p className="inline-flex items-start gap-2">
                              <Navigation2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                              {row.delivery_address_full || 'Address not available'}
                            </p>
                            {row.delivery_instructions ? (
                              <p className="text-xs text-slate-500">Note: {row.delivery_instructions}</p>
                            ) : null}
                          </div>
                          <div className="space-y-2 text-sm text-slate-600">
                            <p className="font-semibold text-slate-800">Order summary</p>
                            <ul className="space-y-1">
                              {row.items.map((item) => (
                                <li key={`${item.menu_item_name}-${item.quantity}`}>
                                  {item.quantity}× {item.menu_item_name} — ₹{formatMoneyAmount(item.item_total)}
                                </li>
                              ))}
                            </ul>
                            <p>Delivery fee: ₹{row.delivery_fee}</p>
                            <p>Order total: ₹{row.total_amount}</p>
                            <p className="font-semibold text-slate-800">Your earning: ₹{orderEarnings(row)}</p>
                          </div>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.button>
              );
            })}
          </div>
        )}

        {!loading && !rows.length ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center shadow-sm">
            <PackageCheck className="mx-auto h-12 w-12 text-orange-500" />
            <p className="mt-3 text-xl font-semibold text-slate-800">No history yet</p>
            <p className="mt-1 text-sm text-slate-500">Completed deliveries will appear here automatically.</p>
            <Link to="/delivery-agent/home">
              <Button className="mt-5 rounded-2xl bg-orange-500 text-white shadow-sm transition-all duration-300 hover:scale-[1.01] hover:bg-orange-600 hover:shadow-md">
                Go Online
              </Button>
            </Link>
          </div>
        ) : null}
      </div>
    </DeliveryAgentPanelLayout>
  );
};

export default DeliveryAgentHistory;
