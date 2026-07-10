import { Check, Copy, Gift, Percent, Sparkles, Tag, Truck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Offer, OfferType } from "@/types/offer";
import {
  formatOfferEndDate,
  formatOfferMinOrder,
  formatOfferServices,
  OFFER_TYPE_BADGE,
  OFFER_TYPE_LABEL,
} from "@/types/offer";

const OFFER_TYPE_ACCENT: Record<OfferType, string> = {
  FLAT: "from-emerald-500 to-teal-500",
  CATEGORY: "from-blue-500 to-indigo-500",
  ITEM: "from-violet-500 to-purple-500",
  BOGO: "from-orange-500 to-amber-500",
  MIN_ORDER: "from-amber-500 to-yellow-500",
  FREE_DELIVERY: "from-teal-500 to-cyan-500",
};

function OfferTypeIcon({ type, className }: { type: OfferType; className?: string }) {
  if (type === "FREE_DELIVERY") return <Truck className={className} />;
  if (type === "BOGO") return <Gift className={className} />;
  if (type === "FLAT" || type === "MIN_ORDER") return <Percent className={className} />;
  return <Sparkles className={className} />;
}

type CustomerOfferCardProps = {
  offer: Offer;
  selected?: boolean;
  compact?: boolean;
  showApply?: boolean;
  onApply?: (offer: Offer) => void;
  className?: string;
};

export function CustomerOfferCard({
  offer,
  selected = false,
  compact = false,
  showApply = false,
  onApply,
  className,
}: CustomerOfferCardProps) {
  const minOrder = formatOfferMinOrder(offer.minOrderValue);
  const serviceLabel = formatOfferServices(offer.serviceTypes);
  const isAllServices = !offer.serviceTypes?.length;
  const expiryLabel = formatOfferEndDate(offer.endDate);
  const accent = OFFER_TYPE_ACCENT[offer.type] ?? "from-emerald-500 to-teal-500";

  const copyCode = () => {
    void navigator.clipboard.writeText(offer.code);
    toast.success(`Code ${offer.code} copied`);
  };

  if (compact) {
    return (
      <span
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/60 bg-white/90 px-3 py-1 text-xs font-bold shadow-sm backdrop-blur",
          OFFER_TYPE_BADGE[offer.type] ?? "bg-emerald-100 text-emerald-700",
          className,
        )}
        title={`${offer.title} · Code ${offer.code}`}
      >
        <Tag className="h-3 w-3 shrink-0 opacity-80" />
        <span className="truncate">{offer.discountLabel}</span>
        {offer.title ? <span className="truncate font-semibold opacity-90">· {offer.title}</span> : null}
      </span>
    );
  }

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-md",
        selected
          ? "border-[#f05a28] ring-2 ring-[#f05a28]/20"
          : "border-gray-200 hover:border-[#f8ddd3]",
        className,
      )}
    >
      <div className={cn("absolute inset-y-0 left-0 w-1 bg-gradient-to-b", accent)} />

      <div className="p-4 pl-5">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm",
              accent,
            )}
          >
            <OfferTypeIcon type={offer.type} className="h-4 w-4" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-gray-900">{offer.title}</p>
                <p className="mt-0.5 text-[11px] font-medium text-gray-500">
                  {OFFER_TYPE_LABEL[offer.type]}
                  {expiryLabel ? ` · ${expiryLabel}` : ""}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                  OFFER_TYPE_BADGE[offer.type] ?? "bg-emerald-100 text-emerald-700",
                )}
              >
                {offer.discountLabel}
              </span>
            </div>

            {offer.description ? (
              <p className="mt-2 text-xs leading-relaxed text-gray-600 line-clamp-2">{offer.description}</p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  isAllServices ? "bg-slate-100 text-slate-600" : "bg-blue-50 text-blue-700",
                )}
              >
                {serviceLabel}
              </span>
              {minOrder ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  {minOrder}
                </span>
              ) : null}
              {selected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                  <Check className="h-3 w-3" />
                  Applied
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#f8ddd3] bg-[#fffaf8] px-3 py-2">
          <button
            type="button"
            className="font-mono text-sm font-bold tracking-wide text-[#f05a28] hover:underline"
            onClick={copyCode}
            title="Tap to copy code"
          >
            {offer.code}
          </button>
          <div className="flex shrink-0 gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 border-[#f8ddd3] bg-white px-2.5 text-[11px] hover:bg-[#fff7f4]"
              onClick={copyCode}
            >
              <Copy className="mr-1 h-3 w-3" />
              Copy
            </Button>
            {showApply && onApply ? (
              <Button
                type="button"
                size="sm"
                disabled={selected}
                className="h-8 bg-[#f05a28] px-3 text-[11px] text-white hover:bg-[#d94f21] disabled:opacity-70"
                onClick={() => onApply(offer)}
              >
                {selected ? "Applied" : "Apply"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerOffersSection({
  offers,
  title,
  selectedCode,
  showApply,
  onApply,
  className,
}: {
  offers: Offer[];
  title: string;
  selectedCode?: string;
  showApply?: boolean;
  onApply?: (offer: Offer) => void;
  className?: string;
}) {
  if (offers.length === 0) return null;

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-[#f8ddd3] bg-gradient-to-br from-[#fff7f4] via-white to-white p-4 shadow-sm sm:p-5",
        className,
      )}
    >
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f05a28] text-white shadow-sm">
          <Tag className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-base font-bold text-gray-900">{title}</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            {showApply
              ? "Apply an offer now, or copy the code to use at checkout."
              : "Copy a code and apply it in your cart before checkout."}
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {offers.map((offer) => (
          <CustomerOfferCard
            key={offer.id}
            offer={offer}
            selected={selectedCode === offer.code}
            showApply={showApply}
            onApply={onApply}
          />
        ))}
      </div>
    </section>
  );
}
