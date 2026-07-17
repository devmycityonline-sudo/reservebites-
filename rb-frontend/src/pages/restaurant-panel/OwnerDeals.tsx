import { useCallback, useEffect, useMemo, useState } from "react";
import { format, isBefore, parseISO, startOfDay } from "date-fns";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Switch } from "@/components/ui/switch";
import { useBranchContext } from "@/hooks/useBranchContext";
import { dealApi } from "@/services/dealService";
import {
  DEAL_SERVICE_LABEL,
  formatDealDiscount,
  type RestaurantDeal,
} from "@/types/deal";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "active" | "expired";

const today = () => startOfDay(new Date());

const isDealExpired = (deal: RestaurantDeal) => isBefore(parseISO(deal.validTill), today());

const isDealActive = (deal: RestaurantDeal) =>
  deal.isActive && !isDealExpired(deal) && !isBefore(today(), parseISO(deal.validFrom));

const OwnerDeals = () => {
  const navigate = useNavigate();
  const { restaurantId } = useBranchContext();

  const [deals, setDeals] = useState<RestaurantDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadDeals = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const data = await dealApi.list(restaurantId);
      setDeals(data);
    } catch {
      toast.error("Failed to load deals");
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void loadDeals();
  }, [loadDeals]);

  const filteredDeals = useMemo(() => {
    return deals.filter((deal) => {
      if (filter === "active") return isDealActive(deal);
      if (filter === "expired") return isDealExpired(deal);
      return true;
    });
  }, [deals, filter]);

  const patchDeal = async (deal: RestaurantDeal, patch: Partial<RestaurantDeal>) => {
    if (!restaurantId) return;
    setUpdatingId(deal.id);
    try {
      await dealApi.update(restaurantId, deal.id, patch);
      await loadDeals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update deal");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (deal: RestaurantDeal) => {
    if (!restaurantId) return;
    const ok = await confirmAction({
      title: `Delete deal "${deal.title}"?`,
      description: 'This deal will be permanently removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await dealApi.delete(restaurantId, deal.id);
      toast.success("Deal deleted");
      await loadDeals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete deal");
    }
  };

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a restaurant from the header to manage deals.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Deals & Badges</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-500">
              Deals appear as badges on your restaurant card and inside your menu page. No coupon code
              needed.
            </p>
          </div>
          <Button
            className="rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d15]"
            onClick={() => navigate("/restaurant-panel/deals/new")}
          >
            <Plus className="mr-2 h-4 w-4" /> New Deal
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["all", "active", "expired"] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-sm font-semibold capitalize transition",
                filter === tab
                  ? "bg-[#E8471A] text-white"
                  : "bg-white text-gray-600 shadow-sm hover:bg-orange-50",
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-[#E8471A]" />
          </div>
        ) : filteredDeals.length === 0 ? (
          <div className="rounded-2xl border bg-white p-12 text-center text-slate-500 shadow-sm">
            No deals yet. Create one to show a badge on your restaurant listing.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredDeals.map((deal) => (
              <div
                key={deal.id}
                className={cn(
                  "rounded-2xl border bg-white p-4 shadow-sm",
                  isDealExpired(deal) && "opacity-75",
                )}
              >
                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">
                  {deal.badgeText}
                </span>
                <h3 className="mt-3 text-base font-bold text-slate-800">{deal.title}</h3>
                <p className="mt-1 text-sm font-medium text-[#E8471A]">{formatDealDiscount(deal)}</p>
                {Number(deal.minOrderValue) > 0 ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Min order ₹{Number(deal.minOrderValue).toFixed(0)}
                  </p>
                ) : null}
                <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {DEAL_SERVICE_LABEL[deal.applicableService]}
                </span>
                <p className="mt-3 text-xs text-slate-500">
                  Valid: {format(parseISO(deal.validFrom), "dd MMM yyyy")} →{" "}
                  {format(parseISO(deal.validTill), "dd MMM yyyy")}
                </p>

                <div className="mt-4 space-y-2 border-t pt-3">
                  <label className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Featured</span>
                    <Switch
                      checked={deal.isFeatured}
                      disabled={updatingId === deal.id}
                      onCheckedChange={(checked) => void patchDeal(deal, { isFeatured: checked })}
                    />
                  </label>
                  <label className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Active</span>
                    <Switch
                      checked={deal.isActive}
                      disabled={updatingId === deal.id}
                      onCheckedChange={(checked) => void patchDeal(deal, { isActive: checked })}
                    />
                  </label>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 rounded-xl"
                    onClick={() => navigate(`/restaurant-panel/deals/${deal.id}/edit`)}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl text-red-600 hover:text-red-700"
                    onClick={() => void handleDelete(deal)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerDeals;
