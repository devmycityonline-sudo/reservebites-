import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Layers,
  Percent,
  Sparkles,
  Tag,
  Truck,
  UtensilsCrossed,
  CircleCheck,
  CircleAlert,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dedupePublicOffers } from "@/lib/offerDedup";
import { isOfferMenuAvailable, type MenuCategoryItemsMap, type MenuItemAvailabilityMap } from "@/lib/offerMenuAvailability";
import type { Offer, OfferType } from "@/types/offer";
import type { CartItemAPI } from "@/types/customer";
import {
  formatOfferMinOrder,
  formatOfferServices,
  OFFER_TYPE_LABEL,
} from "@/types/offer";
import {
  buildCartEligibilityContext,
  checkOfferEligibility,
  formatOfferMechanicHeadline,
  formatOfferSavingsBadge,
  listOfferScopeNames,
  type OfferEligibilityResult,
} from "@/lib/offerEligibility";

const ACCENT = "#f05a28";

function OfferTypeIcon({ type, className }: { type: OfferType; className?: string }) {
  if (type === "FREE_DELIVERY") return <Truck className={className} />;
  if (type === "BOGO") return <Gift className={className} />;
  if (type === "FLAT" || type === "MIN_ORDER") return <Percent className={className} />;
  if (type === "CATEGORY") return <Layers className={className} />;
  if (type === "ITEM" || type === "COMBO") return <UtensilsCrossed className={className} />;
  return <Sparkles className={className} />;
}

function offerTypeIconTone(type: OfferType): string {
  if (type === "FREE_DELIVERY") return "bg-teal-50 text-teal-600";
  if (type === "BOGO") return "bg-orange-50 text-[#f05a28]";
  if (type === "FLAT" || type === "MIN_ORDER") return "bg-emerald-50 text-emerald-600";
  if (type === "CATEGORY") return "bg-blue-50 text-blue-600";
  if (type === "ITEM" || type === "COMBO") return "bg-purple-50 text-purple-600";
  return "bg-slate-100 text-slate-600";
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
  isMenuAvailable?: boolean;
};

const rowVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.32, ease: [0.22, 1, 0.36, 1] },
  }),
};

const ITEM_TAG_MAX = 3;

function UnavailableBadge() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
      Currently unavailable
    </span>
  );
}

function SavingsBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#d94f21] ring-1 ring-orange-100">
      {label}
    </span>
  );
}

