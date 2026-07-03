import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";

import { loyaltyApi } from "@/services/loyaltyApi";

const typeLabel: Record<string, string> = {
  earn: "Earned",
  redeem: "Redeemed",
  expire: "Expired",
  admin_adjustment: "Admin adjustment",
  birthday_bonus: "Birthday bonus",
};

const LoyaltyHistory = () => {
  const { data, isLoading } = useQuery({
    queryKey: ["loyalty-summary"],
    queryFn: async () => (await loyaltyApi.summary()).data,
  });

  if (isLoading) {
    return (
      <div className="mb-4 flex items-center justify-center rounded-2xl border bg-card p-6 text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading loyalty history…
      </div>
    );
  }

  const transactions = data?.transactions ?? [];

  return (
    <div className="mb-4 rounded-2xl border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold">Points history</h3>
      {transactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No loyalty activity yet.</p>
      ) : (
        <div className="space-y-3">
          {transactions.map((txn) => (
            <div key={txn.id} className="flex items-start justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0">
              <div>
                <p className="text-sm font-medium">
                  {typeLabel[txn.transaction_type] ?? txn.transaction_type} · {txn.points} pts
                </p>
                <p className="text-xs text-muted-foreground">
                  {txn.order_number ? `Order ${txn.order_number}` : txn.description}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {format(new Date(txn.created_at), "MMM d, yyyy")}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default LoyaltyHistory;
