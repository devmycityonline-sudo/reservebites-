import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Download } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoneyAmount } from "@/lib/formatMoney";
import {
  adminPlatformApi,
  type AdminOrderDetail,
  type AdminOrderListItem,
} from "@/services/adminPlatformService";

const statusTone = (status: string): "green" | "red" | "amber" => {
  if (status === "completed") return "green";
  if (status === "cancelled") return "red";
  return "amber";
};

const AdminOrders = () => {
  const [rows, setRows] = useState<AdminOrderListItem[]>([]);
  const [restaurants, setRestaurants] = useState<Array<{ id: number; name: string; city: string }>>(
    [],
  );
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState({
    date: "",
    type: "all",
    status: "all",
    restaurant: "all",
    city: "all",
    search: "",
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<AdminOrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminPlatformApi.orders({
        page,
        page_size: 15,
        date: filters.date || undefined,
        type: filters.type === "all" ? undefined : filters.type,
        status: filters.status === "all" ? undefined : filters.status,
        restaurant: filters.restaurant === "all" ? undefined : filters.restaurant,
        city: filters.city === "all" ? undefined : filters.city,
        search: filters.search || undefined,
      });
      setRows(data.results);
      setTotalPages(data.total_pages);
      setRestaurants(data.restaurants);
      setCities(data.cities);
    } catch {
      toast.error("Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await adminPlatformApi.downloadOrdersCsv({
        date: filters.date || undefined,
        type: filters.type === "all" ? undefined : filters.type,
        status: filters.status === "all" ? undefined : filters.status,
        restaurant: filters.restaurant === "all" ? undefined : filters.restaurant,
        city: filters.city === "all" ? undefined : filters.city,
        search: filters.search || undefined,
      });
      toast.success("Orders exported");
    } catch {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const openDetail = async (id: number) => {
    setSelectedId(id);
    setSelected(null);
    setDetailLoading(true);
    try {
      const { data } = await adminPlatformApi.orderDetail(id);
      setSelected(data);
    } catch {
      toast.error("Failed to load order detail.");
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Platform Orders</h1>
          <Button variant="outline" disabled={exporting || loading} onClick={() => void handleExportCsv()}>
            {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Export CSV
          </Button>
        </div>

        <div className="grid gap-2 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-6">
          <Input
            placeholder="Search order #"
            value={filters.search}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, search: event.target.value }));
              setPage(1);
            }}
          />
          <Input
            type="date"
            value={filters.date}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, date: event.target.value }));
              setPage(1);
            }}
          />
          <select
            className="rounded-xl border border-gray-200 px-3 text-sm"
            value={filters.type}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, type: event.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All types</option>
            <option value="delivery">Delivery</option>
            <option value="dine-in">Dine-in</option>
            <option value="takeaway">Takeaway</option>
            <option value="drive-through">Drive-through</option>
          </select>
          <select
            className="rounded-xl border border-gray-200 px-3 text-sm"
            value={filters.status}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, status: event.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All status</option>
            <option value="pending">Pending</option>
            <option value="in-progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            className="rounded-xl border border-gray-200 px-3 text-sm"
            value={filters.restaurant}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, restaurant: event.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All restaurants</option>
            {restaurants.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            className="rounded-xl border border-gray-200 px-3 text-sm"
            value={filters.city}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, city: event.target.value }));
              setPage(1);
            }}
          >
            <option value="all">All cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Restaurant</th>
                  <th className="px-3 py-2">City</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Tax</th>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Created</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 8 }).map((_, idx) => (
                      <tr key={idx} className="border-b">
                        <td colSpan={11} className="px-3 py-3">
                          <div className="orange-skeleton h-10 w-full rounded-lg" />
                        </td>
                      </tr>
                    ))
                  : rows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className={`border-b ${idx % 2 === 0 ? "bg-gray-50" : "bg-white"} hover:bg-orange-50/40`}
                      >
                        <td className="px-3 py-2 font-medium">{row.order_number}</td>
                        <td className="px-3 py-2">{row.customer_name}</td>
                        <td className="px-3 py-2">{row.restaurant_name}</td>
                        <td className="px-3 py-2">{row.city || "—"}</td>
                        <td className="px-3 py-2">{row.order_type}</td>
                        <td className="px-3 py-2">
                          <StatusPill label={row.status} tone={statusTone(row.status)} />
                        </td>
                        <td className="px-3 py-2">₹{parseFloat(row.amount).toLocaleString()}</td>
                        <td className="px-3 py-2">
                          {row.is_inter_state_tax || parseFloat(row.igst_amount ?? "0") > 0
                            ? `IGST ₹${parseFloat(row.igst_amount ?? row.tax_amount ?? "0").toFixed(2)}`
                            : parseFloat(row.cgst_amount ?? "0") > 0 ||
                                parseFloat(row.sgst_amount ?? "0") > 0
                              ? `CGST+SGST ₹${(
                                  parseFloat(row.cgst_amount ?? "0") + parseFloat(row.sgst_amount ?? "0")
                                ).toFixed(2)}`
                              : parseFloat(row.tax_amount ?? "0") > 0
                                ? `₹${parseFloat(row.tax_amount ?? "0").toFixed(2)}`
                                : "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{row.invoice_number || "—"}</td>
                        <td className="px-3 py-2">
                          {format(new Date(row.created_at), "MMM d, h:mm a")}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="text-sm font-semibold text-orange-600"
                            onClick={() => void openDetail(row.id)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {!loading && rows.length === 0 ? (
            <p className="py-10 text-center text-gray-500">No orders match your filters.</p>
          ) : null}

          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <Button
              variant="outline"
              className="h-8"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="rounded-md bg-orange-100 px-2 py-1 text-orange-700">{page}</span>
            <span>of {totalPages}</span>
            <Button
              variant="outline"
              className="h-8"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>

        <Dialog
          open={Boolean(selectedId)}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedId(null);
              setSelected(null);
            }
          }}
        >
          <DialogContent className="max-w-xl rounded-2xl">
            <DialogHeader>
              <DialogTitle>Order Detail</DialogTitle>
            </DialogHeader>
            {detailLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
              </div>
            ) : selected ? (
              <div className="space-y-3 text-sm">
                <p>
                  <span className="font-semibold">Order:</span> #{selected.order_number}
                </p>
                <p>
                  <span className="font-semibold">Restaurant:</span> {selected.restaurant_name} (
                  {selected.branch_name})
                </p>
                <p>
                  <span className="font-semibold">Customer:</span> {selected.customer_name}
                  {selected.customer_phone ? ` • ${selected.customer_phone}` : ""}
                </p>
                <p>
                  <span className="font-semibold">Type:</span> {selected.order_type} •{" "}
                  {selected.status_label}
                </p>
                <p>
                  <span className="font-semibold">Amount:</span> ₹
                  {parseFloat(selected.amount).toLocaleString()}
                </p>
                <p>
                  <span className="font-semibold">Invoice:</span>{" "}
                  {selected.invoice_number || "—"}
                </p>
                {selected.is_inter_state_tax || parseFloat(selected.igst_amount ?? "0") > 0 ? (
                  <p>
                    <span className="font-semibold">IGST:</span> ₹
                    {parseFloat(selected.igst_amount ?? selected.tax_amount ?? "0").toFixed(2)}
                  </p>
                ) : (
                  <>
                    <p>
                      <span className="font-semibold">CGST:</span> ₹
                      {parseFloat(selected.cgst_amount ?? "0").toFixed(2)}
                    </p>
                    <p>
                      <span className="font-semibold">SGST:</span> ₹
                      {parseFloat(selected.sgst_amount ?? "0").toFixed(2)}
                    </p>
                  </>
                )}
                <p>
                  <span className="font-semibold">Restaurant GSTIN:</span>{" "}
                  {selected.restaurant_gstin || "—"}
                </p>
                <p>
                  <span className="font-semibold">Platform GSTIN:</span>{" "}
                  {selected.platform_gstin || "—"}
                </p>
                <p>
                  <span className="font-semibold">Payment:</span> {selected.payment_method} •{" "}
                  {selected.payment_status}
                </p>
                {selected.delivery_agent_name ? (
                  <p>
                    <span className="font-semibold">Delivery agent:</span>{" "}
                    {selected.delivery_agent_name}
                    {selected.delivery_agent_phone ? ` (${selected.delivery_agent_phone})` : ""}
                  </p>
                ) : null}
                <div>
                  <p className="mb-1 font-semibold">Items</p>
                  <ul className="space-y-1 text-gray-600">
                    {selected.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity}× {item.name} — ₹{formatMoneyAmount(item.item_total)}
                      </li>
                    ))}
                  </ul>
                </div>
                {selected.status_logs.length > 0 ? (
                  <div>
                    <p className="mb-1 font-semibold">Timeline</p>
                    <ul className="space-y-1 text-gray-600">
                      {selected.status_logs.map((log, i) => (
                        <li key={i}>
                          {log.new_status} • {format(new Date(log.changed_at), "MMM d, h:mm a")}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminOrders;
