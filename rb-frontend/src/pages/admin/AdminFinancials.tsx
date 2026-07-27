import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminPlatformApi,
  type AdminFinancialsResponse,
} from "@/services/adminPlatformService";
import api from "@/lib/axios";

const AdminFinancials = () => {
  const [data, setData] = useState<AdminFinancialsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(30);
  const [refundOrderId, setRefundOrderId] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await adminPlatformApi.financials({ days });
      setData(res);
    } catch {
      toast.error("Failed to load financials.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitTaxRefund = async () => {
    const id = Number(refundOrderId);
    if (!id) {
      toast.error("Enter a valid order id");
      return;
    }
    setRefundBusy(true);
    try {
      const res = await api.post(`/api/admin/orders/${id}/tax-refund/`, {
        mode: "full",
        reason: refundReason || "Admin tax refund",
      });
      const payload = res.data?.data;
      toast.success(
        `Full refund recorded. Invoice ${payload?.invoice_number || "—"} preserved.`,
      );
      setRefundOrderId("");
      setRefundReason("");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data
          ?.message ||
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Tax refund failed";
      toast.error(String(msg));
    } finally {
      setRefundBusy(false);
    }
  };

  const gross = parseFloat(data?.summary.gross_revenue || "0");
  const commission = parseFloat(data?.summary.commission || "0");
  const payouts = parseFloat(data?.summary.net_payout || "0");
  const rate = parseFloat(data?.summary.commission_rate || "0.15") * 100;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Financials</h1>
            {data ? (
              <p className="mt-1 text-sm text-gray-500">
                {data.period.from} to {data.period.to} • {data.summary.order_count} completed orders
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="h-10 rounded-xl border border-gray-200 px-3 text-sm"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <Button variant="outline" asChild>
              <Link to="/admin/settlements">Weekly settlements</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/admin/tax">GST Tax</Link>
            </Button>
          </div>
        </div>

        <section className="rounded-2xl border bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-lg font-bold">Tax refund / reverse</h2>
          <p className="mb-3 text-sm text-gray-500">
            Reverses snapshotted GST (never live rates). Invoice numbers are preserved and logged —
            never reused.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Order ID</Label>
              <Input
                value={refundOrderId}
                onChange={(e) => setRefundOrderId(e.target.value)}
                placeholder="e.g. 1234"
                className="w-36"
              />
            </div>
            <div className="min-w-[220px] flex-1 space-y-1">
              <Label>Reason</Label>
              <Input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Admin full tax refund"
              />
            </div>
            <Button
              disabled={refundBusy}
              onClick={() => void submitTaxRefund()}
              className="bg-[#f05a28] hover:bg-[#d94f21]"
            >
              Full cancel + tax reverse
            </Button>
          </div>
        </section>

        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Gross Revenue</p>
                <p className="text-2xl font-bold">₹{gross.toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Commission ({rate.toFixed(1)}%)</p>
                <p className="text-2xl font-bold">₹{commission.toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Net Payouts</p>
                <p className="text-2xl font-bold">₹{payouts.toLocaleString("en-IN")}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Restaurant Revenue Breakdown</h2>
              {!data?.rows.length ? (
                <p className="py-10 text-center text-gray-500">
                  No completed orders in this period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-500">
                        <th className="px-3 py-2">Restaurant</th>
                        <th className="px-3 py-2">Orders</th>
                        <th className="px-3 py-2">Revenue</th>
                        <th className="px-3 py-2">Commission</th>
                        <th className="px-3 py-2">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => (
                        <tr key={row.restaurant_id} className="border-b last:border-0">
                          <td className="px-3 py-2 font-medium">{row.restaurant}</td>
                          <td className="px-3 py-2">{row.orders}</td>
                          <td className="px-3 py-2">
                            ₹{parseFloat(row.revenue).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2">
                            ₹{parseFloat(row.commission).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2">
                            ₹
                            {(
                              parseFloat(row.revenue) - parseFloat(row.commission)
                            ).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminPanelLayout>
  );
};

export default AdminFinancials;
