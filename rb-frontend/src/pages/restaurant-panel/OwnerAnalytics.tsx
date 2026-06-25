import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import { Loader2, Download } from "lucide-react";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { useBranchContext } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import { getOwnerAnalytics, downloadOwnerAnalyticsCsv } from "@/services/ownerAnalyticsApi";

const colors = ["#f97316", "#f59e0b", "#fb923c", "#fdba74"];

const OwnerAnalytics = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [exporting, setExporting] = useState(false);

  const analyticsQuery = useQuery({
    queryKey: ["owner-analytics", restaurantId, branchId, period],
    queryFn: () =>
      getOwnerAnalytics(restaurantId!, {
        period,
        branch_id: branchId ?? undefined,
      }),
    enabled: Boolean(restaurantId),
  });

  const data = analyticsQuery.data;

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a restaurant to view analytics.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Analytics</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting || !restaurantId}
              onClick={async () => {
                if (!restaurantId) return;
                setExporting(true);
                try {
                  await downloadOwnerAnalyticsCsv(restaurantId, {
                    period,
                    branch_id: branchId ?? undefined,
                  });
                } catch {
                  // toast optional
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
            <div className="flex rounded-xl bg-slate-100 p-1">
            {(["week", "month"] as const).map((item) => (
              <Button
                key={item}
                size="sm"
                variant={period === item ? "default" : "ghost"}
                className={cn(period === item && "bg-white text-orange-600 shadow-sm")}
                onClick={() => setPeriod(item)}
              >
                {item === "week" ? "7 days" : "30 days"}
              </Button>
            ))}
            </div>
          </div>
        </div>

        {analyticsQuery.isLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : analyticsQuery.isError || !data ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-800">
            Failed to load analytics. Please try again.
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Total revenue", value: `₹${parseFloat(data.summary.total_revenue).toFixed(0)}` },
                { label: "Orders", value: String(data.summary.total_orders) },
                { label: "Avg order value", value: `₹${parseFloat(data.summary.avg_order_value).toFixed(0)}` },
                { label: "Repeat customers", value: `${data.summary.repeat_customer_rate}%` },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border bg-white p-4 shadow-sm">
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-800">{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-2 text-lg font-bold">Revenue by Day</h2>
                {data.revenue_by_day.length === 0 ? (
                  <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                    No completed orders in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={data.revenue_by_day.map((row) => ({
                        ...row,
                        label: row.date ? format(parseISO(row.date), "EEE d") : row.label,
                      }))}
                    >
                      <XAxis dataKey="label" tickLine={false} axisLine={false} />
                      <YAxis tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#f97316" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-2 text-lg font-bold">Order Type Breakdown</h2>
                {data.order_type_breakdown.length === 0 ? (
                  <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                    No orders in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={data.order_type_breakdown}
                        dataKey="value"
                        nameKey="name"
                        outerRadius={96}
                        innerRadius={54}
                      >
                        {data.order_type_breakdown.map((_, idx) => (
                          <Cell key={idx} fill={colors[idx % colors.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-bold">Peak Hours Heatmap</h2>
                <p className="mb-2 text-xs text-muted-foreground">Rows: Mon–Sun · Columns: time blocks across the day</p>
                <div className="space-y-1">
                  {data.peak_hours.map((row, rowIdx) => (
                    <div key={rowIdx} className="grid grid-cols-7 gap-1">
                      {row.map((cell, colIdx) => {
                        const maxCell = Math.max(...data.peak_hours.flat(), 1);
                        const intensity = Math.min(1, cell / maxCell);
                        return (
                          <div
                            key={`${rowIdx}-${colIdx}`}
                            className="flex h-8 items-center justify-center rounded text-center text-[10px] font-semibold"
                            style={{
                              backgroundColor: `rgba(249, 115, 22, ${0.12 + intensity * 0.75})`,
                              color: intensity > 0.55 ? "white" : "#9a3412",
                            }}
                            title={`${cell} orders`}
                          >
                            {cell || ""}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-bold">Best Selling Items</h2>
                {data.best_selling_items.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                    No item sales in this period.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.best_selling_items.map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-2"
                      >
                        <span className="w-5 text-sm font-bold text-gray-500">{idx + 1}</span>
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{item.name}</p>
                          <p className="text-xs text-gray-500">{item.sold} sold</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm font-medium text-orange-700">
                  Customer repeat rate: {data.summary.repeat_customer_rate}%
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAnalytics;
