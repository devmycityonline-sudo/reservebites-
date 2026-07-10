import { useState } from 'react';

import { cn } from '@/lib/utils';
import { formatOfferScopeText, listOfferScopeNames } from '@/lib/offerEligibility';
import type { Offer } from '@/types/offer';

type OfferScopeSummaryProps = {
  offer: Offer;
  className?: string;
  compact?: boolean;
};

export function OfferScopeSummary({ offer, className, compact = false }: OfferScopeSummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const scopeText = formatOfferScopeText(offer);
  const names = listOfferScopeNames(offer);
  const showExpand = names.length > 2;
  const visibleNames = expanded ? names : names.slice(0, 2);

  if (offer.type === 'FLAT' || offer.type === 'MIN_ORDER' || offer.type === 'FREE_DELIVERY') {
    return null;
  }

  return (
    <div className={cn('space-y-1', className)}>
      <p
        className={cn(
          'text-xs leading-relaxed text-gray-600',
          compact && 'text-[10px] text-muted-foreground',
        )}
      >
        {scopeText}
      </p>
      {names.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          {visibleNames.map((name) => (
            <span
              key={name}
              className={cn(
                'rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600',
                compact && 'bg-muted text-muted-foreground',
              )}
            >
              {name}
            </span>
          ))}
          {showExpand ? (
            <button
              type="button"
              className="text-[10px] font-semibold text-[#f05a28] hover:underline"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? 'Show less' : `+${names.length - 2} more`}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
