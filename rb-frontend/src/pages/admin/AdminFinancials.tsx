import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Button } from "@/components/ui/button";
import {
  approveRestaurantSettlement,
  getAdminRestaurantSettlements,
  holdRestaurantSettlement,
} from "@/services/adminSettlementsApi";

const statusTone = (status: string) => {
  if (status === "paid") return "green" as const;
  if (status === "held") return "red" as const;
  return "amber" as const;
};

const AdminFinancials = () => {
  const queryClient = useQueryClient();

  const settlementsQuery = useQuery({
    queryKey: ["admin-restaurant-settlements"],
    queryFn: () => getAdminRestaurantSettlements({ sync: true }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: number) => approveRestaurantSettlement(id),
    onSuccess: () => {
      toast.success("Settlement marked as paid");
      void queryClient.invalidateQueries({ queryKey: ["admin-restaurant-settlements"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const holdMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => holdRestaurantSettlement(id, reason),
    onSuccess: () => {
      toast.success("Settlement placed on hold");
      void queryClient.invalidateQueries({ queryKey: ["admin-restaurant-settlements"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const summary = settlementsQuery.data?.summary;
  const rows = settlementsQuery.data?.results ?? [];

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Financials</h1>

        {settlementsQuery.isLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Gross Revenue</p>
                <p className="text-2xl font-bold">
                  ₹{summary ? parseFloat(summary.gross_revenue).toLocaleString() : "0"}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Commission</p>
                <p className="text-2xl font-bold">
                  ₹{summary ? parseFloat(summary.commission_amount).toLocaleString() : "0"}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm text-gray-500">Net Payouts</p>
                <p className="text-2xl font-bold">
                  ₹{summary ? parseFloat(summary.net_payout).toLocaleString() : "0"}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Restaurant Payout Management</h2>
              {rows.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No settlement records yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-500">
                        <th className="px-3 py-2">Restaurant</th>
                        <th className="px-3 py-2">Week</th>
                        <th className="px-3 py-2">Orders</th>
                        <th className="px-3 py-2">Revenue</th>
                        <th className="px-3 py-2">Commission</th>
                        <th className="px-3 py-2">Net</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => (
                        <tr
                          key={row.id}
                          className={`border-b ${idx % 2 === 0 ? "bg-gray-50" : "bg-white"} hover:bg-orange-50/40`}
                        >
                          <td className="px-3 py-2 font-medium">{row.restaurant_name}</td>
                          <td className="px-3 py-2">{row.week_start}</td>
                          <td className="px-3 py-2">{row.order_count}</td>
                          <td className="px-3 py-2">₹{parseFloat(row.gross_revenue).toLocaleString()}</td>
                          <td className="px-3 py-2">₹{parseFloat(row.commission_amount).toLocaleString()}</td>
                          <td className="px-3 py-2">₹{parseFloat(row.net_payout).toLocaleString()}</td>
                          <td className="px-3 py-2">
                            <StatusPill label={row.status} tone={statusTone(row.status)} />
                          </td>
                          <td className="px-3 py-2">
                            {row.status === "pending" ? (
                              <div className="flex gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-lg"
                                  disabled={approveMutation.isPending}
                                  onClick={() => void approveMutation.mutateAsync(row.id)}
                                >
                                  Mark Paid
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-lg"
                                  disabled={holdMutation.isPending}
                                  onClick={() => {
                                    const reason = window.prompt("Hold reason:");
                                    if (reason?.trim()) {
                                      void holdMutation.mutateAsync({ id: row.id, reason: reason.trim() });
                                    }
                                  }}
                                >
                                  Hold
                                </Button>
                              </div>
                            ) : null}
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
