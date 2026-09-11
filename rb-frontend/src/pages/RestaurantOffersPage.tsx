import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Tag } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { CustomerOfferCard } from "@/components/offers/CustomerOfferCard";
import { Button } from "@/components/ui/button";
import { useCartContext } from "@/components/cart/CartContext";
import { clearPendingOffer, setPendingOffer } from "@/lib/offerNavigation";
import { formatOfferApplyError } from "@/lib/offerEligibility";
import { dedupePublicOffers } from "@/lib/offerDedup";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getTemporaryClosureMessage } from "@/lib/restaurantClosure";
import { cn } from "@/lib/utils";
import { publicApi } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { toApiServiceType, type Offer } from "@/types/offer";
import type { RestaurantDetail as RestaurantDetailType } from "@/types/customer";

const RestaurantOffersPage = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { id: slug } = useParams();
  const { items, applyOffer, appliedOffer, restaurantId: cartRestaurantId } = useCartContext();

  const query = new URLSearchParams(routerLocation.search);
  const modeParam = query.get("mode");
  const branchParam = query.get("branch");
  const currentMode: "delivery" | "dine-in" | "takeaway" | "drive-through" =
    modeParam === "dine-in" || modeParam === "takeaway" || modeParam === "drive-through"
      ? modeParam
      : "delivery";
  const offerServiceType = toApiServiceType(currentMode);
  const branchId = branchParam && Number.isFinite(Number(branchParam)) ? Number(branchParam) : null;

  const [restaurant, setRestaurant] = useState<RestaurantDetailType | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [offersLoading, setOffersLoading] = useState(false);

  useEffect(() => {
    if (!slug) {
      setRestaurant(null);
      setPageLoading(false);
      return;
    }
    let cancelled = false;
    setPageLoading(true);
    publicApi
      .getPublicRestaurantDetail(slug)
      .then((res) => {
        if (!cancelled) setRestaurant(res.data);
      })
      .catch(() => {
        if (!cancelled) setRestaurant(null);
      })
      .finally(() => {
        if (!cancelled) setPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!restaurant?.id) {
      setOffers([]);
      return;
    }
    let cancelled = false;
    setOffersLoading(true);
    offerApi
      .listPublic(restaurant.id, offerServiceType, branchId ?? undefined)
      .then((res) => {
        if (cancelled) return;
        const raw = res.data as unknown;
        const list = Array.isArray(raw)
          ? raw
          : Array.isArray((raw as { results?: Offer[] })?.results)
            ? (raw as { results: Offer[] }).results
            : [];
        setOffers(list);
      })
      .catch(() => {
        if (!cancelled) setOffers([]);
      })
      .finally(() => {
        if (!cancelled) setOffersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurant?.id, offerServiceType, branchId]);

  const branchLabel = useMemo(() => {
    if (!restaurant || branchId == null) return null;
    const branch = (restaurant.branches ?? []).find((b) => b.id === branchId);
    return branch?.name ?? null;
  }, [restaurant, branchId]);

  const displayOffers = useMemo(() => dedupePublicOffers(offers), [offers]);

  const backPath = useMemo(() => {
    if (!slug) return "/restaurants";
    if (branchId) {
      return getRestaurantDetailPath(slug, branchId, { mode: currentMode });
    }
    const params = new URLSearchParams();
    params.set("mode", currentMode);
    return `/restaurant/${slug}?${params.toString()}`;
  }, [slug, branchId, currentMode]);

  const orderingDisabled = restaurant?.is_temporarily_closed ?? false;
  const closureMessage = getTemporaryClosureMessage(
    orderingDisabled,
    restaurant?.temporarily_closed_until,
  );

  const modeLabel =
    currentMode === "dine-in"
      ? "Dine-in"
      : currentMode === "takeaway"
        ? "Takeaway"
        : currentMode === "drive-through"
          ? "Drive-through"
          : "Delivery";

  const handleApplyOffer = async (offer: Offer) => {
    if (!restaurant) return;
    if (orderingDisabled) {
      toast.error(closureMessage ?? "Ordering is paused — offers can't be applied right now");
      return;
    }

    const sameRestaurant = cartRestaurantId === restaurant.id;
    if (sameRestaurant && items.length > 0) {
      const result = await applyOffer(offer.code);
      if (result.ok) {
        clearPendingOffer();
        toast.success(`${offer.code} applied! Open cart to continue.`);
      } else {
        toast.error(
          formatOfferApplyError(result.error, "This offer doesn't apply to your current cart"),
        );
      }
      return;
    }

    setPendingOffer({ code: offer.code, restaurantId: restaurant.id });
    toast.success(`Code ${offer.code} saved — add items to your cart to apply`);
    navigate(backPath);
  };

  return (
    <AppLayout>
      <PageContainer className="min-h-screen bg-[#f8f8f8] pb-10 pt-0">
        <div className="sticky top-16 z-30 -mx-4 mb-5 border-b bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-b-2xl sm:px-1">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate(backPath)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-heading text-lg font-bold text-gray-900">All offers</h1>
              <p className="truncate text-xs text-muted-foreground">
                {restaurant?.name ?? "Restaurant"}
                {branchLabel ? ` · ${branchLabel}` : ""}
                {` · ${modeLabel}`}
              </p>
            </div>
            {!pageLoading && restaurant ? (
              <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-[#f05a28]">
                {displayOffers.length} offer{displayOffers.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
        </div>

        {pageLoading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading offers…
          </div>
        ) : !restaurant ? (
          <div className="rounded-2xl border bg-white px-6 py-16 text-center shadow-sm">
            <p className="font-heading text-base font-semibold text-gray-900">Restaurant not found</p>
            <Link to="/restaurants" className="mt-4 inline-block text-sm font-semibold text-[#f05a28]">
              Browse restaurants
            </Link>
          </div>
        ) : (
          <div className={cn(orderingDisabled && "opacity-60 grayscale")}>
            {orderingDisabled ? (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                Ordering is paused — you can still browse offers, but they can’t be applied right now.
              </div>
            ) : null}

            {offersLoading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-56 animate-pulse rounded-2xl border bg-white" />
                ))}
              </div>
            ) : displayOffers.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border bg-white px-6 py-16 text-center shadow-sm">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Tag className="h-5 w-5" />
                </span>
                <p className="mt-4 font-heading text-base font-semibold text-gray-900">
                  No offers right now
                </p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  No active promo codes for {modeLabel.toLowerCase()} at this branch. Check back soon.
                </p>
                <Button
                  type="button"
                  className="mt-5 rounded-xl bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={() => navigate(backPath)}
                >
                  Back to restaurant
                </Button>
              </div>
            ) : (
              <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {displayOffers.map((offer, index) => (
                  <CustomerOfferCard
                    key={offer.id}
                    offer={offer}
                    index={index}
                    selected={cartRestaurantId === restaurant.id && appliedOffer?.code === offer.code}
                    showApply={!orderingDisabled}
                    onApply={(o) => void handleApplyOffer(o)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default RestaurantOffersPage;
