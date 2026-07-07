import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, ShieldCheck, UserRound, Gift } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import {
  adminPlatformApi,
  type AdminUserDetail,
  type AdminUserListItem,
} from "@/services/adminPlatformService";
import { loyaltyApi } from "@/services/loyaltyApi";

const roleBadgeClass: Record<string, string> = {
  super_admin: "bg-red-100 text-red-700",
  area_admin: "bg-rose-100 text-rose-700",
  restaurant_owner: "bg-orange-100 text-orange-700",
  restaurant_staff: "bg-purple-100 text-purple-700",
  kitchen_staff: "bg-violet-100 text-violet-700",
  delivery_agent: "bg-green-100 text-green-700",
  customer: "bg-blue-100 text-blue-700",
  owner: "bg-orange-100 text-orange-700",
  delivery: "bg-green-100 text-green-700",
  staff: "bg-purple-100 text-purple-700",
  admin: "bg-red-100 text-red-700",
};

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

const ROLE_OPTIONS = [
  { value: "customer", label: "Customer" },
  { value: "restaurant_owner", label: "Restaurant Owner" },
  { value: "restaurant_staff", label: "Restaurant Staff" },
  { value: "kitchen_staff", label: "Kitchen Staff" },
  { value: "delivery_agent", label: "Delivery Agent" },
  { value: "area_admin", label: "Area Admin" },
  { value: "super_admin", label: "Super Admin" },
];

const BULK_ROLE_OPTIONS = ROLE_OPTIONS.filter(
  (option) => option.value !== "super_admin" && option.value !== "area_admin",
);

