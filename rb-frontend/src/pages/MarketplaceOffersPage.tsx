import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Tag } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import { useLocation2 } from "@/components/location/LocationContext";
import { Button } from "@/components/ui/button";
import { type CanonicalOrderMode } from "@/lib/orderMode";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { cn } from "@/lib/utils";
import { offerApi } from "@/services/offerService";
import type { MarketplaceOffer } from "@/types/offer";

const PLACEHOLDER_CITIES = new Set(["your city", "your area"]);

const MarketplaceOffersPage = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [loading, setLoading] = useState(true);

  const cityFilter = useMemo(() => {
    const trimmed = location?.city?.trim();
    if (!trimmed) return undefined;
    return PLACEHOLDER_CITIES.has(trimmed.toLowerCase()) ? undefined : trimmed;
  }, [location?.city]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const load = async () => {
      try {
        let data = (await offerApi.listMarketplace("delivery", cityFilter)).data;
        if (cityFilter && data.length === 0) {
          data = (await offerApi.listMarketplace("delivery")).data;
        }
        if (!cancelled) setOffers(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setOffers([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [cityFilter]);

  const openOffer = (deal: MarketplaceOffer) => {
    if (deal.branchId) {
      navigate(
        getRestaurantDetailPath(deal.restaurantSlug, deal.branchId, {
          mode: "delivery" satisfies CanonicalOrderMode,
          offer: deal.code,
        }),
      );
      return;
    }
    const params = new URLSearchParams();
    params.set("mode", "delivery");
    if (deal.code) params.set("offer", deal.code);
    navigate(`/restaurant/${deal.restaurantSlug}?${params.toString()}`);
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-gradient-to-b from-brand-cream via-[#fffaf6] to-[#f7f4f0]">
        <div className="sticky top-16 z-40 border-b border-black/[0.05] bg-white/90 shadow-sm backdrop-blur-md">
          <div className="container flex max-w-7xl items-center gap-3 px-4 py-3 md:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => navigate("/")}
              className="shrink-0 rounded-full hover:bg-brand-soft"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900">
                All offers
              </h1>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {location ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-brand-orange" />
                    Deals near {location.area || location.city}
                  </span>
                ) : (
                  "Restaurant deals near you"
                )}
              </p>
            </div>
            {!loading ? (
              <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-deep">
                {offers.length} offer{offers.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
        </div>

        <div className="container max-w-7xl px-4 py-6 md:px-6">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="h-44 animate-pulse rounded-xl bg-white/80" />
              ))}
            </div>
          ) : offers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-brand-deep">
                <Tag className="h-6 w-6" aria-hidden />
              </div>
              <p className="text-sm font-medium text-gray-800">No active offers right now</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Check back later — new deals appear as restaurants go live.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5 rounded-full border-brand-orange/40 text-brand-deep hover:bg-brand-soft"
                onClick={() => navigate("/delivery")}
              >
                Browse restaurants
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {offers.map((deal) => (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => openOffer(deal)}
                  className={cn(
                    "group overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm",
                    "home-card-lift hover:shadow-md hover:shadow-brand-orange/15",
                    "rb-focus-ring",
                  )}
                >
                  <div className="relative h-28 overflow-hidden sm:h-32">
                    <img
                      src={deal.imageUrl ? resolveMediaUrl(deal.imageUrl) : RESTAURANT_IMAGE_FALLBACK}
                      alt=""
                      className="home-img-zoom h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
                      }}
                    />
                    <span className="absolute left-2 top-2 max-w-[85%] truncate rounded-md bg-gradient-to-r from-brand-orange to-brand-deep px-2 py-0.5 text-[11px] font-extrabold text-white shadow">
                      {deal.discountLabel}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-semibold text-gray-900">{deal.restaurantName}</p>
                    <p className="truncate text-[11px] text-gray-500">{deal.title}</p>
                    <p className="mt-0.5 text-sm font-bold text-brand-deep">{deal.discountLabel}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default MarketplaceOffersPage;
