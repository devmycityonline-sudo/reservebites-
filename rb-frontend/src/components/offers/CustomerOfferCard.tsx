import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Gift, Percent, Sparkles, Tag, Truck, CircleCheck, CircleAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { OfferScopeSummary, META_CHIP_MAX_VISIBLE } from "@/components/offers/OfferScopeSummary";
import { cn } from "@/lib/utils";
import type { Offer, OfferType } from "@/types/offer";
import type { CartItemAPI } from "@/types/customer";
import {
  formatOfferMinOrder,
  formatOfferServices,
} from "@/types/offer";
import {
  buildCartEligibilityContext,
  checkOfferEligibility,
  formatOfferMechanicHeadline,
  formatOfferSavingsBadge,
  formatOfferScopeFallbackText,
  offerShowsScopeSummary,
  type OfferEligibilityResult,
} from "@/lib/offerEligibility";

function OfferTypeIcon({ type, className }: { type: OfferType; className?: string }) {
  if (type === "FREE_DELIVERY") return <Truck className={className} />;
  if (type === "BOGO") return <Gift className={className} />;
  if (type === "FLAT" || type === "MIN_ORDER") return <Percent className={className} />;
  return <Sparkles className={className} />;
}

function shouldShowOfferDescription(offer: Offer): boolean {
  const desc = offer.description?.trim();
  if (!desc) return false;
  const discount = (offer.discountLabel ?? "").trim().toLowerCase();
  if (desc.toLowerCase() === discount) return false;
  // Scoped offers already explain the mechanic in OfferScopeSummary.
  if (offer.type === "BOGO" || offer.type === "ITEM" || offer.type === "CATEGORY" || offer.type === "COMBO") {
    return false;
  }
  return true;
}

type CustomerOfferCardProps = {
  offer: Offer;
  selected?: boolean;
  compact?: boolean;
  showApply?: boolean;
  onApply?: (offer: Offer) => void;
  className?: string;
  index?: number;
  eligibility?: OfferEligibilityResult | null;
  showEligibility?: boolean;
};

const rowVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.32, ease: [0.22, 1, 0.36, 1] },
  }),
};

const CARD_HEIGHT_CLASS = "h-[288px]";

function MetaChipsRow({
  chips,
}: {
  chips: { key: string; label: string; className?: string }[];
}) {
  const visible = chips.slice(0, META_CHIP_MAX_VISIBLE);
  const hidden = chips.slice(META_CHIP_MAX_VISIBLE);
  const hiddenLabel = hidden.map((c) => c.label).join(", ");

  return (
    <div
      className="flex h-[22px] shrink-0 flex-nowrap items-center gap-1.5 overflow-hidden"
      title={hidden.length > 0 ? hiddenLabel : undefined}
    >
      {visible.map((chip) => (
        <span
          key={chip.key}
          className={cn(
            "inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600",
            chip.className,
          )}
        >
          {chip.label}
        </span>
      ))}
      {hidden.length > 0 ? (
        <span className="inline-flex shrink-0 items-center text-[10px] font-medium text-muted-foreground">
          +{hidden.length} more
        </span>
      ) : null}
    </div>
  );
}

function SavingsBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 ring-1 ring-red-100">
      {label}
    </span>
  );
}

