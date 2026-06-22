import { useMemo, useState } from "react";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { adminOrders, adminRestaurants } from "@/data/panelMockData";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const AdminOrders = () => {
  const [filters, setFilters] = useState({ date: "", type: "all", status: "all", restaurant: "all", city: "all" });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      adminOrders.filter((order) => {
        if (filters.type !== "all" && order.orderType !== filters.type) return false;
        if (filters.status !== "all" && order.status !== filters.status) return false;
        if (filters.restaurant !== "all" && order.restaurant !== filters.restaurant) return false;
        if (filters.city !== "all" && order.city !== filters.city) return false;
        if (filters.date && !order.createdAt.startsWith(filters.date)) return false;
        return true;
      }),
    [filters],
  );

  const selected = adminOrders.find((order) => order.id === selectedId) ?? null;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Platform Orders</h1>

        <div className="grid gap-2 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-5">
          <Input type="date" value={filters.date} onChange={(event) => setFilters((prev) => ({ ...prev, date: event.target.value }))} />
          <select className="rounded-xl border border-gray-200 px-3 text-sm" value={filters.type} onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}>
            <option value="all">All types</option><option value="delivery">Delivery</option><option value="dine-in">Dine-in</option><option value="takeaway">Takeaway</option><option value="drive-through">Drive-through</option>
          </select>
          <select className="rounded-xl border border-gray-200 px-3 text-sm" value={filters.status} onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}>
            <option value="all">All status</option><option value="pending">Pending</option><option value="in-progress">In Progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
          </select>
          <select className="rounded-xl border border-gray-200 px-3 text-sm" value={filters.restaurant} onChange={(event) => setFilters((prev) => ({ ...prev, restaurant: event.target.value }))}>
            <option value="all">All restaurants</option>
            {adminRestaurants.map((row) => <option key={row.id} value={row.name}>{row.name}</option>)}
          </select>
          <select className="rounded-xl border border-gray-200 px-3 text-sm" value={filters.city} onChange={(event) => setFilters((prev) => ({ ...prev, city: event.target.value }))}>
            <option value="all">All cities</option><option>Ahmedabad</option><option>Surat</option><option>Vadodara</option><option>Rajkot</option>
          </select>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500"><th className="px-3 py-2">Order</th><th className="px-3 py-2">Restaurant</th><th className="px-3 py-2">City</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Created</th><th className="px-3 py-2">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id} className={"border-b " + (idx % 2 === 0 ? "bg-gray-50" : "bg-white") + " hover:bg-orange-50/40"}>
                    <td className="px-3 py-2 font-medium">{row.id}</td>
                    <td className="px-3 py-2">{row.restaurant}</td>
                    <td className="px-3 py-2">{row.city}</td>
                    <td className="px-3 py-2">{row.orderType}</td>
                    <td className="px-3 py-2"><StatusPill label={row.status} tone={row.status === "completed" ? "green" : row.status === "cancelled" ? "red" : "amber"} /></td>
                    <td className="px-3 py-2">Rs {row.amount}</td>
                    <td className="px-3 py-2">{row.createdAt}</td>
                    <td className="px-3 py-2"><button type="button" className="text-sm font-semibold text-orange-600" onClick={() => setSelectedId(row.id)}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <Dialog open={Boolean(selected)} onOpenChange={() => setSelectedId(null)}>
          <DialogContent className="max-w-xl rounded-2xl">
            <DialogHeader><DialogTitle>Order Detail</DialogTitle></DialogHeader>
            {selected ? (
              <div className="space-y-2 text-sm">
                <p><span className="font-semibold">Order ID:</span> {selected.id}</p>
                <p><span className="font-semibold">Restaurant:</span> {selected.restaurant}</p>
                <p><span className="font-semibold">Type:</span> {selected.orderType}</p>
                <p><span className="font-semibold">Amount:</span> Rs {selected.amount}</p>
                <p><span className="font-semibold">Timeline:</span> Received → Accepted → Preparing → Completed</p>
                <p><span className="font-semibold">Delivery Agent:</span> AG-102 (for delivery orders only)</p>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminOrders;