const AdminUsers = () => {
  const { user: authUser } = useAuth();
  const isSuperAdmin = authUser?.role === "super_admin";
  const [rows, setRows] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkRole, setBulkRole] = useState("customer");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [superAdminExists, setSuperAdminExists] = useState(true);
  const [soleSuperAdminId, setSoleSuperAdminId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminPlatformApi.users({
        search: query || undefined,
        role: roleFilter === "all" ? undefined : roleFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        page_size: 25,
      });
      setRows(data.results);
      setTotalPages(data.total_pages);
      setSuperAdminExists(Boolean(data.super_admin_exists));
      setSoleSuperAdminId(data.sole_super_admin_id ?? null);
      setSelectedIds([]);
    } catch {
      toast.error("Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, query, roleFilter, statusFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openDetail = async (id: number) => {
    setDetailLoading(true);
    setSelected(null);
    setAdjustAmount("");
    setAdjustReason("");
    try {
      const { data } = await adminPlatformApi.userDetail(id);
      setSelected(data);
    } catch {
      toast.error("Failed to load user details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleSuspend = async (user: AdminUserListItem) => {
    if (user.role_raw === "super_admin" && soleSuperAdminId === user.id) return;
    try {
      await adminPlatformApi.updateUser(user.id, { is_active: user.status === "blocked" });
      toast.success(user.status === "blocked" ? "User activated." : "User suspended.");
      void loadUsers();
      if (selected?.id === user.id) void openDetail(user.id);
    } catch {
      toast.error("Failed to update user status.");
    }
  };

  const updateRole = async (userId: number, role: string) => {
    setSaving(true);
    try {
      await adminPlatformApi.updateUser(userId, { role });
      toast.success("Role updated.");
      void loadUsers();
      void openDetail(userId);
    } catch {
      toast.error("Failed to update role. Super admin access required.");
    } finally {
      setSaving(false);
    }
  };

  const canPromoteToSuperAdmin = !superAdminExists;

  const bulkEligibleRows = rows.filter(
    (row) => row.role_raw !== "super_admin" && row.role_raw !== "area_admin",
  );

  const toggleSelected = (id: number, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((value) => value !== id)));
  };

  const runBulkAction = async (action: "activate" | "deactivate" | "set_role") => {
    if (!selectedIds.length) return;
    setBulkSaving(true);
    try {
      const { data } = await adminPlatformApi.bulkUpdateUsers({
        user_ids: selectedIds,
        action,
        role: action === "set_role" ? bulkRole : undefined,
      });
      toast.success(`Updated ${data.updated} user(s)${data.skipped ? `, skipped ${data.skipped}` : ""}.`);
      void loadUsers();
    } catch {
      toast.error("Bulk update failed.");
    } finally {
      setBulkSaving(false);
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
    } catch {
      toast.error("Failed to adjust loyalty points.");
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <AdminPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold">Users</h1>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search users"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                className="max-w-xs"
              />
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-md border border-gray-200 px-3 text-sm"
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
                className="h-10 rounded-md border border-gray-200 px-3 text-sm"
              >
                <option value="all">All status</option>
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
          </div>

          {selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/80 px-3 py-2 text-sm">
              <span className="font-medium text-orange-800">{selectedIds.length} selected</span>
              <Button size="sm" variant="outline" disabled={bulkSaving} onClick={() => void runBulkAction("activate")}>
                Activate
              </Button>
              <Button size="sm" variant="outline" disabled={bulkSaving} onClick={() => void runBulkAction("deactivate")}>
                Deactivate
              </Button>
              <select
                value={bulkRole}
                onChange={(e) => setBulkRole(e.target.value)}
                className="h-8 rounded-md border border-gray-200 px-2 text-sm"
              >
                {BULK_ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Button size="sm" className="bg-orange-500 text-white" disabled={bulkSaving} onClick={() => void runBulkAction("set_role")}>
                Apply role
              </Button>
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">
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
                  <th className="px-3 py-2">Avatar</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email / Username</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Affiliation</th>
                  <th className="px-3 py-2">Joined</th>
                  <th className="px-3 py-2">Orders</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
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
                  : rows.map((row) => (
                      <tr key={row.id} className="border-b hover:bg-orange-50/60">
                        <td className="px-3 py-2">
                          <Checkbox
                            checked={selectedIds.includes(row.id)}
                            disabled={row.role_raw === "super_admin" || row.role_raw === "area_admin"}
                            onCheckedChange={(checked) => toggleSelected(row.id, checked === true)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="grid h-9 w-9 place-items-center rounded-full bg-orange-100 font-semibold text-orange-700">
                            {row.name.slice(0, 1).toUpperCase()}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-medium">{row.name}</td>
                        <td className="px-3 py-2">
                          <div>{row.email || "—"}</div>
                          {row.username && row.username !== row.email ? (
                            <div className="text-xs text-gray-500">@{row.username}</div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">{row.phone || "—"}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${roleBadgeClass[row.role_raw] ?? roleBadgeClass[row.role] ?? "bg-gray-100 text-gray-700"}`}
                          >
                            {row.role_label || row.role_raw}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-gray-600">{row.affiliation || "—"}</td>
                        <td className="px-3 py-2">
                          {format(new Date(row.joined), "MMM d, yyyy")}
                        </td>
                        <td className="px-3 py-2">{row.total_orders}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${row.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 border-orange-200"
                              onClick={() => void openDetail(row.id)}
                            >
                              View
                            </Button>
                            <Button
                              size="sm"
                              className={`h-8 ${row.status === "active" ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"} text-white`}
                              disabled={row.role_raw === "super_admin" && soleSuperAdminId === row.id}
                              onClick={() => void toggleSuspend(row)}
                            >
                              {row.status === "active" ? "Suspend" : "Activate"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {!loading && rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/70 p-8 text-center">
              <UserRound className="mx-auto mb-2 h-8 w-8 text-orange-500" />
              <p className="font-semibold">No users found</p>
              <Button className="mt-3 bg-orange-500 text-white" onClick={() => setQuery("")}>
                Clear search
              </Button>
            </div>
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
      </motion.div>

      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-[480px] bg-white shadow-2xl transition-transform duration-300 ${selected || detailLoading ? "translate-x-0" : "translate-x-full"}`}
      >
        {detailLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : selected ? (
          <div className="flex h-full flex-col">
            <div className="border-b p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-lg font-bold">{selected.name}</p>
                  <p className="text-sm text-gray-500">{selected.email || selected.username}</p>
                </div>
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Profile</p>
                <p>Username: {selected.username}</p>
                <p>Phone: {selected.phone || "—"}</p>
                <p>Role: {selected.role_label || selected.role_raw}</p>
                <p>Auth: {selected.auth_provider_label || selected.auth_provider}</p>
                <p>Panel: {selected.panel || "—"}</p>
                <p>Affiliation: {selected.affiliation || "—"}</p>
                {selected.delivery_status ? <p>Delivery status: {selected.delivery_status}</p> : null}
                <p>Total orders: {selected.total_orders}</p>
                <p>Status: {selected.status}</p>
                <p>Joined: {format(new Date(selected.joined), "MMM d, yyyy")}</p>
              </div>

              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Role</p>
                <select
                  defaultValue={selected.role_raw}
                  disabled={
                    saving ||
                    (selected.role_raw === "super_admin" &&
                      selected.id === soleSuperAdminId &&
                      selected.id === authUser?.id)
                  }
                  className="h-10 w-full rounded-md border border-gray-200 px-3"
                  onChange={(event) => void updateRole(selected.id, event.target.value)}
                >
                  {ROLE_OPTIONS.filter(
                    (role) =>
                      role.value !== "super_admin" ||
                      canPromoteToSuperAdmin ||
                      selected.role_raw === "super_admin",
                  ).map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </div>

              {selected.role_raw === "customer" && selected.loyalty ? (
                <div className="rounded-xl border p-3">
                  <p className="mb-2 inline-flex items-center gap-2 font-semibold">
                    <Gift className="h-4 w-4 text-orange-500" />
                    Loyalty points
                  </p>
                  <p>Balance: {selected.loyalty.points_balance.toLocaleString()} pts</p>
                  <p>Tier: {selected.loyalty.tier_label}</p>
                  <p>Lifetime earned: {selected.loyalty.lifetime_points_earned.toLocaleString()} pts</p>
                  {isSuperAdmin ? (
                    <div className="mt-3 space-y-2 border-t pt-3">
                      <p className="text-xs font-medium text-gray-500">Manual adjustment (credits/debits balance only)</p>
                      <Input
                        type="number"
                        placeholder="Amount (+ credit, − debit)"
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                      />
                      <Input
                        placeholder="Reason (required)"
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                      />
                      <Button
                        size="sm"
                        className="bg-orange-500 text-white hover:bg-orange-600"
                        disabled={adjusting}
                        onClick={() => void submitLoyaltyAdjustment()}
                      >
                        {adjusting ? "Applying…" : "Apply adjustment"}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Recent orders</p>
                {selected.recent_orders.length === 0 ? (
                  <p className="text-gray-500">No orders.</p>
                ) : (
                  <ul className="space-y-2 text-gray-600">
                    {selected.recent_orders.map((order) => (
                      <li key={order.id}>
                        #{order.order_number} • {order.restaurant_name} • ₹{order.total_amount} •{" "}
                        {order.status}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                <p className="inline-flex items-center gap-2 font-semibold text-orange-700">
                  <ShieldCheck className="h-4 w-4" />
                  Live user data from platform database.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {selected || detailLoading ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm"
          onClick={() => {
            setSelected(null);
            setDetailLoading(false);
          }}
        />
      ) : null}
    </AdminPanelLayout>
  );
};

export default AdminUsers;
