import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { ownerRevenueSeries, peakHourHeatmap } from "@/data/panelMockData";

const orderTypeBreakdown = [
  { name: "Delivery", value: 45 },
  { name: "Dine-in", value: 28 },
  { name: "Takeaway", value: 17 },
  { name: "Drive-through", value: 10 },
];

const colors = ["#f97316", "#f59e0b", "#fb923c", "#fdba74"];

const bestSelling = [
  { name: "Butter Chicken", sold: 812, image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=500&q=80&auto=format&fit=crop" },
  { name: "Paneer Tikka", sold: 631, image: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&q=80&auto=format&fit=crop" },
  { name: "Veg Biryani", sold: 588, image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=500&q=80&auto=format&fit=crop" },
  { name: "Chocolate Lava", sold: 473, image: "https://images.unsplash.com/photo-1617305855058-336d8b007e8c?w=500&q=80&auto=format&fit=crop" },
];

const OwnerAnalytics = () => {
  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Analytics</h1>

        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-lg font-bold">Revenue by Day</h2>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={ownerRevenueSeries.week}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#f97316" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-lg font-bold">Order Type Breakdown</h2>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={orderTypeBreakdown} dataKey="value" nameKey="name" outerRadius={96} innerRadius={54}>
                  {orderTypeBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={colors[idx % colors.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Peak Hours Heatmap</h2>
            <div className="space-y-1">
              {peakHourHeatmap.map((row, rowIdx) => (
                <div key={rowIdx} className="grid grid-cols-7 gap-1">
                  {row.map((cell, colIdx) => {
                    const intensity = Math.min(1, cell / 50);
                    return (
                      <div
                        key={`${rowIdx}-${colIdx}`}
                        className="h-8 rounded text-center text-[10px] font-semibold"
                        style={{ backgroundColor: `rgba(249, 115, 22, ${0.15 + intensity * 0.75})`, color: intensity > 0.6 ? "white" : "#9a3412" }}
                      >
                        {cell}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Best Selling Items</h2>
            <div className="space-y-2">
              {bestSelling.map((item, idx) => (
                <div key={item.name} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-2">
                  <span className="w-5 text-sm font-bold text-gray-500">{idx + 1}</span>
                  <img src={item.image} alt={item.name} className="h-10 w-10 rounded-lg object-cover" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="text-xs text-gray-500">{item.sold} sold</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm font-medium text-orange-700">Customer Repeat Rate: 38.7%</div>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAnalytics;