export function CustomerOfferCard({
  offer,
  selected = false,
  compact = false,
  showApply = false,
  onApply,
  className,
  index = 0,
  eligibility = null,
  showEligibility = false,
}: CustomerOfferCardProps) {
  const [copied, setCopied] = useState(false);
  const minOrder = formatOfferMinOrder(offer.minOrderValue);
  const serviceLabel = formatOfferServices(offer.serviceTypes);
  const isIneligible = showEligibility && eligibility != null && !eligibility.eligible;
  const cardTitle = offer.title?.trim() || null;
  const showDescription = shouldShowOfferDescription(offer);
  const mechanicHeadline = formatOfferMechanicHeadline(offer);
  const savingsBadge = formatOfferSavingsBadge(offer);
  const showScopeSummary = offerShowsScopeSummary(offer);
  const scopeFallback =
    !showDescription && !showScopeSummary ? formatOfferScopeFallbackText(offer) : null;

  const metaChips: { key: string; label: string; className?: string }[] = [
    { key: "service", label: serviceLabel },
  ];
  if (minOrder) metaChips.push({ key: "min-order", label: minOrder });
  if (selected) {
    metaChips.push({
      key: "applied",
      label: "Applied",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    });
  }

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

  if (compact) {
    return (
      <motion.button
        type="button"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => void copyCode()}
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-foreground shadow-sm",
          className,
        )}
        title={`Copy ${offer.code}`}
      >
        <span className="truncate">{mechanicHeadline}</span>
        <span className="font-mono text-[10px] text-muted-foreground">{offer.code}</span>
      </motion.button>
    );
  }

  return (
    <motion.article
      custom={index}
      variants={rowVariants}
      initial="hidden"
      animate="visible"
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={cn("group relative w-full min-w-0", CARD_HEIGHT_CLASS, className)}
    >
      <div
        className={cn(
          "relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-300 hover:shadow-md",
          selected
            ? "border-[#f05a28] ring-2 ring-[#f05a28]/20"
            : isIneligible
              ? "border-slate-200 bg-slate-50/80 opacity-90"
              : "border-slate-200 hover:border-slate-300",
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
          {/* Icon + title + savings badge */}
          <div className="shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-600">
                <OfferTypeIcon type={offer.type} className="h-4 w-4" />
              </div>

              {cardTitle ? (
                <h4 className="min-w-0 flex-1 shrink-0 whitespace-nowrap text-sm font-semibold leading-snug text-foreground">
                  {cardTitle}
                </h4>
              ) : (
                <div className="min-w-0 flex-1" />
              )}

              {savingsBadge ? <SavingsBadge label={savingsBadge} /> : null}
            </div>

            <p className="mt-2 line-clamp-1 text-base font-medium leading-snug text-foreground">
              {mechanicHeadline}
            </p>
          </div>

          {/* Middle: clamped scope + eligibility */}
          <div className="mt-3 min-h-0 shrink-0 overflow-hidden">
            {showDescription ? (
              <p
                title={offer.description}
                className="line-clamp-1 shrink-0 text-sm leading-snug text-muted-foreground"
              >
                {offer.description}
              </p>
            ) : null}

            {showScopeSummary ? (
              <OfferScopeSummary
                offer={offer}
                className="shrink-0"
                clampScopeLines={2}
                maxVisibleChips={2}
                chipExpandable={false}
              />
            ) : scopeFallback ? (
              <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">{scopeFallback}</p>
            ) : null}

            {showEligibility && eligibility ? (
              <p
                title={eligibility.message}
                className={cn(
                  "line-clamp-1 h-[18px] shrink-0 text-xs font-medium leading-snug",
                  eligibility.eligible ? "text-emerald-700" : "text-muted-foreground",
                )}
              >
                <span className="inline-flex items-center gap-1">
                  {eligibility.eligible ? (
                    <CircleCheck className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {eligibility.message}
                </span>
              </p>
            ) : null}
          </div>

          <div className="mt-auto shrink-0">
            <MetaChipsRow chips={metaChips} />

            {/* Code + Apply — pinned to bottom */}
            <div className="mt-3 flex shrink-0 flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <motion.button
              type="button"
              onClick={() => void copyCode()}
              whileTap={{ scale: 0.97 }}
              className={cn(
                "inline-flex w-fit max-w-full items-center gap-2 rounded-md border border-dashed px-3 py-2 font-mono transition",
                copied
                  ? "border-emerald-300 bg-emerald-50"
                  : "border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50",
              )}
            >
              <span className="whitespace-nowrap font-mono text-xs font-semibold tracking-wide text-slate-800">
                {offer.code}
              </span>
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="shrink-0 text-emerald-600"
                  >
                    <Check className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="shrink-0 text-slate-400"
                  >
                    <Copy className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {showApply && onApply ? (
              <Button
                type="button"
                size="sm"
                disabled={isIneligible || selected}
                className="h-8 shrink-0 bg-[#f05a28] px-4 text-xs font-semibold text-white hover:bg-[#d94f21] disabled:opacity-70 sm:min-w-[5.5rem]"
                onClick={() => onApply(offer)}
              >
                {selected ? "Applied" : "Apply"}
              </Button>
            ) : null}
          </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

export function CustomerOffersSection({
  offers,
  title,
  subtitle,
  selectedCode,
  showApply,
  onApply,
  className,
  cartItems,
  cartSubtotal = 0,
}: {
  offers: Offer[];
  title: string;
  subtitle?: string;
  selectedCode?: string;
  showApply?: boolean;
  onApply?: (offer: Offer) => void;
  className?: string;
  cartItems?: CartItemAPI[];
  cartSubtotal?: number;
}) {
  if (offers.length === 0) return null;

  const eligibilityByOfferId = (() => {
    if (!cartItems) return new Map<number, OfferEligibilityResult>();
    const cart = buildCartEligibilityContext(cartItems, cartSubtotal);
    return new Map(offers.map((offer) => [offer.id, checkOfferEligibility(offer, cart)]));
  })();

  const defaultSubtitle = showApply
    ? `${offers.length} offer${offers.length === 1 ? "" : "s"} — apply now or copy a code at checkout.`
    : `${offers.length} offer${offers.length === 1 ? "" : "s"} — copy a code and apply it in your cart.`;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn("overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm", className)}
    >
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Tag className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {subtitle ?? defaultSubtitle}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-3 p-3 md:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3">
        {offers.map((offer, index) => (
          <CustomerOfferCard
            key={offer.id}
            offer={offer}
            index={index}
            selected={selectedCode === offer.code}
            showApply={showApply}
            onApply={onApply}
            showEligibility={Boolean(cartItems?.length)}
            eligibility={eligibilityByOfferId.get(offer.id) ?? null}
          />
        ))}
      </div>
    </motion.section>
  );
}
