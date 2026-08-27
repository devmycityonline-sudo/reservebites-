import { Link } from "react-router-dom";
import { ArrowRight, Gift, Percent, ShoppingBag, Tag, Truck } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { dedupePublicOffers } from "@/lib/offerDedup";
import {
  formatOfferMechanicHeadline,
  formatOfferSavingsBadge,
} from "@/lib/offerEligibility";
import { formatOfferMinOrder } from "@/types/offer";
import type { Offer } from "@/types/offer";
import type { PublicRestaurantDeal } from "@/types/deal";

import { RD_ACCENT, RD_CARD } from "./restaurantDetailTheme";

type StripOffer = {
  id: string;
  title: string;
  subtitle: string;
  code: string | null;
  tone: "orange" | "red" | "blue" | "green";
  onApply?: () => void;
  applyLoading?: boolean;
};

const TONE_STYLES: Record<StripOffer["tone"], { iconWrap: string; icon: string }> = {
  orange: { iconWrap: "bg-[#FFF1E8]", icon: "text-[#FF5722]" },
  red: { iconWrap: "bg-[#FEECEC]", icon: "text-[#E53935]" },
  blue: { iconWrap: "bg-[#E8F1FF]", icon: "text-[#1E88E5]" },
  green: { iconWrap: "bg-[#E8F8EF]", icon: "text-[#2E7D32]" },
};

function offerTone(type: Offer["type"], index: number): StripOffer["tone"] {
  if (type === "FREE_DELIVERY") return "blue";
  if (type === "BOGO") return "green";
  const cycle: StripOffer["tone"][] = ["orange", "red", "blue"];
  return cycle[index % cycle.length];
}

function OfferStripIcon({ tone }: { tone: StripOffer["tone"] }) {
  if (tone === "blue") return <Truck className="h-4 w-4" />;
  if (tone === "green") return <Gift className="h-4 w-4" />;
  if (tone === "red") return <ShoppingBag className="h-4 w-4" />;
  return <Percent className="h-4 w-4" />;
}

function normalizeOfferList(raw: unknown): Offer[] {
  if (Array.isArray(raw)) return raw as Offer[];
  if (raw && typeof raw === "object") {
    const maybe = raw as { results?: unknown; offers?: unknown; data?: unknown };
    if (Array.isArray(maybe.results)) return maybe.results as Offer[];
    if (Array.isArray(maybe.offers)) return maybe.offers as Offer[];
    if (Array.isArray(maybe.data)) return maybe.data as Offer[];
  }
  return [];
}

type RestaurantDetailOffersStripProps = {
  offers: Offer[] | unknown;
  deals: PublicRestaurantDeal[];
  seeAllTo?: string;
  selectedCode?: string;
  showApply?: boolean;
  loading?: boolean;
  onApplyOffer?: (offer: Offer) => void;
  onApplyDeal?: (code: string) => void;
  dealApplyLoadingCode?: string | null;
  dealApplyError?: string | null;
  className?: string;
};

export function RestaurantDetailOffersStrip({
  offers,
  deals,
  seeAllTo,
  selectedCode,
  showApply = true,
  loading = false,
  onApplyOffer,
  onApplyDeal,
  dealApplyLoadingCode,
  dealApplyError,
  className,
}: RestaurantDetailOffersStripProps) {
  const displayOffers = dedupePublicOffers(normalizeOfferList(offers));

  const stripItems: StripOffer[] = [];

  displayOffers.forEach((offer, index) => {
    const savings = formatOfferSavingsBadge(offer);
    const minOrder = formatOfferMinOrder(offer.minOrderValue);
    const cap =
      offer.maxDiscountCap != null && Number(offer.maxDiscountCap) > 0
        ? `Up to ₹${Math.round(Number(offer.maxDiscountCap))}`
        : null;
    stripItems.push({
      id: `offer-${offer.id}`,
      title: savings ?? formatOfferMechanicHeadline(offer),
      subtitle: cap ?? minOrder ?? offer.description?.trim() ?? formatOfferMechanicHeadline(offer),
      code: offer.code,
      tone: offerTone(offer.type, index),
      onApply: showApply && onApplyOffer ? () => onApplyOffer(offer) : undefined,
    });
  });

  deals.forEach((deal, index) => {
    stripItems.push({
      id: `deal-${deal.id}`,
      title:
        deal.discount_type === "PERCENTAGE"
          ? `${Number(deal.discount_value)}% OFF`
          : `₹${Number(deal.discount_value)} OFF`,
      subtitle: deal.description?.trim() || deal.badge_text || deal.title,
      code: deal.linked_offer_code ?? null,
      tone: offerTone("FLAT", displayOffers.length + index),
      onApply:
        deal.linked_offer_code && onApplyDeal
          ? () => onApplyDeal(deal.linked_offer_code!)
          : undefined,
      applyLoading: deal.linked_offer_code ? dealApplyLoadingCode === deal.linked_offer_code : false,
    });
  });

  const visible = stripItems.slice(0, 3);
  const hasMore = stripItems.length > 3 || Boolean(seeAllTo);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Code ${code} copied`);
    } catch {
      toast.error("Could not copy code");
    }
  };

  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-3 px-0.5">
        <h2 className="text-base font-bold text-gray-900">Offers for you</h2>
        {seeAllTo ? (
          <Link
            to={seeAllTo}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:opacity-80"
            style={{ color: RD_ACCENT }}
          >
            {hasMore && stripItems.length > 0 ? "View all offers" : "Browse offers"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>

      {dealApplyError ? (
        <p className="text-sm font-medium text-red-600" role="alert">
          {dealApplyError}
        </p>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn(RD_CARD, "h-[92px] animate-pulse bg-gray-50")} aria-hidden />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className={cn(RD_CARD, "flex items-center gap-3 px-4 py-3.5")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF1E8] text-[#FF5722]">
            <Tag className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900">No offers right now</p>
            <p className="text-xs text-gray-500">
              Check back soon — new promos and free delivery deals appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => {
            const styles = TONE_STYLES[item.tone];
            const isSelected = item.code != null && selectedCode === item.code;
            return (
              <article
                key={item.id}
                className={cn(
                  RD_CARD,
                  "flex min-h-[92px] flex-col p-3.5",
                  isSelected && "ring-2 ring-[#FF5722]/35",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      styles.iconWrap,
                      styles.icon,
                    )}
                  >
                    <OfferStripIcon tone={item.tone} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold leading-snug text-gray-900">
                      {item.title}
                      {item.subtitle ? (
                        <span className="font-medium text-gray-500"> {item.subtitle}</span>
                      ) : null}
                    </p>
                    {item.code ? (
                      <button
                        type="button"
                        onClick={() => void copyCode(item.code!)}
                        className="mt-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-gray-500 hover:text-[#FF5722]"
                      >
                        Code: {item.code}
                      </button>
                    ) : (
                      <p className="mt-1 text-[11px] font-medium text-gray-400">Limited time</p>
                    )}
                  </div>
                  {item.onApply ? (
                    <button
                      type="button"
                      disabled={item.applyLoading || isSelected}
                      onClick={item.onApply}
                      className="shrink-0 self-start rounded-full bg-[#FF5722] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#E64A19] disabled:opacity-60"
                    >
                      {item.applyLoading ? "…" : isSelected ? "Applied" : "Apply"}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