function ItemTags({ names }: { names: string[] }) {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length === 0) return null;

  const visible = unique.slice(0, ITEM_TAG_MAX);
  const hidden = unique.length - visible.length;

  return (
    <div className="flex min-h-[22px] flex-wrap items-center gap-1.5">
      {visible.map((name) => (
        <span
          key={name}
          className="inline-flex max-w-full items-center truncate rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
          title={name}
        >
          {name}
        </span>
      ))}
      {hidden > 0 ? (
        <span className="text-[10px] font-medium text-muted-foreground">+{hidden} more</span>
      ) : null}
    </div>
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
  isMenuAvailable = true,
}: CustomerOfferCardProps) {
  const [copied, setCopied] = useState(false);
  const minOrder = formatOfferMinOrder(offer.minOrderValue);
  const serviceLabel = formatOfferServices(offer.serviceTypes);
  const isIneligible = showEligibility && eligibility != null && !eligibility.eligible;
  const isUnavailable = !isMenuAvailable;
  const interactionsDisabled = isUnavailable || isIneligible || selected;
  const mechanicHeadline = formatOfferMechanicHeadline(offer);
  const savingsBadge = formatOfferSavingsBadge(offer);
  const scopeNames = useMemo(() => listOfferScopeNames(offer), [offer]);
  const typeLabel = OFFER_TYPE_LABEL[offer.type] ?? offer.type;

  const copyCode = async () => {
    if (isUnavailable) return;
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
        whileHover={isUnavailable ? undefined : { scale: 1.02 }}
        whileTap={isUnavailable ? undefined : { scale: 0.98 }}
        onClick={() => void copyCode()}
        disabled={isUnavailable}
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-foreground shadow-sm",
          isUnavailable && "cursor-not-allowed opacity-55",
          className,
        )}
        title={isUnavailable ? "Currently unavailable on this menu" : `Copy ${offer.code}`}
      >
        <span className="truncate">{mechanicHeadline}</span>
        <span className="max-w-[8rem] truncate font-mono text-[10px] text-muted-foreground">{offer.code}</span>
      </motion.button>
    );
  }

  return (
    <motion.article
      custom={index}
      variants={rowVariants}
      initial="hidden"
      animate="visible"
      className={cn("group flex h-full min-w-0", className)}
    >
      <div
        className={cn(
          "flex h-full min-h-[220px] w-full min-w-0 flex-col rounded-2xl border shadow-sm transition-all duration-200",
          isUnavailable
            ? "border-slate-200 bg-slate-50 opacity-55"
            : cn(
                "border bg-white",
                "hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md",
                selected
                  ? "border-[#f05a28] ring-2 ring-[#f05a28]/20"
                  : isIneligible
                    ? "border-slate-200 bg-slate-50/80 opacity-90"
                    : "border-slate-200",
              ),
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col p-4">
          {/* Type badge + savings */}
          <div className="flex items-start gap-2.5">
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                offerTypeIconTone(offer.type),
              )}
            >
              <OfferTypeIcon type={offer.type} className="h-4 w-4" />
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {typeLabel}
              </span>
              {isUnavailable ? (
                <UnavailableBadge />
              ) : savingsBadge ? (
                <SavingsBadge label={savingsBadge} />
              ) : null}
              {selected ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                  Applied
                </span>
              ) : null}
            </div>
          </div>

          {/* Benefit headline */}
          <p className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-foreground">
            {mechanicHeadline}
          </p>

          {/* Applicable items */}
          <div className="mt-2 min-h-[22px] flex-1">
            <ItemTags names={scopeNames} />
          </div>

          {/* Service + min order */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
              {serviceLabel}
            </span>
            {minOrder ? (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500">
                {minOrder}
              </span>
            ) : null}
          </div>

          {showEligibility && eligibility ? (
            <p
              title={eligibility.message}
              className={cn(
                "mt-2 line-clamp-1 text-xs font-medium leading-snug",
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

          {/* Code + copy + apply */}
          <div className="mt-3 flex min-w-0 items-center gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => void copyCode()}
              disabled={isUnavailable}
              title={offer.code}
              className={cn(
                "flex min-w-0 flex-1 items-center rounded-lg border border-dashed px-2.5 py-1.5 text-left transition",
                isUnavailable
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                  : copied
                    ? "border-emerald-300 bg-emerald-50"
                    : "border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-white",
              )}
            >
              <span className="truncate font-mono text-xs font-semibold tracking-wide text-slate-800">
                {offer.code}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void copyCode()}
              disabled={isUnavailable}
              aria-label={`Copy code ${offer.code}`}
              className={cn(
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition",
                isUnavailable
                  ? "cursor-not-allowed bg-slate-100 text-slate-400"
                  : "hover:bg-slate-50",
                copied && !isUnavailable && "border-emerald-200 text-emerald-600",
              )}
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span key="ok" initial={{ scale: 0.6 }} animate={{ scale: 1 }} exit={{ scale: 0.6 }}>
                    <Check className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span key="copy" initial={{ opacity: 0.5 }} animate={{ opacity: 1 }} exit={{ opacity: 0.5 }}>
                    <Copy className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            {showApply && onApply ? (
              <Button
                type="button"
                size="sm"
                disabled={interactionsDisabled}
                className="h-8 w-[4.75rem] shrink-0 px-0 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ backgroundColor: ACCENT }}
                onClick={() => onApply(offer)}
              >
                {selected ? "Applied" : "Apply"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </motion.article>
  );
}

const GAP_PX = 12;
const ARROW_COL_PX = 36;

type RestaurantOffersCarouselProps = {
  offers: Offer[];
  selectedCode?: string;
  showApply?: boolean;
  onApply?: (offer: Offer) => void;
  eligibilityByOfferId?: Map<number, OfferEligibilityResult>;
  menuAvailabilityByOfferId?: Map<number, boolean>;
  showEligibility?: boolean;
  className?: string;
};

function getVisibleOfferCount(viewportWidth: number): number {
  if (viewportWidth >= 1280) return 3;
  if (viewportWidth >= 768) return 2;
  return 1;
}

function RestaurantOffersCarousel({
  offers,
  selectedCode,
  showApply,
  onApply,
  eligibilityByOfferId,
  menuAvailabilityByOfferId,
  showEligibility = false,
  className,
}: RestaurantOffersCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  const updateLayout = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const visible = getVisibleOfferCount(window.innerWidth);
    const gapTotal = (visible - 1) * GAP_PX;
    const nextWidth = Math.floor((el.clientWidth - gapTotal) / visible);
    setCardWidth(nextWidth > 0 ? nextWidth : 0);
    updateScrollButtons();
  }, [updateScrollButtons]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el || cardWidth <= 0) return;
    const visible = getVisibleOfferCount(window.innerWidth);
    const pageWidth = visible * cardWidth + (visible - 1) * GAP_PX;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const next = Math.min(max, Math.max(0, el.scrollLeft + direction * pageWidth));
    el.scrollTo({ left: next, behavior: "smooth" });
  };

  useEffect(() => {
    updateLayout();
    const el = scrollRef.current;
    if (!el) return;

    const onScroll = () => updateScrollButtons();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => updateLayout());
    ro.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [offers.length, updateLayout, updateScrollButtons]);

  if (offers.length === 0) return null;

  return (
    <div className={cn("flex w-full items-stretch gap-1.5 px-2 pb-3 pt-1 sm:gap-2 sm:px-3", className)}>
      <div className="flex w-9 shrink-0 items-center justify-center sm:w-9" style={{ width: ARROW_COL_PX }}>
        <button
          type="button"
          aria-label="Previous offers"
          tabIndex={canScrollLeft ? 0 : -1}
          onClick={() => scrollByPage(-1)}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:bg-gray-50",
            !canScrollLeft && "pointer-events-none invisible",
          )}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>

      <div className="min-w-0 flex-1 overflow-hidden">
        <div
          ref={scrollRef}
          className="w-full overflow-x-auto overflow-y-hidden scrollbar-hide [-webkit-overflow-scrolling:touch]"
        >
          <div className="flex w-max" style={{ gap: `${GAP_PX}px` }}>
            {offers.map((offer, index) => (
              <div
                key={offer.id}
                className="box-border shrink-0"
                style={cardWidth > 0 ? { width: `${cardWidth}px` } : { width: "min(280px, 85vw)" }}
              >
                <CustomerOfferCard
                  offer={offer}
                  index={index}
                  selected={selectedCode === offer.code}
                  showApply={showApply}
                  onApply={onApply}
                  showEligibility={showEligibility}
                  eligibility={eligibilityByOfferId?.get(offer.id) ?? null}
                  isMenuAvailable={menuAvailabilityByOfferId?.get(offer.id) ?? true}
                  className="h-full"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-center" style={{ width: ARROW_COL_PX }}>
        <button
          type="button"
          aria-label="Next offers"
          tabIndex={canScrollRight ? 0 : -1}
          onClick={() => scrollByPage(1)}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:bg-gray-50",
            !canScrollRight && "pointer-events-none invisible",
          )}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

function OfferCardSkeleton() {
  return (
    <div className="flex h-full min-h-[220px] flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2.5">
        <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100" />
        <div className="h-5 w-24 animate-pulse rounded-full bg-slate-100" />
        <div className="h-5 w-16 animate-pulse rounded-full bg-orange-50" />
      </div>
      <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-slate-100" />
      <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-slate-100" />
      <div className="mt-3 flex gap-1.5">
        <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" />
        <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
      </div>
      <div className="mt-auto flex gap-2 border-t border-slate-100 pt-3">
        <div className="h-8 flex-1 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-8 w-[4.75rem] animate-pulse rounded-lg bg-orange-100" />
      </div>
    </div>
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
  loading = false,
  showWhenEmpty = false,
  menuLoaded = false,
  itemAvailability,
  categoryItems,
  layout = "grid",
  seeAllTo,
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
  loading?: boolean;
  showWhenEmpty?: boolean;
  menuLoaded?: boolean;
  itemAvailability?: MenuItemAvailabilityMap;
  categoryItems?: MenuCategoryItemsMap;
  layout?: "grid" | "carousel";
  seeAllTo?: string;
}) {
  const availabilityMaps = useMemo(
    () => ({
      itemAvailability: itemAvailability ?? new Map<number, boolean>(),
      categoryItems: categoryItems ?? new Map<number, readonly number[]>(),
    }),
    [itemAvailability, categoryItems],
  );

  const displayOffers = useMemo(() => {
    const deduped = dedupePublicOffers(offers);
    if (!menuLoaded) return deduped;

    return [...deduped].sort((a, b) => {
      const aAvailable = isOfferMenuAvailable(
        a,
        availabilityMaps.itemAvailability,
        availabilityMaps.categoryItems,
        true,
      );
      const bAvailable = isOfferMenuAvailable(
        b,
        availabilityMaps.itemAvailability,
        availabilityMaps.categoryItems,
        true,
      );
      if (aAvailable === bAvailable) return 0;
      return aAvailable ? -1 : 1;
    });
  }, [offers, menuLoaded, availabilityMaps]);

  const menuAvailabilityByOfferId = useMemo(() => {
    return new Map(
      displayOffers.map((offer) => [
        offer.id,
        isOfferMenuAvailable(
          offer,
          availabilityMaps.itemAvailability,
          availabilityMaps.categoryItems,
          menuLoaded,
        ),
      ]),
    );
  }, [displayOffers, availabilityMaps, menuLoaded]);

  if (!loading && displayOffers.length === 0 && !showWhenEmpty) return null;

  const eligibilityByOfferId = (() => {
    if (!cartItems) return new Map<number, OfferEligibilityResult>();
    const cart = buildCartEligibilityContext(cartItems, cartSubtotal);
    return new Map(displayOffers.map((offer) => [offer.id, checkOfferEligibility(offer, cart)]));
  })();

  const offerCountLabel = `${displayOffers.length} offer${displayOffers.length === 1 ? "" : "s"}`;
  const defaultSubtitle = showApply
    ? `${offerCountLabel} — apply now or copy a code at checkout.`
    : `${offerCountLabel} — copy a code and apply it in your cart.`;

  const showSeeAll = Boolean(seeAllTo) && !loading && displayOffers.length > 1;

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
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">{title}</h3>
              {showSeeAll ? (
                <Link
                  to={seeAllTo!}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#f05a28] transition hover:text-[#d94f21]"
                >
                  See all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {loading ? "Loading offers…" : (subtitle ?? defaultSubtitle)}
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div
          className={cn(
            layout === "carousel"
              ? "flex gap-3 overflow-hidden p-3"
              : "grid auto-rows-fr grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3",
          )}
        >
          {[0, 1, 2].map((i) => (
            <OfferCardSkeleton key={i} />
          ))}
        </div>
      ) : displayOffers.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Tag className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">No offers right now</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            No active promo codes for this order type right now. Check back soon.
          </p>
        </div>
      ) : layout === "carousel" ? (
        <RestaurantOffersCarousel
          offers={displayOffers}
          selectedCode={selectedCode}
          showApply={showApply}
          onApply={onApply}
          showEligibility={Boolean(cartItems?.length)}
          eligibilityByOfferId={eligibilityByOfferId}
          menuAvailabilityByOfferId={menuAvailabilityByOfferId}
        />
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayOffers.map((offer, index) => (
            <CustomerOfferCard
              key={offer.id}
              offer={offer}
              index={index}
              selected={selectedCode === offer.code}
              showApply={showApply}
              onApply={onApply}
              showEligibility={Boolean(cartItems?.length)}
              eligibility={eligibilityByOfferId.get(offer.id) ?? null}
              isMenuAvailable={menuAvailabilityByOfferId.get(offer.id) ?? true}
            />
          ))}
        </div>
      )}
    </motion.section>
  );
}
