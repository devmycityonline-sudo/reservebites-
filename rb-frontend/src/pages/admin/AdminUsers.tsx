import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Loader2,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

import AdminUserDetailPanel from "@/components/admin/AdminUserDetailPanel";
import AdminUserAvatar from "@/components/admin/AdminUserAvatar";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { bulkUserActionLabel, partitionSelectedUsersForBulkActions } from "@/lib/adminUserBulk";
import {
  USER_ROW_ACTIONS_CELL_CLASS,
  USER_ROW_ACTIONS_CLASS,
  USER_ROW_STATUS_CELL_CLASS,
  USER_ROLE_BADGE_CLASS,
  USER_STATUS_BADGE_CLASS,
  formatAdminUserDisplayName,
  roleBadgeClass,
} from "@/lib/adminUserListDisplay";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { useAuth } from "@/context/AuthContext";
import {
  adminPlatformApi,
  type AdminOrderDetail,
  type AdminUserDetail,
  type AdminUserListItem,
} from "@/services/adminPlatformService";
import { loyaltyApi, type LoyaltyAdjustmentLogEntry } from "@/services/loyaltyApi";

type ConfirmAction =
  | { kind: "single"; action: "activate" | "suspend"; user: AdminUserListItem }
  | { kind: "bulk"; action: "activate" | "deactivate"; count: number };

type SortField = "name" | "joined" | "orders";
type SortDir = "asc" | "desc";

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "All roles" },
  { value: "super_admin", label: "Super Admin" },
  { value: "area_admin", label: "Area Admin" },
  { value: "restaurant_owner", label: "Restaurant Owner" },
  { value: "restaurant_staff", label: "Restaurant Staff" },
  { value: "kitchen_staff", label: "Kitchen Staff" },
  { value: "delivery_agent", label: "Delivery Agent" },
  { value: "customer", label: "Customer" },
];

