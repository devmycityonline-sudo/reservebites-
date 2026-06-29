import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, CheckCircle2, Clock, Eye, Loader2, MapPin, ShieldCheck, XCircle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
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
  adminRestaurantApi,
  type AdminBranchListItem,
  type AdminRestaurantDetail,
  type AdminRestaurantListItem,
  type AdminRestaurantStatus,
} from "@/services/adminRestaurantService";
import {
  approveRestaurant,
  fetchPendingRestaurants,
  getAdminApplicationDetail,
  getAdminIncompleteDrafts,
  rejectRestaurant,
  type AdminIncompleteDraft,
} from "@/services/ownerRegisterService";
import { formatAdminDate, isStaleDraft } from "@/utils/adminIncompleteDraftUtils";
import type { PendingRestaurant } from "@/types/restaurantRegister";

type RestaurantStatus = "all" | AdminRestaurantStatus;
type SortBy = "name" | "orders" | "revenue";

const PAGE_SIZE = 8;

const RestaurantLogo = ({ url, name }: { url?: string | null; name: string }) => {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-orange-100 text-orange-600">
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

const statusBadgeClass = (status: string) => {
  if (status === "active") return "bg-green-100 text-green-700";
  if (status === "pending") return "bg-orange-100 text-orange-700";
  if (status === "rejected") return "bg-gray-100 text-gray-700";
  return "bg-red-100 text-red-700";
};

const refreshAdminNotifications = () => {
  window.dispatchEvent(new Event("rb-admin-notifications-refresh"));
};

const AdminRestaurants = () => {
  const { pathname } = useLocation();
  const isPendingRoute = pathname.includes("pending");
  const isIncompleteRoute = pathname.includes("incomplete");
  const isBranchesRoute = pathname.includes("branches");

  const [restaurants, setRestaurants] = useState<AdminRestaurantListItem[]>([]);
  const [branches, setBranches] = useState<AdminBranchListItem[]>([]);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const [pendingRows, setPendingRows] = useState<PendingRestaurant[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);

  const [incompleteDrafts, setIncompleteDrafts] = useState<AdminIncompleteDraft[]>([]);
  const [incompleteLoading, setIncompleteLoading] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<PendingRestaurant | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<RestaurantStatus>("all");
  const [city, setCity] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>(isBranchesRoute ? "orders" : "name");
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState<{
    id: number;
    action: "activate" | "suspend";
  } | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminRestaurantDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [viewTarget, setViewTarget] = useState<PendingRestaurant | null>(null);
  const [viewDetail, setViewDetail] = useState<unknown>(null);
  const [viewLoading, setViewLoading] = useState(false);

  const loadRestaurants = useCallback(async () => {
    setListLoading(true);
    try {
      const { data } = await adminRestaurantApi.list({
        search: q || undefined,
        status: status === "all" ? undefined : status,
        city: city === "all" ? undefined : city,
        sort: sortBy,
      });
      setRestaurants(data.results);
      setCityOptions(data.cities);
    } catch {
      toast.error("Failed to load restaurants.");
    } finally {
      setListLoading(false);
    }
  }, [city, q, sortBy, status]);

  const loadBranches = useCallback(async () => {
    setListLoading(true);
    try {
      const branchStatus =
        status === "active" ? "active" : status === "suspended" ? "inactive" : undefined;
      const { data } = await adminRestaurantApi.branches({
        search: q || undefined,
        status: branchStatus,
        city: city === "all" ? undefined : city,
      });
      setBranches(data.results);
      setCityOptions(data.cities);
    } catch {
      toast.error("Failed to load branches.");
    } finally {
      setListLoading(false);
    }
  }, [city, q, status]);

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

  const loadIncomplete = useCallback(async () => {
    setIncompleteLoading(true);
    try {
      const { data } = await getAdminIncompleteDrafts();
      setIncompleteDrafts(data.data);
    } catch {
      toast.error("Failed to load incomplete registrations.");
    } finally {
      setIncompleteLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPendingRoute) {
      void loadPending();
      return;
    }
    if (isIncompleteRoute) {
      void loadIncomplete();
      return;
    }
    if (isBranchesRoute) {
      void loadBranches();
      return;
    }
    void loadRestaurants();
  }, [isBranchesRoute, isIncompleteRoute, isPendingRoute, loadBranches, loadIncomplete, loadRestaurants]);

  const loadDetail = async (id: number) => {
    setSelectedId(id);
    setSelectedDetail(null);
    setDetailLoading(true);
    try {
      const { data } = await adminRestaurantApi.detail(id);
      setSelectedDetail(data);
    } catch {
      toast.error("Failed to load restaurant details.");
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleApprovePending = async (id: number) => {
    try {
      await approveRestaurant(id);
      toast.success("Restaurant approved.");
      void loadPending();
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
      void loadPending();
      refreshAdminNotifications();
    } catch {
      toast.error("Failed to reject restaurant.");
    }
  };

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

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.action === "suspend") {
        await adminRestaurantApi.suspend(confirmAction.id);
        toast.success("Restaurant suspended.");
      } else {
        await adminRestaurantApi.activate(confirmAction.id);
        toast.success("Restaurant activated.");
      }
      setConfirmAction(null);
      if (selectedId === confirmAction.id) {
        void loadDetail(confirmAction.id);
      }
      if (isBranchesRoute) {
        void loadBranches();
      } else {
        void loadRestaurants();
      }
    } catch {
      toast.error("Action failed. Please try again.");
    }
  };

  const pendingFiltered = useMemo(() => {
    const query = q.toLowerCase();
    return pendingRows.filter(
      (row) =>
        row.name.toLowerCase().includes(query) ||
        row.owner_name.toLowerCase().includes(query) ||
        row.owner_email.toLowerCase().includes(query),
    );
  }, [pendingRows, q]);

  const incompleteFiltered = useMemo(() => {
    const query = q.toLowerCase();
    return incompleteDrafts.filter(
      (row) =>
        row.owner_name.toLowerCase().includes(query) ||
        row.owner_email.toLowerCase().includes(query) ||
        row.restaurant_name.toLowerCase().includes(query),
    );
  }, [incompleteDrafts, q]);

  const pagedRestaurants = restaurants.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedBranches = branches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedPending = pendingFiltered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedIncomplete = incompleteFiltered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totalRows = isPendingRoute
    ? pendingFiltered.length
    : isIncompleteRoute
      ? incompleteFiltered.length
      : isBranchesRoute
        ? branches.length
        : restaurants.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const pagedRows = isPendingRoute
    ? pagedPending
    : isIncompleteRoute
      ? pagedIncomplete
      : isBranchesRoute
        ? pagedBranches
        : pagedRestaurants;

  const pageTitle = isPendingRoute
    ? "Pending Approvals"
    : isIncompleteRoute
      ? "Incomplete Registrations"
      : isBranchesRoute
        ? "All Branches"
        : "All Restaurants";

  const restaurantTabs = [
    { key: "all", label: "All Restaurants", href: "/admin/restaurants", count: null as number | null },
    {
      key: "pending",
      label: "Pending",
      href: "/admin/restaurants/pending",
      count: isPendingRoute ? pendingFiltered.length : null,
    },
    {
      key: "incomplete",
      label: "Incomplete",
      href: "/admin/restaurants/incomplete",
      count: isIncompleteRoute ? incompleteFiltered.length : null,
    },
  ];

  return (
    <AdminPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div>
          <h1 className="text-2xl font-bold">{isBranchesRoute ? "Branches" : "Restaurant Management"}</h1>
          <p className="mt-1 text-sm text-gray-500">{pageTitle}</p>
        </div>

        {!isBranchesRoute ? (
        <div className="flex flex-wrap gap-2">
          {restaurantTabs.map((tab) => {
            const active =
              tab.key === "all"
                ? !isPendingRoute && !isIncompleteRoute
                : pathname.includes(tab.key);
            return (
              <Link
                key={tab.key}
                to={tab.href}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-orange-500 text-white shadow-sm"
                    : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-orange-50 hover:text-orange-700"
                }`}
              >
                {tab.label}
                {tab.count !== null && tab.count > 0 ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      active ? "bg-white/20 text-white" : "bg-orange-100 text-orange-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
        ) : null}

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          {isIncompleteRoute ? (
            <>
              <div className="mb-4">
                <Input
                  value={q}
                  onChange={(event) => {
                    setQ(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by owner, email, or restaurant name…"
                  className="max-w-md transition-all duration-300 focus:bg-orange-50 focus:ring-2 focus:ring-orange-200"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="px-3 py-2">Owner</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Restaurant</th>
                      <th className="px-3 py-2">Progress</th>
                      <th className="px-3 py-2">Started</th>
                      <th className="px-3 py-2">Last active</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incompleteLoading
                      ? Array.from({ length: 4 }).map((_, idx) => (
                          <tr key={idx} className="border-b">
                            <td colSpan={8} className="px-3 py-3">
                              <div className="orange-skeleton h-10 w-full rounded-lg" />
                            </td>
                          </tr>
                        ))
                      : pagedIncomplete.map((draft) => {
                          const isUntitled = draft.restaurant_name === "Untitled";
                          const stale = isStaleDraft(draft.last_updated);
                          return (
                            <tr
                              key={draft.id}
                              className="border-b transition-colors hover:bg-orange-50/40"
                            >
                              <td className="px-3 py-2">
                                <p className="font-medium">{draft.owner_name}</p>
                                <p className="text-xs text-gray-500">{draft.owner_email}</p>
                              </td>
                              <td className="px-3 py-2">{draft.owner_phone || "—"}</td>
                              <td
                                className={`px-3 py-2 ${isUntitled ? "italic text-gray-400" : "font-medium"}`}
                              >
                                {draft.restaurant_name}
                              </td>
                              <td className="px-3 py-2">
                                <div className="w-32 rounded-full bg-gray-100 h-2">
                                  <div
                                    className="h-2 rounded-full bg-orange-500 transition-all"
                                    style={{ width: `${draft.progress_percent}%` }}
                                  />
                                </div>
                                <span className="mt-1 block text-xs text-gray-500">
                                  Step {draft.current_step} of {draft.total_steps} · {draft.progress_percent}%
                                </span>
                              </td>
                              <td className="px-3 py-2">{formatAdminDate(draft.started_at)}</td>
                              <td className={`px-3 py-2 ${stale ? "font-medium text-amber-700" : ""}`}>
                                {formatAdminDate(draft.last_updated)}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                    stale ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-700"
                                  }`}
                                >
                                  {stale ? "Stale" : "Active"}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-orange-200 hover:bg-orange-50"
                                  asChild
                                >
                                  <Link to={`/admin/restaurants/incomplete/${draft.id}`}>
                                    <Eye className="mr-1 h-3.5 w-3.5" /> View
                                  </Link>
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
          <>
          <div className="mb-4 grid gap-2 md:grid-cols-4">
            <Input
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
              placeholder={isBranchesRoute ? "Search branches or restaurants" : "Search restaurants or owners"}
              className="transition-all duration-300 focus:bg-orange-50 focus:ring-2 focus:ring-orange-200"
            />

            {!isPendingRoute && !isIncompleteRoute ? (
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as RestaurantStatus);
                  setPage(1);
                }}
                className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                {!isBranchesRoute ? <option value="pending">Pending</option> : null}
                <option value="suspended">{isBranchesRoute ? "Inactive" : "Suspended"}</option>
                {!isBranchesRoute ? <option value="rejected">Rejected</option> : null}
              </select>
            ) : null}

            <select
              value={city}
              onChange={(event) => {
                setCity(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
            >
              <option value="all">All Cities</option>
              {cityOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>

            {!isPendingRoute && !isIncompleteRoute && !isBranchesRoute ? (
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortBy)}
                className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
              >
                <option value="name">Sort: Name</option>
                <option value="orders">Sort: Orders Today</option>
                <option value="revenue">Sort: Revenue Today</option>
              </select>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            {isPendingRoute ? (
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
                    : pagedRows.map((row) => {
                        const pending = row as PendingRestaurant;
                        return (
                          <tr key={pending.id} className="border-b">
                            <td className="px-3 py-2">
                              <RestaurantLogo url={pending.cover_image_url} name={pending.name} />
                            </td>
                            <td className="px-3 py-2 font-medium">{pending.name}</td>
                            <td className="px-3 py-2">{pending.owner_name}</td>
                            <td className="px-3 py-2">{pending.owner_email}</td>
                            <td className="px-3 py-2">
                              {pending.submitted_at
                                ? new Date(pending.submitted_at).toLocaleString()
                                : "—"}
                            </td>
                            <td className="px-3 py-2">{pending.fssai_number || "—"}</td>
                            <td className="px-3 py-2">{pending.city || "—"}</td>
                            <td className="px-3 py-2">
                              {pending.assigned_area_admin ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                  <ShieldCheck className="h-3 w-3" />{" "}
                                  {pending.assigned_area_admin.full_name}
                                </span>
                              ) : (
                                <span className="text-xs text-gray-400">Superadmin</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-orange-200 hover:bg-orange-50"
                                  onClick={() => void handleViewPending(pending)}
                                >
                                  <Eye className="mr-1 h-3.5 w-3.5" /> View
                                </Button>
                                <Button
                                  size="sm"
                                  className="bg-green-600 text-white hover:bg-green-700"
                                  onClick={() => void handleApprovePending(pending.id)}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  className="bg-red-600 text-white hover:bg-red-700"
                                  onClick={() => setRejectTarget(pending)}
                                >
                                  Reject
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            ) : isBranchesRoute ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="px-3 py-2">Branch</th>
                    <th className="px-3 py-2">Restaurant</th>
                    <th className="px-3 py-2">Owner</th>
                    <th className="px-3 py-2">City</th>
                    <th className="px-3 py-2">Orders Today</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading
                    ? Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="border-b">
                          <td colSpan={7} className="px-3 py-3">
                            <div className="orange-skeleton h-10 w-full rounded-lg" />
                          </td>
                        </tr>
                      ))
                    : pagedRows.map((row) => {
                        const branch = row as AdminBranchListItem;
                        return (
                          <tr
                            key={branch.id}
                            className="group border-b transition-colors hover:bg-orange-50/50"
                          >
                            <td className="px-3 py-2">
                              <p className="font-medium">{branch.name}</p>
                              <p className="text-xs text-gray-400">{branch.branch_code}</p>
                            </td>
                            <td className="px-3 py-2">{branch.restaurant_name}</td>
                            <td className="px-3 py-2">{branch.owner_name}</td>
                            <td className="px-3 py-2">{branch.city || "—"}</td>
                            <td className="px-3 py-2">{branch.orders_today}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusBadgeClass(branch.status)}`}
                              >
                                {branch.status}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 border-orange-200 hover:bg-orange-50"
                                asChild
                              >
                                <Link to={`/admin/restaurants/${branch.restaurant_id}`}>View</Link>
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="px-3 py-2">Logo</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Owner</th>
                    <th className="px-3 py-2">Branches</th>
                    <th className="px-3 py-2">Orders Today</th>
                    <th className="px-3 py-2">Revenue Today</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading
                    ? Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="border-b">
                          <td colSpan={8} className="px-3 py-3">
                            <div className="orange-skeleton h-10 w-full rounded-lg" />
                          </td>
                        </tr>
                      ))
                    : pagedRows.map((row) => {
                        const restaurant = row as AdminRestaurantListItem;
                        return (
                          <tr
                            key={restaurant.id}
                            className="group cursor-pointer border-b transition-colors hover:bg-orange-50/50"
                            onClick={() => void loadDetail(restaurant.id)}
                          >
                            <td className="px-3 py-2">
                              <RestaurantLogo
                                url={restaurant.cover_image_url}
                                name={restaurant.name}
                              />
                            </td>
                            <td className="px-3 py-2 font-medium">{restaurant.name}</td>
                            <td className="px-3 py-2">{restaurant.owner_name}</td>
                            <td className="px-3 py-2">{restaurant.branch_count}</td>
                            <td className="px-3 py-2">{restaurant.orders_today}</td>
                            <td className="px-3 py-2">
                              ₹{parseFloat(restaurant.revenue_today || "0").toLocaleString()}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusBadgeClass(restaurant.status)}`}
                              >
                                {restaurant.status}
                              </span>
                            </td>
                            <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 border-orange-200 hover:bg-orange-50"
                                  onClick={() => void loadDetail(restaurant.id)}
                                >
                                  <Eye className="mr-1 h-3.5 w-3.5" /> View
                                </Button>
                                <Button variant="outline" size="sm" className="h-8" asChild>
                                  <Link to={`/admin/restaurants/${restaurant.id}`}>Open</Link>
                                </Button>
                                {restaurant.status === "active" ? (
                                  <Button
                                    size="sm"
                                    className="h-8 bg-red-600 text-white hover:bg-red-700"
                                    onClick={() =>
                                      setConfirmAction({ id: restaurant.id, action: "suspend" })
                                    }
                                  >
                                    Suspend
                                  </Button>
                                ) : null}
                                {restaurant.status === "suspended" ? (
                                  <Button
                                    size="sm"
                                    className="h-8 bg-green-600 text-white hover:bg-green-700"
                                    onClick={() =>
                                      setConfirmAction({ id: restaurant.id, action: "activate" })
                                    }
                                  >
                                    Activate
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            )}
          </div>
          </>
          )}

          {isIncompleteRoute && !incompleteLoading && totalRows === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/60 p-10 text-center">
              <Clock className="mx-auto mb-3 h-10 w-10 text-orange-500" />
              <p className="text-lg font-semibold text-gray-800">No incomplete registrations</p>
              <p className="mt-1 text-sm text-gray-500">
                Owners who abandon registration before submitting will appear here.
              </p>
            </div>
          ) : null}

          {!isIncompleteRoute && !listLoading && !pendingLoading && totalRows === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/60 p-8 text-center">
              <>
                <MapPin className="mx-auto mb-2 h-8 w-8 text-orange-500" />
                <p className="font-semibold text-gray-800">No results match your filters</p>
                <p className="text-sm text-gray-500">Try changing status, city, or search text.</p>
                <Button
                  className="mt-3 bg-orange-500 text-white hover:bg-orange-600"
                  onClick={() => {
                    setQ("");
                    setStatus("all");
                    setCity("all");
                  }}
                >
                  Reset filters
                </Button>
              </>
            </div>
          ) : null}

          {totalRows > PAGE_SIZE ? (
            <div className="mt-3 flex items-center justify-end gap-2 text-sm">
              <Button
                variant="outline"
                className="h-8 border-orange-200"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <span className="rounded-md bg-orange-100 px-2 py-1 text-orange-700">{page}</span>
              <span>of {totalPages}</span>
              <Button
                variant="outline"
                className="h-8 border-orange-200"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      </motion.div>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reject application</DialogTitle>
            <DialogDescription>Provide a reason for rejecting {rejectTarget?.name}.</DialogDescription>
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
            <Button className="bg-red-600 text-white hover:bg-red-700" onClick={() => void handleRejectPending()}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.action === "activate" ? "Activate restaurant" : "Suspend restaurant"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.action === "activate"
                ? "This restaurant and its branches will be visible to customers again."
                : "Suspending will hide the restaurant and block new orders."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              className={
                confirmAction?.action === "activate"
                  ? "bg-green-600 text-white hover:bg-green-700"
                  : "bg-red-600 text-white hover:bg-red-700"
              }
              onClick={() => void handleConfirmAction()}
            >
              {confirmAction?.action === "activate" ? (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              ) : (
                <XCircle className="mr-2 h-4 w-4" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-[480px] bg-white shadow-2xl transition-transform duration-300 ${selectedId ? "translate-x-0" : "translate-x-full"}`}
      >
        {selectedId ? (
          <div className="flex h-full flex-col">
            <div className="flex items-start justify-between border-b p-4">
              <div>
                <p className="text-lg font-bold">{selectedDetail?.name ?? "Loading…"}</p>
                {selectedDetail ? (
                  <p className="text-sm text-gray-500">
                    Owner: {selectedDetail.owner_name} • {selectedDetail.city || "—"}
                  </p>
                ) : null}
              </div>
              <Button
                variant="outline"
                className="border-orange-200"
                onClick={() => {
                  setSelectedId(null);
                  setSelectedDetail(null);
                }}
              >
                Close
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {detailLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                </div>
              ) : selectedDetail ? (
                <Tabs defaultValue="overview">
                  <TabsList className="grid w-full grid-cols-4 rounded-xl bg-orange-50">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="branches">Branches</TabsTrigger>
                    <TabsTrigger value="orders">Orders</TabsTrigger>
                    <TabsTrigger value="staff">Staff</TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="space-y-3">
                    <div className="rounded-xl border bg-orange-50/40 p-3 text-sm">
                      <p>Status: {selectedDetail.status}</p>
                      <p>Orders today: {selectedDetail.orders_today}</p>
                      <p>
                        Revenue today: ₹
                        {parseFloat(selectedDetail.revenue_today || "0").toLocaleString()}
                      </p>
                      <p>Branches: {selectedDetail.branch_count}</p>
                      <p>Staff: {selectedDetail.staff_count}</p>
                    </div>
                    {selectedDetail.menu_preview.length > 0 ? (
                      <div className="rounded-xl border p-3">
                        <p className="mb-2 text-sm font-semibold">Menu preview</p>
                        <div className="flex flex-wrap gap-1">
                          {selectedDetail.menu_preview.map((item) => (
                            <span
                              key={item}
                              className="rounded-lg bg-gray-100 px-2 py-1 text-xs text-gray-700"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </TabsContent>

                  <TabsContent value="branches" className="space-y-2">
                    {selectedDetail.branches.map((branch) => (
                      <div key={branch.id} className="rounded-xl border p-3">
                        <p className="font-medium">{branch.name}</p>
                        <p className="mt-1 inline-flex items-center gap-1 text-sm text-gray-600">
                          <MapPin className="h-4 w-4 text-orange-500" />
                          {branch.address || branch.city || "—"}
                        </p>
                        <p className="mt-1 text-sm">Orders today: {branch.orders_today}</p>
                      </div>
                    ))}
                  </TabsContent>

                  <TabsContent value="orders" className="space-y-2">
                    {selectedDetail.recent_orders.length === 0 ? (
                      <p className="text-sm text-gray-500">No orders yet.</p>
                    ) : (
                      selectedDetail.recent_orders.map((order) => (
                        <div key={order.id} className="rounded-xl border p-3 text-sm">
                          <p className="font-medium">#{order.order_number}</p>
                          <p className="text-gray-500">
                            {order.service_type} • {order.status} • ₹{order.total_amount}
                          </p>
                        </div>
                      ))
                    )}
                  </TabsContent>

                  <TabsContent value="staff" className="space-y-2">
                    {selectedDetail.staff.length === 0 ? (
                      <p className="text-sm text-gray-500">No staff members.</p>
                    ) : (
                      selectedDetail.staff.map((member) => (
                        <div key={member.id} className="rounded-xl border p-3 text-sm">
                          <p className="font-medium">{member.full_name}</p>
                          <p className="text-gray-500">
                            {member.role}
                            {member.branch_name ? ` • ${member.branch_name}` : ""}
                          </p>
                        </div>
                      ))
                    )}
                  </TabsContent>
                </Tabs>
              ) : null}
            </div>

            {selectedDetail && selectedDetail.status !== "pending" ? (
              <div className="border-t p-4">
                <div className="flex gap-2">
                  {selectedDetail.status === "suspended" ? (
                    <Button
                      className="flex-1 bg-green-600 text-white hover:bg-green-700"
                      onClick={() =>
                        setConfirmAction({ id: selectedDetail.id, action: "activate" })
                      }
                    >
                      Activate
                    </Button>
                  ) : selectedDetail.status === "active" ? (
                    <Button
                      className="flex-1 bg-red-600 text-white hover:bg-red-700"
                      onClick={() =>
                        setConfirmAction({ id: selectedDetail.id, action: "suspend" })
                      }
                    >
                      Suspend
                    </Button>
                  ) : null}
                  <Button variant="outline" className="flex-1" asChild>
                    <Link to={`/admin/restaurants/${selectedDetail.id}`}>Full detail</Link>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {selectedId ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm"
          onClick={() => {
            setSelectedId(null);
            setSelectedDetail(null);
          }}
        />
      ) : null}

      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-[640px] bg-[#f8f6f4] shadow-2xl transition-transform duration-300 ${viewTarget ? "translate-x-0" : "translate-x-full"}`}
      >
        {viewTarget ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b bg-white px-5 py-4">
              <div>
                <p className="text-lg font-bold">{viewTarget.name}</p>
                <p className="text-xs text-muted-foreground">{viewTarget.owner_email}</p>
              </div>
              <Button
                variant="outline"
                className="border-orange-200"
                onClick={() => {
                  setViewTarget(null);
                  setViewDetail(null);
                }}
              >
                Close
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
              {viewLoading ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : viewDetail ? (
                <ApplicationReadOnlyPanel data={viewDetail} showNotice={false} showHero />
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No details available.</p>
              )}
            </div>
            <div className="border-t bg-white px-5 py-4">
              <div className="flex gap-3">
                <Button
                  className="flex-1 bg-green-600 text-white hover:bg-green-700"
                  onClick={() => {
                    void handleApprovePending(viewTarget.id);
                    setViewTarget(null);
                    setViewDetail(null);
                  }}
                >
                  Approve
                </Button>
                <Button
                  className="flex-1 bg-red-600 text-white hover:bg-red-700"
                  onClick={() => {
                    setRejectTarget(viewTarget);
                    setViewTarget(null);
                    setViewDetail(null);
                  }}
                >
                  Reject
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {viewTarget ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm"
          onClick={() => {
            setViewTarget(null);
            setViewDetail(null);
          }}
        />
      ) : null}
    </AdminPanelLayout>
  );
};

export default AdminRestaurants;
