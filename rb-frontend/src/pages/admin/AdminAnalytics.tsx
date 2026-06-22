import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminRevenueTrend, peakHourHeatmap } from "@/data/panelMockData";

const cityOrders = [
  { city: "Ahmedabad", orders: 21200 },
  { city: "Surat", orders: 12400 },
  { city: "Vadodara", orders: 9300 },
  { city: "Rajkot", orders: 7200 },
];

const userGrowth = [
  { month: "Jan", users: 410000 },
  { month: "Feb", users: 438000 },
  { month: "Mar", users: 466000 },
  { month: "Apr", users: 521000 },
];

const AdminAnalytics = () => {
  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Platform Analytics</h1>

        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">City-wise Order Heatmap</h2>
            <div className="grid grid-cols-7 gap-1">
              {peakHourHeatmap.flatMap((row, rowIdx) =>
                row.map((cell, colIdx) => {
                  const intensity = Math.min(1, cell / 50);
                  return <div key={`${rowIdx}-${colIdx}`} className="h-8 rounded text-center text-[10px]" style={{ backgroundColor: `rgba(249, 115, 22, ${0.12 + 0.8 * intensity})`, color: intensity > 0.6 ? "white" : "#9a3412" }}>{cell}</div>;
                }),
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Category Popularity</h2>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={[{ cat: "North Indian", v: 30 }, { cat: "Chinese", v: 22 }, { cat: "Italian", v: 16 }, { cat: "Beverages", v: 14 }, { cat: "Desserts", v: 12 }] }>
                <XAxis dataKey="cat" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="v" fill="#f59e0b" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">User Growth</h2>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={userGrowth}>
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Line dataKey="users" stroke="#f97316" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Revenue by Order Type</h2>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={adminRevenueTrend}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Line dataKey="delivery" stroke="#f97316" strokeWidth={2.5} />
                <Line dataKey="dineIn" stroke="#f59e0b" strokeWidth={2.5} />
                <Line dataKey="takeaway" stroke="#fb923c" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">City Order Volumes</h2>
          <div className="grid gap-2 md:grid-cols-4">
            {cityOrders.map((row) => (
              <div key={row.city} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                <p className="font-semibold">{row.city}</p>
                <p className="text-gray-600">{row.orders.toLocaleString()} orders</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAnalytics;
