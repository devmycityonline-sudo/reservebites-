import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, IndianRupee, Loader2, MapPin, ShoppingCart } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { adminPlatformApi } from "@/services/adminPlatformService";

const AreaAdminDashboard = () => {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-area-dashboard"],
    queryFn: async () => {
      const { data: res } = await adminPlatformApi.areaDashboard();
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

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  const cities = data?.area_cities?.length ? data.area_cities.join(", ") : "your assigned area";

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Regional Dashboard</h1>
          <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <MapPin className="h-4 w-4" />
            Coverage: {cities}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link
            to="/admin/restaurants"
            className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md"
          >
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Approved restaurants</span>
              <Building2 className="h-5 w-5 text-orange-500" />
            </div>
            <p className="text-2xl font-bold">{data?.kpis.restaurants_in_area ?? 0}</p>
          </Link>
          <Link
            to="/admin/restaurants/pending"
            className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md"
          >
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Pending applications</span>
              <Building2 className="h-5 w-5 text-amber-500" />
            </div>
            <p className="text-2xl font-bold">{data?.kpis.pending_applications ?? 0}</p>
          </Link>
          <Link
            to="/admin/orders"
            className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md"
          >
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Orders today</span>
              <ShoppingCart className="h-5 w-5 text-orange-500" />
            </div>
            <p className="text-2xl font-bold">{data?.kpis.orders_today ?? 0}</p>
          </Link>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Revenue today</span>
              <IndianRupee className="h-5 w-5 text-emerald-500" />
            </div>
            <p className="text-2xl font-bold">
              Rs {parseFloat(data?.kpis.revenue_today ?? "0").toLocaleString()}
            </p>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Revenue trend (30 days)</h2>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={revenueChart}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip formatter={(v: number) => [`Rs ${v.toLocaleString()}`, "Revenue"]} />
                <Line dataKey="revenue" stroke="#f97316" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Top restaurants in area</h2>
            <div className="space-y-2">
              {(data?.top_restaurants ?? []).map((row, idx) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-semibold">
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
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent orders in area</h2>
            <Link to="/admin/orders" className="text-sm font-medium text-orange-600 hover:underline">
              View all
            </Link>
          </div>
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
                {(data?.recent_orders ?? []).map((row) => (
                  <tr key={row.order_number} className="border-b hover:bg-orange-50/40">
                    <td className="px-3 py-2">
                      <Link to={`/admin/orders?search=${encodeURIComponent(row.order_number)}`} className="font-medium text-orange-600 hover:underline">
                        {row.order_number}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{row.restaurant}</td>
                    <td className="px-3 py-2">
                      <StatusPill label={row.status} tone={row.status === "completed" ? "green" : "amber"} />
                    </td>
                    <td className="px-3 py-2">Rs {parseFloat(row.amount).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AreaAdminDashboard;
