import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, Flame, IndianRupee, Loader2, ShoppingCart, Users } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { motion } from "framer-motion";
import { format, parseISO } from "date-fns";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { adminPlatformApi } from "@/services/adminPlatformService";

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

  return (
    <span>
      {prefix}
      {display.toLocaleString()}
    </span>
  );
};

const AdminDashboard = () => {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => {
      const { data: res } = await adminPlatformApi.dashboard();
      return res;
    },
  });

  const revenueChart = useMemo(
    () =>
      (data?.revenue_trend ?? []).map((row) => ({
        label: format(parseISO(row.date), "MMM d"),
        revenue: parseFloat(row.revenue),
      })),
    [data?.revenue_trend],
  );

  const kpis = data?.kpis;

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <motion.div
        className="space-y-6"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
      >
        <motion.h1
          className="text-2xl font-bold text-slate-800"
          variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
        >
          Platform Dashboard
        </motion.h1>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Restaurants", icon: Building2, value: kpis?.total_restaurants ?? 0 },
            { label: "Users", icon: Users, value: kpis?.total_users ?? 0 },
            { label: "Orders Today", icon: ShoppingCart, value: kpis?.orders_today ?? 0 },
            {
              label: "Revenue Today",
              icon: IndianRupee,
              value: parseFloat(kpis?.revenue_today ?? "0"),
              prefix: "Rs ",
            },
          ].map((stat) => (
            <motion.div
              key={stat.label}
              variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
              className="rounded-2xl border-l-2 border-l-transparent bg-white p-4 shadow-sm transition-all duration-300 ease-in-out hover:-translate-y-1 hover:border-l-orange-500 hover:shadow-lg hover:shadow-orange-100/70"
            >
              <Link
                to={
                  stat.label === "Restaurants"
                    ? "/admin/restaurants"
                    : stat.label === "Users"
                      ? "/admin/users"
                      : "/admin/orders"
                }
                className="block"
              >
              <div className="mb-3 flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">{stat.label}</span>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-orange-500">
                  <stat.icon className="h-5 w-5" />
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-800">
                <AnimatedValue value={stat.value} prefix={stat.prefix} />
              </p>
              <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-600">
                <Flame className="h-3.5 w-3.5" /> Live
              </p>
              </Link>
            </motion.div>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <motion.div
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
            className="rounded-2xl bg-white p-4 shadow-sm"
          >
            <h2 className="mb-3 text-lg font-bold">Revenue Trend (30 days)</h2>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={revenueChart}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip formatter={(v: number) => [`Rs ${v.toLocaleString()}`, "Revenue"]} />
                <Line dataKey="revenue" stroke="#f97316" strokeWidth={2.5} name="Revenue" />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>

          <motion.div
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
            className="rounded-2xl bg-white p-4 shadow-sm"
          >
            <h2 className="mb-3 text-lg font-bold">Top Restaurants</h2>
            <div className="space-y-2">
              {(data?.top_restaurants ?? []).map((row, idx) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {idx + 1}. {row.name}
                    </p>
                    <p className="text-xs text-slate-500">{row.orders} orders</p>
                  </div>
                  <p className="font-semibold text-orange-600">
                    Rs {parseFloat(row.revenue).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        <motion.div
          variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
          className="rounded-2xl bg-white p-4 shadow-sm"
        >
          <h2 className="mb-3 text-lg font-bold">Recent Platform Orders</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">Restaurant</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recent_orders ?? []).map((row, idx) => (
                  <tr
                    key={row.order_number}
                    className={`border-b ${idx % 2 === 0 ? "bg-gray-50" : "bg-white"} hover:bg-orange-50/40`}
                  >
                    <td className="px-3 py-2 font-medium">
                      <Link
                        to={`/admin/orders?search=${encodeURIComponent(row.order_number)}`}
                        className="text-orange-600 hover:underline"
                      >
                        {row.order_number}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{row.restaurant}</td>
                    <td className="px-3 py-2">
                      <StatusPill
                        label={row.status}
                        tone={
                          row.status === "completed"
                            ? "green"
                            : row.status === "cancelled"
                              ? "red"
                              : "amber"
                        }
                      />
                    </td>
                    <td className="px-3 py-2">Rs {parseFloat(row.amount).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </motion.div>
    </AdminPanelLayout>
  );
};

export default AdminDashboard;
