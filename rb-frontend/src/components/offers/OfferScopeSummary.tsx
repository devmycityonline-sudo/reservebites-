import { useState } from 'react';

import { cn } from '@/lib/utils';
import { formatOfferScopeText, listOfferScopeNames } from '@/lib/offerEligibility';
import type { Offer } from '@/types/offer';

const DEFAULT_MAX_VISIBLE_CHIPS = 2;
const META_CHIP_MAX_VISIBLE = 2;

type OfferScopeSummaryProps = {
  offer: Offer;
  className?: string;
  compact?: boolean;
  /** When set, scope text is line-clamped and full text is available via native title tooltip. */
  clampScopeLines?: number;
  /** Max item chips shown before "+N more". Defaults to 2. */
  maxVisibleChips?: number;
  /** When false, "+N more" shows a tooltip instead of expanding inline (keeps card height fixed). */
  chipExpandable?: boolean;
};

export function OfferScopeSummary({
  offer,
  className,
  compact = false,
  clampScopeLines,
  maxVisibleChips = DEFAULT_MAX_VISIBLE_CHIPS,
  chipExpandable = true,
}: OfferScopeSummaryProps) {
  const [chipsExpanded, setChipsExpanded] = useState(false);
  const scopeText = formatOfferScopeText(offer);
  // Same Set-based dedupe as CustomerOfferCard ItemTags (buy/get overlap).
  const names = [...new Set(listOfferScopeNames(offer).filter(Boolean))];
  const effectiveMax = chipExpandable && chipsExpanded ? names.length : maxVisibleChips;
  const visibleNames = names.slice(0, effectiveMax);
  const hiddenChipCount = Math.max(0, names.length - maxVisibleChips);
  const hiddenNames = names.slice(maxVisibleChips);
  const hiddenNamesLabel = hiddenNames.join(', ');

  if (offer.type === 'FLAT' || offer.type === 'MIN_ORDER' || offer.type === 'FREE_DELIVERY') {
    return null;
  }

  const scopeClampClass =
    clampScopeLines === 2
      ? 'line-clamp-2 max-h-10 overflow-hidden leading-5 [display:-webkit-box] [-webkit-box-orient:vertical]'
      : clampScopeLines === 1
        ? 'line-clamp-1 max-h-5 overflow-hidden leading-5 [display:-webkit-box] [-webkit-box-orient:vertical]'
        : undefined;

  const scopeBlockHeightClass = clampScopeLines === 2 ? 'h-[4.25rem]' : undefined;

  return (
    <div className={cn('w-full min-w-0 overflow-hidden', scopeBlockHeightClass, className)}>
      <p
        title={clampScopeLines ? scopeText : undefined}
        className={cn(
          'text-sm text-muted-foreground',
          compact && 'text-xs text-muted-foreground',
          scopeClampClass,
        )}
      >
        {scopeText}
      </p>
      {names.length > 0 ? (
        <div
          className={cn(
            'mt-1.5 flex h-[22px] flex-nowrap items-center gap-1.5 overflow-hidden',
            compact && 'h-auto flex-wrap',
            chipExpandable && chipsExpanded && 'h-auto flex-wrap',
          )}
          title={hiddenChipCount > 0 && !chipExpandable ? hiddenNamesLabel : undefined}
        >
          {visibleNames.map((name) => (
            <span
              key={name}
              className={cn(
                'inline-flex max-w-[45%] shrink-0 items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium leading-tight text-slate-600',
                compact && 'max-w-full text-muted-foreground',
              )}
            >
              <span className="truncate">{name}</span>
            </span>
          ))}
          {hiddenChipCount > 0 ? (
            chipExpandable ? (
              <button
                type="button"
                title={hiddenNamesLabel}
                className="inline-flex shrink-0 items-center text-[10px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                onClick={() => setChipsExpanded((prev) => !prev)}
              >
                {chipsExpanded ? 'Show less' : `+${hiddenChipCount} more`}
              </button>
            ) : (
              <span
                className="inline-flex shrink-0 items-center text-[10px] font-medium text-muted-foreground"
                title={hiddenNamesLabel}
              >
                +{hiddenChipCount} more
              </span>
            )
          ) : null}
        </div>
      ) : (
        <div className="mt-1.5 h-[22px] shrink-0" aria-hidden />
      )}
    </div>
  );
}

export { META_CHIP_MAX_VISIBLE };
