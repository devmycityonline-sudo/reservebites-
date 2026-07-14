import { useMemo, useState } from "react";
import { Check, ChevronDown, CircleAlert, CircleCheck, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { OfferScopeSummary } from "@/components/offers/OfferScopeSummary";
import {
  buildCartEligibilityContext,
  checkOfferEligibility,
} from "@/lib/offerEligibility";
import { cn } from "@/lib/utils";
import type { CartItemAPI } from "@/types/customer";
import type { Offer } from "@/types/offer";
import { formatOfferMinOrder } from "@/types/offer";

type CartOfferPickerProps = {
  offers: Offer[];
  selectedCode?: string;
  onApply: (code: string) => void | Promise<void>;
  applying?: boolean;
  className?: string;
  cartItems: CartItemAPI[];
  cartSubtotal: number;
};

function CompactOfferRow({
  offer,
  selected,
  onApply,
  disabled,
  cartItems,
  cartSubtotal,
}: {
  offer: Offer;
  selected: boolean;
  onApply: () => void;
  disabled?: boolean;
  cartItems: CartItemAPI[];
  cartSubtotal: number;
}) {
  const [copied, setCopied] = useState(false);
  const minOrder = formatOfferMinOrder(offer.minOrderValue);
  const eligibility = useMemo(() => {
    const cart = buildCartEligibilityContext(cartItems, cartSubtotal);
    return checkOfferEligibility(offer, cart);
  }, [offer, cartItems, cartSubtotal]);
  const ineligible = !eligibility.eligible;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(offer.code);
      setCopied(true);
      toast.success(`Code ${offer.code} copied`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy code");
    }
  };

  return (
    <div
      className={cn(
        "rounded-lg border px-2.5 py-2.5 text-left transition-colors",
        selected
          ? "border-[#f05a28]/40 bg-orange-50/80"
          : ineligible
            ? "border-border/60 bg-muted/20 opacity-90"
            : "border-border/70 bg-muted/30 hover:bg-muted/50",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-foreground">
              {offer.title || offer.discountLabel}
            </span>
            {selected ? (
              <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700">
                Applied
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
            <span className="font-mono font-semibold text-[#f05a28]">{offer.code}</span>
            {minOrder ? <span>· {minOrder}</span> : null}
          </div>
          <OfferScopeSummary offer={offer} className="mt-1.5" compact />
          <p
            className={cn(
              "mt-1.5 flex items-center gap-1 text-[10px] font-medium",
              eligibility.eligible ? "text-emerald-700" : "text-slate-500",
            )}
          >
            {eligibility.eligible ? (
              <CircleCheck className="h-3 w-3 shrink-0" />
            ) : (
              <CircleAlert className="h-3 w-3 shrink-0" />
            )}
            {eligibility.message}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => void copyCode()}
            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-background hover:text-foreground"
            title={`Copy ${offer.code}`}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <Button
            type="button"
            size="sm"
            variant={selected ? "secondary" : "default"}
            className={cn(
              "h-7 shrink-0 px-2.5 text-[11px] font-semibold",
              !selected && "bg-[#f05a28] text-white hover:bg-[#d94f21]",
            )}
            disabled={disabled || selected || ineligible}
            onClick={onApply}
          >
            {selected ? "Active" : "Apply"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CartOfferPicker({
  offers,
  selectedCode,
  onApply,
  applying = false,
  className,
  cartItems,
  cartSubtotal,
}: CartOfferPickerProps) {
  const [open, setOpen] = useState(offers.length <= 3);

  if (offers.length === 0) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={className}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-lg border border-dashed border-orange-200/80 bg-orange-50/40 px-3 py-2 text-left transition hover:bg-orange-50/70"
        >
          <span className="text-xs font-medium text-foreground">
            {offers.length} offer{offers.length === 1 ? "" : "s"} available
          </span>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            {open ? "Hide" : "View"}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <div
          className={cn(
            "space-y-2 pb-1",
            offers.length > 3
              ? "max-h-[min(22rem,55vh)] overflow-y-auto overscroll-contain pr-1"
              : undefined,
          )}
        >
          {offers.map((offer) => (
            <CompactOfferRow
              key={offer.id}
              offer={offer}
              selected={selectedCode === offer.code}
              disabled={applying}
              cartItems={cartItems}
              cartSubtotal={cartSubtotal}
              onApply={() => void onApply(offer.code)}
            />
          ))}
        </div>
        {applying ? (
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            Applying offer…
          </p>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}
