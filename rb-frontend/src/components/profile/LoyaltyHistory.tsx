import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { History, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { loyaltyApi } from "@/services/loyaltyApi";

const typeLabel: Record<string, string> = {
  earn: "Earned",
  redeem: "Redeemed",
  expire: "Expired",
  admin_adjustment: "Admin adjustment",
  birthday_bonus: "Birthday bonus",
};

const typeTone: Record<string, string> = {
  earn: "text-emerald-600 bg-emerald-50",
  birthday_bonus: "text-emerald-600 bg-emerald-50",
  redeem: "text-orange-600 bg-orange-50",
  expire: "text-slate-500 bg-slate-100",
  admin_adjustment: "text-sky-600 bg-sky-50",
};

type LoyaltyHistoryProps = {
  embedded?: boolean;
};

const LoyaltyHistory = ({ embedded = false }: LoyaltyHistoryProps) => {
  const { data, isLoading } = useQuery({
    queryKey: ["loyalty-summary"],
    queryFn: async () => (await loyaltyApi.summary()).data,
  });

  if (isLoading) {
    return (
      <div
        className={cn(
          "flex items-center justify-center text-slate-400",
          embedded ? "py-3 text-sm" : "mb-4 rounded-2xl border bg-card p-6",
        )}
      >
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading loyalty history…
      </div>
    );
  }

  const transactions = data?.transactions ?? [];

  return (
    <div className={cn(!embedded && "mb-4 rounded-2xl border bg-card p-4")}>
      <div className="mb-2 flex items-center gap-1.5">
        <History className="h-3.5 w-3.5 text-slate-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Points history</h3>
      </div>
      {transactions.length === 0 ? (
        <p className="rounded-xl bg-white/70 px-3 py-3 text-sm text-slate-500 ring-1 ring-orange-100/60">
          No loyalty activity yet — points will show up after your first rewarded order.
        </p>
      ) : (
        <div className="space-y-2">
          {transactions.slice(0, embedded ? 5 : undefined).map((txn) => (
            <div
              key={txn.id}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-orange-100/50"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      typeTone[txn.transaction_type] ?? "bg-slate-100 text-slate-600",
                    )}
                  >
                    {typeLabel[txn.transaction_type] ?? txn.transaction_type}
                  </span>
                  <span className="text-sm font-semibold text-slate-800">{txn.points} pts</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {txn.order_number ? `Order ${txn.order_number}` : txn.description}
                </p>
              </div>
              <p className="shrink-0 text-[11px] text-slate-400">
                {format(new Date(txn.created_at), "MMM d")}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default LoyaltyHistory;
