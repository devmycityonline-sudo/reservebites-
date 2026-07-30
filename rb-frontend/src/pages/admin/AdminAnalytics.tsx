import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminPlatformApi } from "@/services/adminPlatformService";

const AdminAnalytics = () => {
  const [days, setDays] = useState(30);
  const [useCustomRange, setUseCustomRange] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const incompleteCustomRange = useCustomRange && (!fromDate || !toDate);
  const invalidCustomRange =
    useCustomRange && Boolean(fromDate) && Boolean(toDate) && fromDate > toDate;
  const customRangeBlocked = incompleteCustomRange || invalidCustomRange;
  const queryParams =
    useCustomRange && fromDate && toDate && !invalidCustomRange
      ? { from: fromDate, to: toDate }
      : { days };

  const { data, isLoading } = useQuery({
    queryKey: ["admin-analytics", queryParams],
    queryFn: async () => {
      const { data: res } = await adminPlatformApi.analytics(queryParams);
      return res;
    },
    enabled: !useCustomRange || (!incompleteCustomRange && !invalidCustomRange),
  });

  const categoryChart = useMemo(
    () =>
      (data?.category_popularity ?? []).map((row) => ({
        cat: row.category,
        v: row.orders,
      })),
    [data?.category_popularity],
  );

  const userGrowthChart = useMemo(
    () =>
      (data?.user_growth ?? []).map((row) => ({
        label: format(parseISO(row.date), "MMM d"),
        users: row.new_users,
      })),
    [data?.user_growth],
  );

  const peakChart = useMemo(
    () =>
      (data?.peak_hours ?? []).map((row) => ({
        hour: `${row.hour}:00`,
        orders: row.orders,
      })),
    [data?.peak_hours],
  );

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Platform Analytics</h1>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={useCustomRange}
                onChange={(e) => setUseCustomRange(e.target.checked)}
              />
              Custom range
            </label>
            {useCustomRange ? (
              <>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-10 rounded-xl border border-gray-200 px-3 text-sm"
                  aria-invalid={customRangeBlocked}
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="h-10 rounded-xl border border-gray-200 px-3 text-sm"
                  aria-invalid={customRangeBlocked}
                />
              </>
            ) : (
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-10 rounded-xl border border-gray-200 px-3 text-sm"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            )}
          </div>
        </div>

        {incompleteCustomRange ? (
          <p className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Please select both a start and end date. Charts will not refresh until the range is complete.
          </p>
        ) : null}

        {invalidCustomRange ? (
          <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            Start date must be on or before end date. Charts will not refresh until the range is fixed.
          </p>
        ) : null}

        {isLoading && !customRangeBlocked ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : customRangeBlocked ? null : (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-bold">Peak Hours</h2>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={peakChart}>
                    <XAxis dataKey="hour" tickLine={false} axisLine={false} interval={2} />
                    <YAxis tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Bar dataKey="orders" fill="#f97316" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-bold">Category Popularity</h2>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={categoryChart}>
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
                  <LineChart data={userGrowthChart}>
                    <XAxis dataKey="label" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Line dataKey="users" stroke="#f97316" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-bold">City Order Volumes</h2>
                <div className="grid max-h-[250px] gap-2 overflow-y-auto md:grid-cols-2">
                  {(data?.city_wise_orders ?? []).map((row) => (
                    <div key={row.city} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                      <p className="font-semibold">{row.city}</p>
                      <p className="text-gray-600">{row.orders.toLocaleString()} orders</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAnalytics;
