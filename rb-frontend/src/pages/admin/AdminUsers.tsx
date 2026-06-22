import { useEffect, useMemo, useState } from "react";
import { ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { adminUsers } from "@/data/panelMockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type UserStatus = "active" | "blocked";
type UserRole = "admin" | "owner" | "customer" | "delivery" | "staff";

type RowUser = (typeof adminUsers)[number] & {
  role: UserRole;
  status: UserStatus;
};

const PAGE_SIZE = 6;

const roleOptions: UserRole[] = ["admin", "owner", "customer", "delivery", "staff"];

const usersWithRoles: RowUser[] = adminUsers.map((user, index) => ({
  ...user,
  role: index === 0 ? "admin" : index % 4 === 0 ? "delivery" : index % 3 === 0 ? "owner" : "customer",
  status: user.status === "blocked" ? "blocked" : "active",
}));

const roleBadgeClass: Record<UserRole, string> = {
  owner: "bg-orange-100 text-orange-700",
  customer: "bg-blue-100 text-blue-700",
  delivery: "bg-green-100 text-green-700",
  staff: "bg-purple-100 text-purple-700",
  admin: "bg-red-100 text-red-700",
};

const AdminUsers = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<RowUser | null>(null);
  const [impersonating, setImpersonating] = useState<RowUser | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), 620);
    return () => window.clearTimeout(timer);
  }, []);

  const rows = useMemo(
    () => usersWithRoles.filter((user) => user.name.toLowerCase().includes(query.toLowerCase()) || user.email.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  const pagedRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));

  return (
    <AdminPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {impersonating ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3">
            <p className="font-medium text-orange-800">Viewing as {impersonating.name}</p>
            <Button className="bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={() => setImpersonating(null)}>
              Exit
            </Button>
          </div>
        ) : null}

        <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold">Users</h1>
            <Input
              placeholder="Search users"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              className="max-w-xs transition-all duration-300 focus:bg-orange-50 focus:ring-2 focus:ring-orange-200"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Avatar</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Joined</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading
                  ? Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="border-b">
                        <td colSpan={7} className="px-3 py-3">
                          <div className="orange-skeleton h-10 w-full rounded-lg" />
                        </td>
                      </tr>
                    ))
                  : pagedRows.map((row) => (
                      <tr key={row.id} className="group border-b transition-all duration-300 hover:border-l-4 hover:border-l-orange-400 hover:bg-orange-50/60">
                        <td className="px-3 py-2">
                          <div className="grid h-9 w-9 place-items-center rounded-full bg-orange-100 text-orange-700 transition-all duration-300 group-hover:scale-110 group-hover:shadow-sm">
                            {row.name.slice(0, 1).toUpperCase()}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-medium">{row.name}</td>
                        <td className="px-3 py-2">{row.email}</td>
                        <td className="px-3 py-2">
                          <span className={"inline-flex rounded-full px-2 py-1 text-xs font-semibold " + roleBadgeClass[row.role]}>{row.role}</span>
                        </td>
                        <td className="px-3 py-2">{row.joined}</td>
                        <td className="px-3 py-2">
                          <span className={"inline-flex rounded-full px-2 py-1 text-xs font-semibold " + (row.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700")}>{row.status}</span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            <Button size="sm" variant="outline" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" onClick={() => setSelected(row)}>
                              View
                            </Button>
                            <Button size="sm" variant="outline" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" onClick={() => setSelected(row)}>
                              Edit Role
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 bg-red-600 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-red-700 active:scale-[0.98]"
                              onClick={() => toast.error(`${row.name} suspended`) }
                            >
                              Suspend
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]"
                              onClick={() => {
                                setImpersonating(row);
                                toast.success(`Now impersonating ${row.name}`);
                              }}
                            >
                              Impersonate
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {!isLoading && rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/70 p-8 text-center">
              <UserRound className="mx-auto mb-2 h-8 w-8 text-orange-500" />
              <p className="font-semibold">No users found</p>
              <p className="text-sm text-gray-500">Try another search query.</p>
              <Button className="mt-3 bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]" onClick={() => setQuery("")}>Clear search</Button>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <Button variant="outline" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </Button>
            <span className="rounded-md bg-orange-100 px-2 py-1 text-orange-700">{page}</span>
            <span>of {totalPages}</span>
            <Button variant="outline" className="h-8 border-orange-200 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-50 active:scale-[0.98]" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </Button>
          </div>
        </div>
      </motion.div>

      <div
        className={
          "fixed inset-y-0 right-0 z-50 w-full max-w-[480px] bg-white shadow-2xl transition-transform duration-300 " +
          (selected ? "translate-x-0" : "translate-x-full")
        }
      >
        {selected ? (
          <div className="flex h-full flex-col">
            <div className="border-b p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-lg font-bold">{selected.name}</p>
                  <p className="text-sm text-gray-500">{selected.email}</p>
                </div>
                <Button variant="outline" className="border-orange-200" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Role Assignment</p>
                <select
                  defaultValue={selected.role}
                  className="h-10 w-full rounded-md border border-gray-200 px-3"
                  onChange={(event) => toast.success(`Role updated to ${event.target.value}`)}
                >
                  {roleOptions.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Role History</p>
                <ul className="space-y-1 text-gray-600">
                  <li>2026-05-03: assigned as customer</li>
                  <li>2026-05-10: elevated to {selected.role}</li>
                </ul>
              </div>

              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Order History</p>
                <ul className="space-y-1 text-gray-600">
                  <li>ORD-9001 • Rs 799 • completed</li>
                  <li>ORD-8874 • Rs 1,220 • completed</li>
                </ul>
              </div>

              <div className="rounded-xl border p-3">
                <p className="mb-2 font-semibold">Activity Log</p>
                <ul className="space-y-1 text-gray-600">
                  <li>Signed in from Ahmedabad • 2h ago</li>
                  <li>Updated saved address • Yesterday</li>
                </ul>
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                <p className="inline-flex items-center gap-2 font-semibold text-orange-700">
                  <ShieldCheck className="h-4 w-4" />
                  Super admin can access and manage this user fully.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {selected ? <button type="button" className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm" onClick={() => setSelected(null)} /> : null}
    </AdminPanelLayout>
  );
};

export default AdminUsers;
