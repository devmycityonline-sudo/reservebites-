import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { premiumListingApi } from '@/services/premiumListingApi';

type Props = {
  restaurantId: number;
};

function formatBoostUntil(value: string | null | undefined) {
  if (!value) return null;
  try {
    return format(new Date(value), 'd MMM yyyy');
  } catch {
    return null;
  }
}

const PremiumListingSection = ({ restaurantId }: Props) => {
  const queryClient = useQueryClient();
  const statusQuery = useQuery({
    queryKey: ['premium-listing', restaurantId],
    queryFn: () => premiumListingApi.getStatus(restaurantId),
    enabled: restaurantId > 0,
  });

  const requestMutation = useMutation({
    mutationFn: () => premiumListingApi.requestPremium(restaurantId),
    onSuccess: (data) => {
      queryClient.setQueryData(['premium-listing', restaurantId], data);
      toast.success(
        data.is_active
          ? 'Premium Listing is now active on your restaurant profile.'
          : 'Premium Listing reserved — it will activate when your restaurant goes live.',
      );
    },
    onError: () => {
      toast.error('Could not update Premium Listing. Please try again.');
    },
  });

  const status = statusQuery.data;
  const boostUntil = formatBoostUntil(status?.boost_until);

  return (
    <section className="rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50/70 to-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600" aria-hidden />
            <h2 className="text-sm font-bold text-slate-900">Premium Listing</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Boost visibility with a Featured badge and higher placement in customer search results.
          </p>
        </div>
        {statusQuery.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
        ) : status?.is_active ? (
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            Active{boostUntil ? ` until ${boostUntil}` : ''}
          </span>
        ) : status?.is_requested ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
            Reserved — activates on approval
          </span>
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            Not active
          </span>
        )}
      </div>

      {!statusQuery.isLoading && !status?.is_active && !status?.is_requested ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="rounded-lg"
            disabled={requestMutation.isPending}
            onClick={() => requestMutation.mutate()}
          >
            {requestMutation.isPending ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Saving…
              </>
            ) : (
              'Enable Premium Listing'
            )}
          </Button>
          <p className="text-[11px] text-slate-500">
            Includes {status?.duration_days ?? 30} days of boosted visibility.
          </p>
        </div>
      ) : null}
    </section>
  );
};

export default PremiumListingSection;
