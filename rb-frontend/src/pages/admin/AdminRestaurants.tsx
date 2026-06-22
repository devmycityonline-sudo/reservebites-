import { useEffect, useMemo, useState } from "react";
import { Building2, CheckCircle2, Eye, FileText, Loader2, MapPin, XCircle, ShieldCheck } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminRestaurants } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ApplicationReadOnlyPanel from "@/components/restaurant-register/ApplicationReadOnlyPanel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  approveRestaurant,
  fetchPendingRestaurants,
  rejectRestaurant,
  getAdminApplicationDetail,
} from "@/services/ownerRegisterService";
import type { PendingRestaurant } from "@/types/restaurantRegister";

type RestaurantStatus = "all" | "active" | "pending" | "suspended";

type SortBy = "name" | "ordersToday" | "revenue";

type AdminRestaurant = (typeof adminRestaurants)[number] & {
  branches: Array<{ id: string; address: string; status: "active" | "pending" | "suspended"; orders: number }>;
  joined: string;
  cover_image_url?: string | null;
};

const PAGE_SIZE = 6;

const RestaurantLogo = ({ url, name }: { url?: string | null; name: string }) => {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-orange-100 text-orange-600 transition-all duration-300 group-hover:scale-110 group-hover:shadow-sm">
        <Building2 className="h-4 w-4" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={name}
      className="h-9 w-9 rounded-lg object-cover ring-1 ring-orange-100"
      onError={() => setFailed(true)}
    />
  );
};

const refreshAdminNotifications = () => {
  window.dispatchEvent(new Event('rb-admin-notifications-refresh'));
};

const withBranches: AdminRestaurant[] = adminRestaurants.map((row, index) => ({
  ...row,
  branches: [
    { id: `${row.id}-B1`, address: `${row.city} Main Street`, status: row.status as "active" | "pending" | "suspended", orders: row.ordersToday },
    {
      id: `${row.id}-B2`,
      address: `${row.city} Ring Road`,
      status: index % 3 === 0 ? "pending" : "active",
      orders: Math.max(10, Math.floor(row.ordersToday * 0.55)),
    },
  ],
  joined: `2025-${String((index % 9) + 1).padStart(2, "0")}-14`,
}));

const cityOptions = Array.from(new Set(withBranches.map((row) => row.city)));