function SortHeader({
  label,
  field,
  sortBy,
  sortDir,
  onSort,
  className = "",
}: {
  label: string;
  field: SortField;
  sortBy: SortField;
  sortDir: SortDir;
  onSort: (field: SortField) => void;
  className?: string;
}) {
  const active = sortBy === field;
  const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;

  return (
    <th className={`px-3 py-2.5 ${className}`}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 font-medium transition-colors hover:text-orange-700 ${active ? "text-orange-700" : "text-gray-500"}`}
      >
        {label}
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      </button>
    </th>
  );
}

const AdminUsers = () => {
  const { user: authUser } = useAuth();
  const isSuperAdmin = authUser?.role === "super_admin";
  const [rows, setRows] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortField>("joined");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirmSaving, setConfirmSaving] = useState(false);
  const [soleSuperAdminId, setSoleSuperAdminId] = useState<number | null>(null);
  const [orderDetailId, setOrderDetailId] = useState<number | null>(null);
  const [orderDetail, setOrderDetail] = useState<AdminOrderDetail | null>(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [loyaltyAdjustments, setLoyaltyAdjustments] = useState<LoyaltyAdjustmentLogEntry[]>([]);
  const [loyaltyHistoryLoading, setLoyaltyHistoryLoading] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminPlatformApi.users({
        search: debouncedQuery || undefined,
        role: roleFilter === "all" ? undefined : roleFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        page_size: 25,
        sort: sortBy,
        sort_dir: sortDir,
      });
      setRows(data.results);
      setTotalPages(data.total_pages);
      setSoleSuperAdminId(data.sole_super_admin_id ?? null);
      setSelectedIds([]);
    } catch {
      toast.error("Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page, roleFilter, sortBy, sortDir, statusFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!selected && !detailLoading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelected(null);
        setDetailLoading(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, detailLoading]);

  const loadLoyaltyHistory = useCallback(async (userId: number) => {
    if (!isSuperAdmin) {
      setLoyaltyAdjustments([]);
      return;
    }
    setLoyaltyHistoryLoading(true);
    try {
      const { data } = await loyaltyApi.adminCustomerDetail(userId);
      setLoyaltyAdjustments(data.recent_adjustments ?? []);
    } catch {
      setLoyaltyAdjustments([]);
    } finally {
      setLoyaltyHistoryLoading(false);
    }
  }, [isSuperAdmin]);

  const openDetail = async (id: number) => {
    setDetailLoading(true);
    setSelected(null);
    setAdjustAmount("");
    setAdjustReason("");
    setLoyaltyAdjustments([]);
    try {
      const { data } = await adminPlatformApi.userDetail(id);
      setSelected(data);
      if (data.role_raw === "customer" && isSuperAdmin) {
        void loadLoyaltyHistory(id);
      }
    } catch {
      toast.error("Failed to load user details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const openOrderDetail = async (orderId: number) => {
    setOrderDetailId(orderId);
    setOrderDetail(null);
    setOrderDetailLoading(true);
    try {
      const { data } = await adminPlatformApi.orderDetail(orderId);
      setOrderDetail(data);
    } catch {
      toast.error("Failed to load order details.");
      setOrderDetailId(null);
    } finally {
      setOrderDetailLoading(false);
    }
  };

  const requestSuspendToggle = (user: AdminUserListItem) => {
    if (user.role_raw === "super_admin" && soleSuperAdminId === user.id) return;
    setConfirmAction({
      kind: "single",
      action: user.status === "blocked" ? "activate" : "suspend",
      user,
    });
  };

  const applySuspendToggle = async (user: AdminUserListItem) => {
    try {
      await adminPlatformApi.updateUser(user.id, { is_active: user.status === "blocked" });
      toast.success(user.status === "blocked" ? "User activated." : "User suspended.");
      void loadUsers();
      if (selected?.id === user.id) void openDetail(user.id);
    } catch {
      toast.error("Failed to update user status.");
      throw new Error("update_failed");
    }
  };

  const bulkEligibleRows = rows.filter(
    (row) => row.role_raw !== "super_admin" && row.role_raw !== "area_admin",
  );

  const bulkSelection = useMemo(
    () => partitionSelectedUsersForBulkActions(rows, selectedIds),
    [rows, selectedIds],
  );

  const toggleSelected = (id: number, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((value) => value !== id)));
  };

  const requestBulkAction = (action: "activate" | "deactivate") => {
    const count = action === "activate" ? bulkSelection.blockedIds.length : bulkSelection.activeIds.length;
    if (!count) return;
    setConfirmAction({ kind: "bulk", action, count });
  };

  const applyBulkAction = async (action: "activate" | "deactivate") => {
    const targetIds = action === "activate" ? bulkSelection.blockedIds : bulkSelection.activeIds;
    if (!targetIds.length) return;
    setBulkSaving(true);
    try {
      const { data } = await adminPlatformApi.bulkUpdateUsers({
        user_ids: targetIds,
        action,
      });
      toast.success(`Updated ${data.updated} user(s)${data.skipped ? `, skipped ${data.skipped}` : ""}.`);
      setSelectedIds([]);
      void loadUsers();
    } catch {
      toast.error("Bulk update failed.");
      throw new Error("bulk_failed");
    } finally {
      setBulkSaving(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirmSaving(true);
    try {
      if (confirmAction.kind === "single") {
        await applySuspendToggle(confirmAction.user);
      } else {
        await applyBulkAction(confirmAction.action);
      }
      setConfirmAction(null);
    } catch {
      // toast already shown
    } finally {
      setConfirmSaving(false);
    }
  };

  const submitLoyaltyAdjustment = async () => {
    if (!selected || selected.role_raw !== "customer") return;
    const points_delta = Number(adjustAmount);
    if (!Number.isFinite(points_delta) || points_delta === 0) {
      toast.error("Enter a non-zero adjustment amount.");
      return;
    }
    if (!adjustReason.trim()) {
      toast.error("A reason is required.");
      return;
    }
    setAdjusting(true);
    try {
      await loyaltyApi.adminCreateAdjustment({
        customer_id: selected.id,
        points_delta,
        reason: adjustReason.trim(),
      });
      toast.success("Loyalty points adjusted.");
      setAdjustAmount("");
      setAdjustReason("");
      void openDetail(selected.id);
      void loadLoyaltyHistory(selected.id);
    } catch {
      toast.error("Failed to adjust loyalty points.");
    } finally {
      setAdjusting(false);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "name" ? "asc" : "desc");
    }
    setPage(1);
  };

  const displayNameForRow = (row: AdminUserListItem) =>
    formatAdminUserDisplayName(row.name, row.email, row.username);

  return (
    <AdminPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-gray-500">Manage platform users and roles</p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-4 grid gap-2 md:grid-cols-3">
            <Input
              placeholder="Search by name, email, username, or phone"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              className="transition-all duration-300 focus:bg-orange-50 focus:ring-2 focus:ring-orange-200"
            />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
            >
              {ROLE_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
            >
              <option value="all">All status</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
            </select>
          </div>

          {selectedIds.length > 0 ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/80 px-3 py-2 text-sm">
              <span className="font-medium text-orange-800">{selectedIds.length} selected</span>
              {bulkSelection.blockedIds.length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulkSaving || confirmSaving}
                  onClick={() => requestBulkAction("activate")}
                >
                  {bulkUserActionLabel(
                    "activate",
                    bulkSelection.blockedIds.length,
                    bulkSelection.isMixed,
                  )}
                </Button>
              ) : null}
              {bulkSelection.activeIds.length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulkSaving || confirmSaving}
                  onClick={() => requestBulkAction("deactivate")}
                >
                  {bulkUserActionLabel(
                    "deactivate",
                    bulkSelection.activeIds.length,
                    bulkSelection.isMixed,
                  )}
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="w-10 px-3 py-2.5">
                    <Checkbox
                      checked={
                        bulkEligibleRows.length > 0 &&
                        bulkEligibleRows.every((row) => selectedIds.includes(row.id))
                      }
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedIds(bulkEligibleRows.map((row) => row.id));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                    />
                  </th>
                  <th className="w-12 px-3 py-2.5">Avatar</th>
                  <SortHeader label="Name" field="name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2.5">Email / Username</th>
                  <th className="px-3 py-2.5">Phone</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Affiliation</th>
                  <SortHeader label="Joined" field="joined" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <SortHeader
                    label="Orders"
                    field="orders"
                    sortBy={sortBy}
                    sortDir={sortDir}
                    onSort={handleSort}
                    className="w-20"
                  />
                  <th className={`${USER_ROW_STATUS_CELL_CLASS} py-2.5`}>Status</th>
                  <th className={`${USER_ROW_ACTIONS_CELL_CLASS} py-2.5`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="border-b">
                        <td colSpan={11} className="px-3 py-3">
                          <div className="orange-skeleton h-10 w-full rounded-lg" />
                        </td>
                      </tr>
                    ))
                  : rows.map((row) => {
                      const displayName = displayNameForRow(row);
                      return (
                        <tr key={row.id} className="border-b transition-colors hover:bg-orange-50/60">
                          <td className="px-3 py-2.5">
                            <Checkbox
                              checked={selectedIds.includes(row.id)}
                              disabled={row.role_raw === "super_admin" || row.role_raw === "area_admin"}
                              onCheckedChange={(checked) => toggleSelected(row.id, checked === true)}
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <AdminUserAvatar userId={row.id} name={row.name} />
                          </td>
                          <td className="px-3 py-2.5 font-medium">{displayName}</td>
                          <td className="px-3 py-2.5">
                            <div>{row.email || "—"}</div>
                            {row.username && row.username !== row.email ? (
                              <div className="text-xs text-gray-500">@{row.username}</div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5">{row.phone || "—"}</td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span
                              className={`${USER_ROLE_BADGE_CLASS} ${roleBadgeClass[row.role_raw] ?? roleBadgeClass[row.role] ?? "bg-gray-100 text-gray-700"}`}
                            >
                              {row.role_label || row.role_raw}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-gray-600">{row.affiliation || "—"}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {format(new Date(row.joined), "MMM d, yyyy")}
                          </td>
                          <td className="px-3 py-2.5">{row.total_orders}</td>
                          <td className={USER_ROW_STATUS_CELL_CLASS}>
                            <span
                              className={`${USER_STATUS_BADGE_CLASS} ${row.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className={USER_ROW_ACTIONS_CELL_CLASS}>
                            <div className={USER_ROW_ACTIONS_CLASS}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 w-[4.75rem] border-orange-200"
                                onClick={() => void openDetail(row.id)}
                              >
                                View
                              </Button>
                              <Button
                                size="sm"
                                className={`h-8 w-[5.75rem] ${row.status === "active" ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"} text-white`}
                                disabled={row.role_raw === "super_admin" && soleSuperAdminId === row.id}
                                onClick={() => requestSuspendToggle(row)}
                              >
                                {row.status === "active" ? "Suspend" : "Activate"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>

          {!loading && rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/70 p-8 text-center">
              <UserRound className="mx-auto mb-2 h-8 w-8 text-orange-500" />
              <p className="font-semibold">No users found</p>
              <Button
                className="mt-3 bg-orange-500 text-white"
                onClick={() => {
                  setQuery("");
                  setRoleFilter("all");
                  setStatusFilter("all");
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <Button
              variant="outline"
              className="h-8"
              disabled={page === 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="rounded-md bg-orange-100 px-2 py-1 text-orange-700">{page}</span>
            <span>of {totalPages}</span>
            <Button
              variant="outline"
              className="h-8"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </motion.div>

      <div
        className={`pointer-events-auto fixed bottom-0 right-0 top-16 z-30 w-full max-w-[min(100vw,480px)] border-l border-gray-200/80 bg-[#f8f6f4] shadow-[-8px_0_24px_rgba(15,23,42,0.08)] transition-transform duration-300 lg:top-[5.5rem] ${selected || detailLoading ? "translate-x-0" : "translate-x-full pointer-events-none"}`}
        aria-hidden={!selected && !detailLoading}
      >
        {detailLoading ? (
          <div className="flex h-full items-center justify-center bg-[#f8f6f4]">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : selected ? (
          <AdminUserDetailPanel
            user={selected}
            isSuperAdmin={isSuperAdmin}
            onClose={() => setSelected(null)}
            onOpenOrder={(orderId) => void openOrderDetail(orderId)}
            loyaltyAdjustments={loyaltyAdjustments}
            loyaltyHistoryLoading={loyaltyHistoryLoading}
            adjustAmount={adjustAmount}
            adjustReason={adjustReason}
            adjusting={adjusting}
            onAdjustAmountChange={setAdjustAmount}
            onAdjustReasonChange={setAdjustReason}
            onSubmitLoyaltyAdjustment={() => void submitLoyaltyAdjustment()}
          />
        ) : null}
      </div>

      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && !confirmSaving && setConfirmAction(null)}>
        {confirmAction ? (
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {confirmAction.kind === "bulk"
                ? confirmAction.action === "activate"
                  ? "Activate users"
                  : "Deactivate users"
                : confirmAction.action === "activate"
                  ? "Activate user"
                  : "Suspend user"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction.kind === "bulk"
                ? confirmAction.action === "activate"
                  ? `Activate ${confirmAction.count} selected user(s)? They will be able to sign in again.`
                  : `Deactivate ${confirmAction.count} selected user(s)? They will be blocked from signing in.`
                : confirmAction.action === "activate"
                  ? `${displayNameForRow(confirmAction.user)} will be able to sign in again.`
                  : `Suspending ${displayNameForRow(confirmAction.user)} will block sign-in until they are activated.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={confirmSaving} onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              disabled={confirmSaving}
              className={
                confirmAction.action === "activate"
                  ? "bg-green-600 text-white hover:bg-green-700"
                  : "bg-red-600 text-white hover:bg-red-700"
              }
              onClick={() => void handleConfirmAction()}
            >
              {confirmSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : confirmAction.action === "activate" ? (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              ) : (
                <XCircle className="mr-2 h-4 w-4" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(orderDetailId)}
        onOpenChange={(open) => {
          if (!open) {
            setOrderDetailId(null);
            setOrderDetail(null);
          }
        }}
      >
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle>Order Detail</DialogTitle>
          </DialogHeader>
          {orderDetailLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : orderDetail ? (
            <div className="max-h-[70vh] space-y-3 overflow-y-auto text-sm">
              <p>
                <span className="font-semibold">Order:</span> #{orderDetail.order_number}
              </p>
              <p>
                <span className="font-semibold">Restaurant:</span> {orderDetail.restaurant_name} (
                {orderDetail.branch_name})
              </p>
              <p>
                <span className="font-semibold">Customer:</span> {orderDetail.customer_name}
                {orderDetail.customer_phone ? ` · ${orderDetail.customer_phone}` : ""}
              </p>
              <p>
                <span className="font-semibold">Type:</span> {orderDetail.order_type} ·{" "}
                {orderDetail.status_label}
              </p>
              <p>
                <span className="font-semibold">Amount:</span> ₹
                {parseFloat(orderDetail.amount).toLocaleString()}
              </p>
              <p>
                <span className="font-semibold">Payment:</span> {orderDetail.payment_method} ·{" "}
                {orderDetail.payment_status}
              </p>
              {orderDetail.delivery_agent_name ? (
                <p>
                  <span className="font-semibold">Delivery agent:</span>{" "}
                  {orderDetail.delivery_agent_name}
                  {orderDetail.delivery_agent_phone ? ` (${orderDetail.delivery_agent_phone})` : ""}
                </p>
              ) : null}
              <div>
                <p className="mb-1 font-semibold">Items</p>
                <ul className="space-y-1 text-gray-600">
                  {orderDetail.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity}× {item.name} — ₹{formatMoneyAmount(item.item_total)}
                    </li>
                  ))}
                </ul>
              </div>
              {orderDetail.status_logs.length > 0 ? (
                <div>
                  <p className="mb-1 font-semibold">Timeline</p>
                  <ul className="space-y-1 text-gray-600">
                    {orderDetail.status_logs.map((log, i) => (
                      <li key={i}>
                        {log.new_status} · {format(new Date(log.changed_at), "MMM d, h:mm a")}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
};

export default AdminUsers;
