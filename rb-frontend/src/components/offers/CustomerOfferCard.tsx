import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Percent, Tag, CircleCheck, CircleAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { OfferScopeSummary } from "@/components/offers/OfferScopeSummary";
import { cn } from "@/lib/utils";
import type { OfferEligibilityResult } from "@/lib/offerEligibility";
import type { CartItemAPI } from "@/types/customer";
import type { Offer } from "@/types/offer";
import {
  formatOfferMinOrder,
  formatOfferServices,
} from "@/types/offer";
import {
  buildCartEligibilityContext,
  checkOfferEligibility,
  type OfferEligibilityResult,
} from "@/lib/offerEligibility";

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
  const isAllServices = !offer.serviceTypes?.length;
  const isIneligible = showEligibility && eligibility != null && !eligibility.eligible;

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
          "inline-flex max-w-full items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800 transition hover:border-orange-300 hover:bg-orange-100",
          className,
        )}
        title={`Copy ${offer.code}`}
      >
        <Percent className="h-3 w-3 shrink-0 text-[#f05a28]" />
        <span className="truncate">{offer.discountLabel}</span>
        <span className="font-mono text-[10px] text-[#f05a28]">{offer.code}</span>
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
      className={cn("group relative w-full", className)}
    >
      <div
        className={cn(
          "offer-row-highlight relative overflow-hidden rounded-xl border bg-white transition-all duration-300",
          selected
            ? "border-[#f05a28] bg-orange-50/30 shadow-md"
            : isIneligible
              ? "border-slate-200 bg-slate-50/80 opacity-90"
              : "border-orange-200/80 hover:border-orange-300 hover:shadow-md",
        )}
      >
        <div className="offer-accent-bar absolute bottom-0 left-0 top-0 w-1 bg-gradient-to-b from-[#f05a28] to-[#ff9f5a]" />

        <div className="grid gap-3 p-3 pl-4 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-4 sm:p-3.5">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: index * 0.05 + 0.08, type: "spring", stiffness: 300 }}
            className="offer-badge-shimmer flex h-11 w-[4.25rem] shrink-0 items-center justify-center rounded-lg px-1 text-center text-[10px] font-black leading-tight text-white shadow-sm"
          >
            <span className="line-clamp-2">{offer.discountLabel}</span>
          </motion.div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h4 className="text-sm font-semibold text-gray-900">{offer.title || offer.discountLabel}</h4>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                Live
              </span>
            </div>

            {offer.description?.trim() ? (
              <p className="mt-1 text-xs leading-relaxed text-gray-600 line-clamp-2">{offer.description}</p>
            ) : null}

            <OfferScopeSummary offer={offer} className="mt-2" />

            {showEligibility && eligibility ? (
              <p
                className={cn(
                  "mt-2 flex items-center gap-1.5 text-[11px] font-medium",
                  eligibility.eligible ? "text-emerald-700" : "text-slate-500",
                )}
              >
                {eligibility.eligible ? (
                  <CircleCheck className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                )}
                {eligibility.message}
              </p>
            ) : null}

            <div className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  isAllServices ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700",
                )}
              >
                {serviceLabel}
              </span>
              {minOrder ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  {minOrder}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:justify-end">
            <motion.button
              type="button"
              onClick={() => void copyCode()}
              whileTap={{ scale: 0.97 }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 transition sm:w-auto sm:min-w-[10.5rem]",
                copied
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-orange-100 bg-orange-50/60 hover:border-orange-200 hover:bg-orange-50",
              )}
            >
              <span className="font-mono text-xs font-bold tracking-wide text-[#f05a28]">{offer.code}</span>
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="text-emerald-600"
                  >
                    <Check className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-orange-400"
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
                className="h-9 shrink-0 rounded-lg bg-[#f05a28] px-3 text-xs font-bold text-white hover:bg-[#d94f21] disabled:opacity-50"
                disabled={isIneligible}
                onClick={() => onApply(offer)}
              >
                Apply
              </Button>
            ) : null}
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

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn("overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm", className)}
    >
      <div className="border-b border-slate-100 bg-gradient-to-r from-orange-50/80 via-white to-white px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f05a28] text-white shadow-sm">
              <Tag className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-gray-900">{title}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
                {subtitle ?? "Tap code to copy · applies at checkout"}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#f05a28] shadow-sm ring-1 ring-orange-100">
            {offers.length}
          </span>
        </div>
      </div>

      <div className="space-y-2 p-3">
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