const AdminRestaurants = () => {
  const { pathname } = useLocation();
  const isPendingRoute = pathname.includes("pending");
  const [isLoading, setIsLoading] = useState(true);
  const [pendingRows, setPendingRows] = useState<PendingRestaurant[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PendingRestaurant | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<RestaurantStatus>(pathname.includes("pending") ? "pending" : "all");
  const [city, setCity] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>(pathname.includes("branches") ? "ordersToday" : "name");
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState<{ id: string; action: "approve" | "suspend" } | null>(null);
  const [selected, setSelected] = useState<AdminRestaurant | null>(null);

  const [viewTarget, setViewTarget] = useState<PendingRestaurant | null>(null);
  const [viewDetail, setViewDetail] = useState<any>(null);
  const [viewLoading, setViewLoading] = useState(false);

  const handleViewPending = async (row: PendingRestaurant) => {
    setViewTarget(row);
    setViewDetail(null);
    setViewLoading(true);
    try {
      const { data } = await getAdminApplicationDetail(row.id);
      setViewDetail(data);
    } catch {
      toast.error("Failed to load application details.");
    } finally {
      setViewLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), 650);
    return () => window.clearTimeout(timer);
  }, []);

  const loadPending = async () => {
    setPendingLoading(true);
    try {
      const { data } = await fetchPendingRestaurants();
      setPendingRows(data);
    } catch {
      toast.error("Failed to load pending applications.");
    } finally {
      setPendingLoading(false);
    }
  };

  useEffect(() => {
    if (isPendingRoute) {
      loadPending();
    }
  }, [isPendingRoute]);

  const handleApprovePending = async (id: number) => {
    try {
      await approveRestaurant(id);
      toast.success("Restaurant approved.");
      loadPending();
      refreshAdminNotifications();
    } catch {
      toast.error("Failed to approve restaurant.");
    }
  };

  const handleRejectPending = async () => {
    if (!rejectTarget || !rejectReason.trim()) {
      toast.error("Enter a rejection reason.");
      return;
    }
    try {
      await rejectRestaurant(rejectTarget.id, rejectReason.trim());
      toast.success("Restaurant rejected.");
      setRejectTarget(null);
      setRejectReason("");
      loadPending();
      refreshAdminNotifications();
    } catch {
      toast.error("Failed to reject restaurant.");
    }
  };

  const rows = useMemo(() => {
    if (isPendingRoute && pendingRows.length > 0) {
      const pendingAsRows: AdminRestaurant[] = pendingRows.map((row) => ({
        id: String(row.id),
        name: row.name,
        owner: row.owner_name,
        city: row.city || '',
        status: 'pending' as const,
        ordersToday: 0,
        revenue: 0,
        cover_image_url: row.cover_image_url,
        branches: [],
        joined: row.submitted_at ?? '',
      }));
      const filtered = pendingAsRows.filter((row) => {
        const matchesQuery =
          row.name.toLowerCase().includes(q.toLowerCase()) || row.owner.toLowerCase().includes(q.toLowerCase());
        return matchesQuery;
      });
      return filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    const filtered = withBranches.filter((row) => {
      const matchesQuery = row.name.toLowerCase().includes(q.toLowerCase()) || row.owner.toLowerCase().includes(q.toLowerCase());
      const matchesStatus = status === "all" ? true : row.status === status;
      const matchesCity = city === "all" ? true : row.city === city;
      return matchesQuery && matchesStatus && matchesCity;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "ordersToday") return b.ordersToday - a.ordersToday;
      return b.revenue - a.revenue;
    });
  }, [city, isPendingRoute, pendingRows, q, sortBy, status]);

  const pagedRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));

  const handleAction = () => {
    if (!confirmAction) return;
    const actionText = confirmAction.action === "approve" ? "approved" : "suspended";
    toast.success(`Restaurant ${confirmAction.id} ${actionText}`);
    setConfirmAction(null);
  };

  return (
    <AdminPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <h1 className="text-2xl font-bold">Restaurant Management</h1>

        {isPendingRoute ? (
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">Pending Applications</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="px-3 py-2">Logo</th>
                    <th className="px-3 py-2">Restaurant</th>
                    <th className="px-3 py-2">Owner</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Submitted</th>
                    <th className="px-3 py-2">FSSAI</th>
                    <th className="px-3 py-2">City</th>
                    <th className="px-3 py-2">Area Admin</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingLoading
                    ? Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx} className="border-b">
                          <td colSpan={9} className="px-3 py-3">
                            <div className="orange-skeleton h-10 w-full rounded-lg" />
                          </td>
                        </tr>
                      ))
                    : pendingRows.map((row) => (
                        <tr key={row.id} className="border-b">
                          <td className="px-3 py-2">
                            <RestaurantLogo url={row.cover_image_url} name={row.name} />
                          </td>
                          <td className="px-3 py-2 font-medium">{row.name}</td>
                          <td className="px-3 py-2">{row.owner_name}</td>
                          <td className="px-3 py-2">{row.owner_email}</td>
                          <td className="px-3 py-2">
                            {row.submitted_at ? new Date(row.submitted_at).toLocaleString() : "—"}
                          </td>
                          <td className="px-3 py-2">{row.fssai_number || "—"}</td>
                          <td className="px-3 py-2">{row.city || "—"}</td>
                          <td className="px-3 py-2">
                            {row.assigned_area_admin
                              ? <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                  <ShieldCheck className="h-3 w-3" /> {row.assigned_area_admin.full_name}
                                </span>
                              : <span className="text-xs text-gray-400">Superadmin</span>
                            }
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-orange-200 hover:bg-orange-50"
                                onClick={() => handleViewPending(row)}
                              >
                                <Eye className="mr-1 h-3.5 w-3.5" /> View
                              </Button>
                              <Button size="sm" className="bg-green-600 text-white hover:bg-green-700" onClick={() => handleApprovePending(row.id)}>
                                Approve
                              </Button>
                              <Button size="sm" className="bg-red-600 text-white hover:bg-red-700" onClick={() => setRejectTarget(row)}>
                                Reject
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
            {!pendingLoading && pendingRows.length === 0 ? (
              <p className="py-8 text-center text-gray-500">No pending applications.</p>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-4 grid gap-2 md:grid-cols-4">
            <Input
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
              placeholder="Search restaurants or owners"
              className="transition-all duration-300 focus:bg-orange-50 focus:ring-2 focus:ring-orange-200"
            />

            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as RestaurantStatus);
                setPage(1);
              }}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm transition-all duration-300 focus:bg-orange-50 focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              value={city}
              onChange={(event) => {
                setCity(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm transition-all duration-300 focus:bg-orange-50 focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <option value="all">All Cities</option>
              {cityOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortBy)}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm transition-all duration-300 focus:bg-orange-50 focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <option value="name">Sort: Name</option>
              <option value="ordersToday">Sort: Orders</option>
              <option value="revenue">Sort: Revenue</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Logo</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Owner</th>
                  <th className="px-3 py-2">Branches</th>
                  <th className="px-3 py-2">Orders</th>
                  <th className="px-3 py-2">Revenue</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(isPendingRoute ? pendingLoading : isLoading)
                  ? Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="border-b">
                        <td colSpan={8} className="px-3 py-3">
                          <div className="orange-skeleton h-10 w-full rounded-lg" />
                        </td>
                      </tr>
                    ))
                  : pagedRows.map((row) => (
                      <tr
                        key={row.id}
                        className="group cursor-pointer border-b transition-all duration-300 hover:border-l-4 hover:border-l-orange-400 hover:bg-orange-50/70"
                        onClick={() => setSelected(row)}
                      >
                        <td className="px-3 py-2">
                          <RestaurantLogo url={row.cover_image_url} name={row.name} />
                        </td>
                        <td className="px-3 py-2 font-medium">{row.name}</td>
                        <td className="px-3 py-2">{row.owner}</td>
                        <td className="px-3 py-2">{row.branches.length}</td>
                        <td className="px-3 py-2">{row.ordersToday}</td>
                        <td className="px-3 py-2">Rs {row.revenue.toLocaleString()}</td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              "inline-flex rounded-full px-2 py-1 text-xs font-semibold " +
                              (row.status === "active"
                                ? "bg-green-100 text-green-700"
                                : row.status === "pending"
                                  ? "bg-orange-100 text-orange-700"
                                  : "bg-red-100 text-red-700")
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1">
                            <Button variant="outline" size="sm" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" onClick={() => setSelected(row)}>
                              <Eye className="mr-1 h-3.5 w-3.5" /> View
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 bg-green-600 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-green-700 active:scale-[0.98]"
                              onClick={() =>
                                isPendingRoute
                                  ? handleApprovePending(Number(row.id))
                                  : setConfirmAction({ id: row.id, action: "approve" })
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 bg-red-600 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-red-700 active:scale-[0.98]"
                              onClick={() => {
                                if (isPendingRoute) {
                                  const pending = pendingRows.find((p) => String(p.id) === row.id);
                                  if (pending) setRejectTarget(pending);
                                  return;
                                }
                                setConfirmAction({ id: row.id, action: "suspend" });
                              }}
                            >
                              Suspend
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {!isLoading && rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/60 p-8 text-center">
              <MapPin className="mx-auto mb-2 h-8 w-8 text-orange-500" />
              <p className="font-semibold text-gray-800">No restaurants match your filters</p>
              <p className="text-sm text-gray-500">Try changing status, city, or search text.</p>
              <Button className="mt-3 bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={() => { setQ(""); setStatus("all"); setCity("all"); }}>
                Reset filters
              </Button>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <Button variant="outline" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </Button>
            <span className="rounded-md bg-orange-100 px-2 py-1 text-orange-700">{page}</span>
            <span>of {totalPages}</span>
            <Button
              variant="outline"
              className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </motion.div>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="modal-entrance max-w-md rounded-2xl border-orange-100">
          <DialogHeader>
            <DialogTitle>Reject application</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {rejectTarget?.name}.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="Rejection reason"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button className="bg-red-600 text-white hover:bg-red-700" onClick={handleRejectPending}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent className="modal-entrance max-w-md rounded-2xl border-orange-100">
          <DialogHeader>
            <DialogTitle>{confirmAction?.action === "approve" ? "Approve restaurant" : "Suspend restaurant"}</DialogTitle>
            <DialogDescription>
              {confirmAction?.action === "approve"
                ? "This restaurant will go live for customers immediately."
                : "Suspending will hide the restaurant and block ordering."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              className={confirmAction?.action === "approve" ? "bg-green-600 text-white hover:bg-green-700" : "bg-red-600 text-white hover:bg-red-700"}
              onClick={handleAction}
            >
              {confirmAction?.action === "approve" ? <CheckCircle2 className="mr-2 h-4 w-4" /> : <XCircle className="mr-2 h-4 w-4" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div
        className={
          "fixed inset-y-0 right-0 z-50 w-full max-w-[480px] bg-white shadow-2xl transition-transform duration-300 " +
          (selected ? "translate-x-0" : "translate-x-full")
        }
      >
        {selected ? (
          <div className="flex h-full flex-col">
            <div className="flex items-start justify-between border-b p-4">
              <div>
                <p className="text-lg font-bold">{selected.name}</p>
                <p className="text-sm text-gray-500">Owner: {selected.owner} • Joined {selected.joined}</p>
              </div>
              <Button variant="outline" className="border-orange-200" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <Tabs defaultValue="overview">
                <TabsList className="grid w-full grid-cols-4 rounded-xl bg-orange-50">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="branches">Branches</TabsTrigger>
                  <TabsTrigger value="orders">Orders</TabsTrigger>
                  <TabsTrigger value="staff">Staff</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="space-y-3">
                  <div className="rounded-xl border bg-orange-50/40 p-3 text-sm">
                    <p>City: {selected.city}</p>
                    <p>Orders Today: {selected.ordersToday}</p>
                    <p>Revenue: Rs {selected.revenue.toLocaleString()}</p>
                    <p>Rating: {selected.rating}</p>
                  </div>
                </TabsContent>

                <TabsContent value="branches" className="space-y-2">
                  {selected.branches.map((branch) => (
                    <div key={branch.id} className="rounded-xl border p-3">
                      <p className="font-medium">{branch.id}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-sm text-gray-600">
                        <MapPin className="h-4 w-4 text-orange-500" />
                        {branch.address}
                      </p>
                      <p className="mt-1 text-sm">Orders: {branch.orders}</p>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="orders" className="text-sm text-gray-600">
                  Live order metrics and branch split are visible to super admin.
                </TabsContent>

                <TabsContent value="staff" className="text-sm text-gray-600">
                  Admin can access and manage all branch staff from this panel.
                </TabsContent>
              </Tabs>
            </div>

            <div className="border-t p-4">
              <div className="flex gap-2">
                <Button className="flex-1 bg-green-600 text-white hover:bg-green-700" onClick={() => setConfirmAction({ id: selected.id, action: "approve" })}>
                  Approve
                </Button>
                <Button className="flex-1 bg-red-600 text-white hover:bg-red-700" onClick={() => setConfirmAction({ id: selected.id, action: "suspend" })}>
                  Suspend
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {selected ? <button type="button" className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm" onClick={() => setSelected(null)} /> : null}

      {/* View Pending Application Slide-over */}
      <div className={
        "fixed inset-y-0 right-0 z-50 w-full max-w-[640px] bg-[#f8f6f4] shadow-2xl transition-transform duration-300 " +
        (viewTarget ? "translate-x-0" : "translate-x-full")
      }>
        {viewTarget ? (
          <div className="flex h-full flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b bg-white px-5 py-4">
              <div>
                <p className="font-bold text-lg">{viewTarget.name}</p>
                <p className="text-xs text-muted-foreground">{viewTarget.owner_email}</p>
              </div>
              <Button variant="outline" className="border-orange-200"
                onClick={() => { setViewTarget(null); setViewDetail(null); }}>
                Close
              </Button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
              {viewLoading ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : viewDetail ? (
                <ApplicationReadOnlyPanel
                  data={viewDetail}
                  showNotice={false}
                  showHero={true}
                />
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No details available.</p>
              )}
            </div>

            {/* Footer actions */}
            <div className="border-t bg-white px-5 py-4">
              <div className="flex gap-3">
                <Button
                  className="flex-1 bg-green-600 text-white hover:bg-green-700"
                  onClick={() => { handleApprovePending(viewTarget.id); setViewTarget(null); setViewDetail(null); }}
                >
                  Approve
                </Button>
                <Button
                  className="flex-1 bg-red-600 text-white hover:bg-red-700"
                  onClick={() => { setRejectTarget(viewTarget); setViewTarget(null); setViewDetail(null); }}
                >
                  Reject
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      {viewTarget ? (
        <button type="button" className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm"
          onClick={() => { setViewTarget(null); setViewDetail(null); }} />
      ) : null}
    </AdminPanelLayout>
  );
};

export default AdminRestaurants;
