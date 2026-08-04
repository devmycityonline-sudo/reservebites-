import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronDown, ChevronRight, Download, IndianRupee, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Badge } from "@/components/ui/badge";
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
import { useBranchContext } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import {
  downloadOwnerSettlementsCsv,
  formatInr,
  getOwnerPayoutBank,
  getOwnerSettlementDetail,
  getOwnerSettlements,
  saveOwnerPayoutBank,
  type PayoutBankPayload,
  type Settlement,
} from "@/services/settlementApi";

const statusTone = (status: string) => {
  if (status === "paid") return "green" as const;
  if (status === "failed" || status === "on_hold" || status === "held") return "red" as const;
  if (status === "processing") return "blue" as const;
  return "amber" as const;
};

const formatWeek = (start: string, end: string) => {
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  return `${format(startDate, "d MMM")} – ${format(endDate, "d MMM yyyy")}`;
};

const SettlementRow = ({
  row,
  restaurantId,
  branchId,
  expanded,
  onToggle,
}: {
  row: Settlement;
  restaurantId: number;
  branchId: number;
  expanded: boolean;
  onToggle: () => void;
}) => {
  const detailQuery = useQuery({
    queryKey: ["owner-settlement-detail", row.id, restaurantId, branchId],
    queryFn: () => getOwnerSettlementDetail(row.id, restaurantId, branchId),
    enabled: expanded,
    staleTime: 0,
  });

  return (
    <>
      <tr className="border-b last:border-0 hover:bg-orange-50/30">
        <td className="px-3 py-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-slate-800"
            onClick={onToggle}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            {formatWeek(row.week_start, row.week_end)}
          </button>
        </td>
        <td className="px-3 py-2">{row.total_orders}</td>
        <td className="px-3 py-2">{formatInr(row.gross_amount)}</td>
        <td className="px-3 py-2">{formatInr(row.commission_amount)}</td>
        <td className="px-3 py-2 font-semibold">{formatInr(row.net_payout)}</td>
        <td className="px-3 py-2">
          <StatusPill label={row.status} tone={statusTone(row.status)} />
        </td>
      </tr>
      {expanded ? (
        <tr className="bg-slate-50/80">
          <td colSpan={6} className="px-6 py-4">
            {detailQuery.isLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
              </div>
            ) : detailQuery.data?.orders?.length ? (
              <div className="overflow-x-auto rounded-xl border bg-white">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Order #</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailQuery.data.orders.map((order) => (
                      <tr key={order.order_id} className="border-t">
                        <td className="px-3 py-2 font-medium">{order.order_number}</td>
                        <td className="px-3 py-2 capitalize">{order.service_type.replace("_", " ")}</td>
                        <td className="px-3 py-2">{formatInr(order.total_amount)}</td>
                        <td className="px-3 py-2">{order.status}</td>
                        <td className="px-3 py-2">
                          {order.completed_at ? format(parseISO(order.completed_at), "d MMM, h:mm a") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No orders linked to this settlement week.</p>
            )}
          </td>
        </tr>
      ) : null}
    </>
  );
};

