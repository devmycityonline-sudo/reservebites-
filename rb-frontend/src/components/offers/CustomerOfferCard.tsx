import { Copy, Tag } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Offer } from "@/types/offer";
import {
  formatOfferMinOrder,
  formatOfferServices,
  OFFER_TYPE_BADGE,
} from "@/types/offer";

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

  const copyCode = () => {
    void navigator.clipboard.writeText(offer.code);
    toast.success(`Code ${offer.code} copied`);
  };

  if (compact) {
    return (
      <span
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-sm",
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
        "rounded-xl border p-3 transition",
        selected
          ? "border-[#f05a28] bg-[#fff7f4] ring-1 ring-[#f05a28]/30"
          : "border-[#f8ddd3] bg-[#fff7f4]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900">{offer.title}</p>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
            OFFER_TYPE_BADGE[offer.type] ?? "bg-emerald-100 text-emerald-700",
          )}
        >
          {offer.discountLabel}
        </span>
      </div>

      {offer.description ? (
        <p className="mt-1 text-[11px] text-gray-500 line-clamp-2">{offer.description}</p>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-1.5">
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[10px] font-medium",
            isAllServices ? "bg-slate-100 text-slate-600" : "bg-blue-50 text-blue-700",
          )}
        >
          {serviceLabel}
        </span>
        {minOrder ? (
          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
            {minOrder}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          className="text-[11px] font-mono font-semibold text-[#f05a28] hover:underline"
          onClick={copyCode}
        >
          {offer.code}
        </button>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[10px]"
            onClick={copyCode}
          >
            <Copy className="mr-1 h-3 w-3" />
            Copy
          </Button>
          {showApply && onApply ? (
            <Button
              type="button"
              size="sm"
              className="h-7 bg-[#f05a28] px-2 text-[10px] text-white hover:bg-[#d94f21]"
              onClick={() => onApply(offer)}
            >
              Apply
            </Button>
          ) : null}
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
    <section className={cn("rounded-2xl border bg-white p-4 shadow-sm", className)}>
      <h3 className="mb-1 text-sm font-bold text-gray-900">{title}</h3>
      <p className="mb-3 text-xs text-gray-500">Tap a code to copy, or apply directly in cart.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
