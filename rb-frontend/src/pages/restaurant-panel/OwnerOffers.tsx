import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Loader2, Pencil, Plus, Search, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranchContext } from "@/hooks/useBranchContext";
import { offerApi } from "@/services/offerService";
import type { Offer, OfferServiceType } from "@/types/offer";
import { OFFER_SERVICE_LABEL, OFFER_TYPE_BADGE, OFFER_TYPE_LABEL } from "@/types/offer";

type FilterTab = "all" | "active" | "inactive" | "expired";

function formatServiceSummary(serviceTypes?: OfferServiceType[]) {
  if (!serviceTypes?.length) return "All services";
  return serviceTypes.map((s) => OFFER_SERVICE_LABEL[s] ?? s).join(", ");
}

const OwnerOffers = () => {
  const navigate = useNavigate();
  const { restaurantId, branchId } = useBranchContext();

  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Offer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOffers = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const res = await offerApi.list(restaurantId, branchId ?? undefined);
      setOffers(res.data);
    } catch {
      toast.error("Failed to load offers");
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const filteredOffers = useMemo(() => {
    return offers.filter((offer) => {
      const status = offer.status ?? "inactive";
      if (filter !== "all" && status !== filter) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return offer.title.toLowerCase().includes(q) || offer.code.toLowerCase().includes(q);
    });
  }, [offers, filter, search]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await offerApi.delete(deleteTarget.id);
      toast.success("Offer deleted");
      setDeleteTarget(null);
      await loadOffers();
    } catch {
      toast.error("Failed to delete offer");
    } finally {
      setDeleting(false);
    }
  };

  const handleDuplicate = async (offer: Offer) => {
    try {
      await offerApi.duplicate(offer.id);
      toast.success("Offer duplicated");
      await loadOffers();
    } catch {
      toast.error("Failed to duplicate offer");
    }
  };

  const handleToggle = async (offer: Offer) => {
    if (branchId == null) {
      toast.error("Select a branch in the header to enable or disable offers per location.");
      return;
    }
    try {
      await offerApi.toggleActive(offer.id, branchId);
      toast.success(
        isOfferEnabledForView(offer)
          ? `Offer disabled for this branch`
          : `Offer enabled for this branch`,
      );
      await loadOffers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to toggle offer";
      toast.error(message);
    }
  };

  const isOfferEnabledForView = (offer: Offer) =>
    branchId != null ? (offer.isActiveForBranch ?? offer.isActive) : offer.isActive;

  const statusTone = (status?: string) => {
    if (status === "active") return "green";
    if (status === "scheduled") return "amber";
    if (status === "expired") return "red";
    return "gray";
  };

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a restaurant from the header to manage offers.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Offers & Promo Codes</h1>
            <p className="mt-1 text-sm text-slate-500">
              Create discounts customers can apply at cart and checkout
              {branchId ? " — showing offers for the selected branch" : ""}
            </p>
          </div>
          <Button
            className="rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d15]"
            onClick={() => navigate("/restaurant-panel/offers/new")}
          >
            <Plus className="mr-2 h-4 w-4" /> New Offer
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["all", "active", "inactive", "expired"] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={
                  "rounded-xl px-3 py-1.5 text-sm font-semibold capitalize transition " +
                  (filter === tab
                    ? "bg-[#E8471A] text-white"
                    : "bg-white text-gray-600 shadow-sm hover:bg-orange-50")
                }
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="rounded-xl pl-9"
              placeholder="Search by name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-sm">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-[#E8471A]" />
            </div>
          ) : filteredOffers.length === 0 ? (
            <p className="py-12 text-center text-slate-500">No offers yet. Tap “New Offer” to create one.</p>
          ) : (
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b text-left text-gray-500">
                  <th className="px-3 py-2">Offer name</th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Savings</th>
                  <th className="px-3 py-2">For</th>
                  <th className="px-3 py-2">Valid until</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Uses</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOffers.map((offer, idx) => (
                  <tr
                    key={offer.id}
                    className={
                      "border-b " +
                      (offer.status === "expired"
                        ? "bg-gray-50 text-gray-500"
                        : idx % 2 === 0
                          ? "bg-gray-50/50"
                          : "bg-white") +
                      " hover:bg-orange-50/40"
                    }
                  >
                    <td className="px-3 py-3 font-medium">{offer.title}</td>
                    <td className="px-3 py-3 font-mono text-xs">{offer.code}</td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold " +
                          (OFFER_TYPE_BADGE[offer.type] ?? "bg-gray-100 text-gray-700")
                        }
                      >
                        {OFFER_TYPE_LABEL[offer.type]}
                      </span>
                    </td>
                    <td className="px-3 py-3">{offer.discountLabel}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      {formatServiceSummary(offer.serviceTypes)}
                    </td>
                    <td className="px-3 py-3">{format(new Date(offer.endDate), "dd MMM yyyy")}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1">
                        <StatusPill label={offer.status ?? "inactive"} tone={statusTone(offer.status)} />
                        {offer.status === "active" && offer.isShowingNow === false && offer.scheduleRestrictionSummary ? (
                          <span className="text-[11px] leading-snug text-slate-500">
                            Not showing today ({offer.scheduleRestrictionSummary})
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {offer.totalUsedCount}
                      {offer.maxTotalUses != null ? ` / ${offer.maxTotalUses}` : ""}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => navigate(`/restaurant-panel/offers/${offer.id}/edit`)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => void handleDuplicate(offer)}>
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => void handleToggle(offer)}>
                          {isOfferEnabledForView(offer) ? (
                            <ToggleRight className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <ToggleLeft className="h-4 w-4 text-gray-400" />
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-red-500 hover:text-red-600"
                          onClick={() => setDeleteTarget(offer)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete offer?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `"${deleteTarget.title}" (${deleteTarget.code}) will be permanently removed. This cannot be undone.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={deleting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-red-600 hover:bg-red-700"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete offer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </OwnerPanelLayout>
  );
};

export default OwnerOffers;
