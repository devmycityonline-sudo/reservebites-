import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatInr,
  generateAdminSettlements,
  getAdminSettlements,
  markAdminSettlementPaid,
  type Settlement,
} from "@/services/settlementApi";

const statusTone = (status: string) => {
  if (status === "paid") return "green" as const;
  if (status === "failed" || status === "on_hold" || status === "held") return "red" as const;
  return "amber" as const;
};

const SettlementTimeline = ({ row }: { row: Settlement }) => {
  const steps = [
    {
      label: "Settlement generated",
      at: row.created_at,
      active: true,
    },
    {
      label: row.status === "paid" ? "Marked for manual payout" : "Awaiting manual payout",
      at: row.status === "pending" ? row.updated_at : row.updated_at,
      active: row.status === "pending" || row.status === "paid",
    },
    {
      label: "Paid",
      at: row.paid_at,
      active: row.status === "paid",
      detail: row.transaction_id || undefined,
    },
  ];

  return (
    <ol className="space-y-3 border-l-2 border-orange-100 pl-4">
      {steps.map((step) => (
        <li key={step.label} className="relative">
          <span
            className={`absolute -left-[1.35rem] top-1 h-2.5 w-2.5 rounded-full ${step.active ? "bg-orange-500" : "bg-gray-200"}`}
          />
          <p className={`text-sm font-medium ${step.active ? "text-gray-900" : "text-gray-400"}`}>
            {step.label}
          </p>
          {step.at ? (
            <p className="text-xs text-gray-500">{format(new Date(step.at), "MMM d, yyyy h:mm a")}</p>
          ) : (
            <p className="text-xs text-gray-400">Pending</p>
          )}
          {step.detail ? <p className="text-xs text-gray-600">UTR: {step.detail}</p> : null}
        </li>
      ))}
    </ol>
  );
};

const AdminSettlements = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("all");
  const [payTarget, setPayTarget] = useState<Settlement | null>(null);
  const [transactionId, setTransactionId] = useState("");

  const settlementsQuery = useQuery({
    queryKey: ["admin-settlements", statusFilter],
    queryFn: () =>
      getAdminSettlements(statusFilter === "all" ? undefined : { status: statusFilter }),
  });

  const generateMutation = useMutation({
    mutationFn: () => generateAdminSettlements(),
    onSuccess: (data) => {
      toast.success(`Generated ${data.generated_count} settlements`);
      void queryClient.invalidateQueries({ queryKey: ["admin-settlements"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const markPaidMutation = useMutation({
    mutationFn: ({ id, transaction_id }: { id: number; transaction_id: string }) =>
      markAdminSettlementPaid(id, transaction_id),
    onSuccess: () => {
      toast.success("Settlement marked as paid");
      setPayTarget(null);
      setTransactionId("");
      void queryClient.invalidateQueries({ queryKey: ["admin-settlements"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rows = settlementsQuery.data ?? [];

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Settlements</h1>
            <p className="text-sm text-muted-foreground">Generate weekly payouts and mark transfers as paid</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px] rounded-xl">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="on_hold">On hold</SelectItem>
              </SelectContent>
            </Select>
            <Button
              disabled={generateMutation.isPending}
              onClick={() => void generateMutation.mutateAsync()}
            >
              {generateMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Generate this week
            </Button>
          </div>
        </div>

        {settlementsQuery.isLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-2">Restaurant</th>
                  <th className="px-3 py-2">Week</th>
                  <th className="px-3 py-2">Orders</th>
                  <th className="px-3 py-2">Gross</th>
                  <th className="px-3 py-2">Commission</th>
                  <th className="px-3 py-2">Net payout</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">
                      No settlements found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="border-b last:border-0 hover:bg-orange-50/30">
                      <td className="px-3 py-2 font-medium">{row.restaurant_name}</td>
                      <td className="px-3 py-2">{row.week_start}</td>
                      <td className="px-3 py-2">{row.total_orders}</td>
                      <td className="px-3 py-2">{formatInr(row.gross_amount)}</td>
                      <td className="px-3 py-2">{formatInr(row.commission_amount)}</td>
                      <td className="px-3 py-2 font-semibold">{formatInr(row.net_payout)}</td>
                      <td className="px-3 py-2">
                        <StatusPill label={row.status} tone={statusTone(row.status)} />
                      </td>
                      <td className="px-3 py-2">
                        {row.status === "pending" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-lg"
                            onClick={() => {
                              setPayTarget(row);
                              setTransactionId("");
                            }}
                          >
                            Mark paid
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={Boolean(payTarget)} onOpenChange={(open) => !open && setPayTarget(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Mark settlement as paid</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {payTarget?.restaurant_name} — week starting {payTarget?.week_start}
            </p>
            {payTarget ? <SettlementTimeline row={payTarget} /> : null}
            <div>
              <Label>UTR / Transaction ID</Label>
              <Input
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. NEFT123456789"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!transactionId.trim() || markPaidMutation.isPending}
              onClick={() => {
                if (!payTarget) return;
                void markPaidMutation.mutateAsync({
                  id: payTarget.id,
                  transaction_id: transactionId.trim(),
                });
              }}
            >
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
};

export default AdminSettlements;