const OwnerSettlements = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [exporting, setExporting] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [bankForm, setBankForm] = useState<PayoutBankPayload>({
    account_holder_name: "",
    account_number: "",
    ifsc_code: "",
    bank_name: "",
    branch_name: "",
    upi_id: "",
  });

  const settlementsQuery = useQuery({
    queryKey: ["owner-settlements", restaurantId, branchId],
    queryFn: () => getOwnerSettlements(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const isSettlementsLoading = settlementsQuery.isPending || settlementsQuery.isFetching;

  useEffect(() => {
    setExpandedId(null);
  }, [restaurantId, branchId]);

  const payoutBankQuery = useQuery({
    queryKey: ["owner-payout-bank", restaurantId],
    queryFn: () => getOwnerPayoutBank(restaurantId!),
    enabled: Boolean(restaurantId) && bankOpen,
  });

  useEffect(() => {
    if (!payoutBankQuery.data) return;
    setBankForm({
      account_holder_name: payoutBankQuery.data.account_holder_name,
      account_number: "",
      ifsc_code: payoutBankQuery.data.ifsc_code,
      bank_name: payoutBankQuery.data.bank_name,
      branch_name: payoutBankQuery.data.branch_name,
      upi_id: payoutBankQuery.data.upi_id,
    });
  }, [payoutBankQuery.data]);

  const saveBankMutation = useMutation({
    mutationFn: () =>
      saveOwnerPayoutBank({
        ...bankForm,
        restaurant_id: restaurantId!,
      }),
    onSuccess: () => {
      toast.success("Bank details saved");
      void queryClient.invalidateQueries({ queryKey: ["owner-payout-bank", restaurantId] });
      setBankOpen(false);
    },
    onError: (err: Error) => toast.error(err.message || "Failed to save bank details"),
  });

  const openBankModal = () => setBankOpen(true);

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a restaurant branch to view settlements.
        </div>
      </OwnerPanelLayout>
    );
  }

  const data = settlementsQuery.data;
  const currentWeek = data?.current_week;

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Settlements</h1>
            <p className="text-sm text-muted-foreground">
              Weekly payouts after 15% platform commission on completed orders
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={openBankModal}>
              Payout bank details
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={exporting}
              onClick={async () => {
                setExporting(true);
                try {
                  await downloadOwnerSettlementsCsv(restaurantId, branchId);
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        {isSettlementsLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : settlementsQuery.isError ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-800">
            Failed to load settlements.
          </div>
        ) : (
          <>
            {currentWeek ? (
              <section className="rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50/80 to-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Current week</p>
                <p className="mt-1 text-sm text-slate-600">
                  {formatWeek(currentWeek.week_start, currentWeek.week_end)}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Orders</p>
                    <p className="text-xl font-bold">{currentWeek.total_orders}</p>
                  </div>
                  <div>
                    <p
                      className="text-xs text-muted-foreground"
                      title="Pre-tax restaurant revenue (item subtotal + restaurant GST − restaurant-funded discounts). Excludes platform fee and platform GST."
                    >
                      Gross{" "}
                      <span className="font-normal normal-case tracking-normal text-slate-400">
                        (pre-tax restaurant revenue)
                      </span>
                    </p>
                    <p className="text-xl font-bold">{formatInr(currentWeek.gross_amount)}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Tax collected is remitted separately and is not included in Gross.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Commission ({currentWeek.commission_rate}%)</p>
                    <p className="text-xl font-bold">{formatInr(currentWeek.commission_amount)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Net payout</p>
                    <p className="text-xl font-bold text-[#f05a28]">{formatInr(currentWeek.net_payout)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <StatusPill label={currentWeek.status} tone={statusTone(currentWeek.status)} />
                </div>
              </section>
            ) : null}

            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Settlement history</h2>
              {!data?.results.length ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                  <IndianRupee className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  No settlement history yet. Settlements are generated after your first completed orders.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-3 py-2">Week</th>
                        <th className="px-3 py-2">Orders</th>
                        <th
                          className="px-3 py-2"
                          title="Pre-tax restaurant revenue used as the commission base"
                        >
                          Gross{" "}
                          <span className="font-normal text-slate-400">(pre-tax)</span>
                        </th>
                        <th className="px-3 py-2">Commission</th>
                        <th className="px-3 py-2">Net payout</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((row) => (
                        <SettlementRow
                          key={row.id}
                          row={row}
                          restaurantId={restaurantId}
                          branchId={branchId}
                          expanded={expandedId === row.id}
                          onToggle={() => setExpandedId((id) => (id === row.id ? null : row.id))}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <Dialog open={bankOpen} onOpenChange={setBankOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Payout bank details</DialogTitle>
          </DialogHeader>
          {payoutBankQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            </div>
          ) : (
            <div className="space-y-4">
              {payoutBankQuery.data ? (
                <div className="flex items-center gap-2 rounded-xl border bg-slate-50 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Account</span>
                  <span className="font-mono">{payoutBankQuery.data.account_number_masked || "—"}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      payoutBankQuery.data.is_verified
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-amber-200 bg-amber-50 text-amber-700",
                    )}
                  >
                    {payoutBankQuery.data.is_verified ? "Verified" : "Pending verification"}
                  </Badge>
                </div>
              ) : null}
              <div className="space-y-3">
                <div>
                  <Label>Account holder name</Label>
                  <Input
                    value={bankForm.account_holder_name}
                    onChange={(e) => setBankForm((p) => ({ ...p, account_holder_name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Account number</Label>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder="Enter full account number"
                    value={bankForm.account_number}
                    onChange={(e) => setBankForm((p) => ({ ...p, account_number: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>IFSC code</Label>
                  <Input
                    value={bankForm.ifsc_code}
                    onChange={(e) => setBankForm((p) => ({ ...p, ifsc_code: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div>
                  <Label>Bank name</Label>
                  <Input
                    value={bankForm.bank_name}
                    onChange={(e) => setBankForm((p) => ({ ...p, bank_name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Branch name</Label>
                  <Input
                    value={bankForm.branch_name}
                    onChange={(e) => setBankForm((p) => ({ ...p, branch_name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>UPI ID (optional)</Label>
                  <Input
                    value={bankForm.upi_id}
                    onChange={(e) => setBankForm((p) => ({ ...p, upi_id: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBankOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={saveBankMutation.isPending}
              onClick={() => void saveBankMutation.mutateAsync()}
            >
              {saveBankMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save details
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

export default OwnerSettlements;
