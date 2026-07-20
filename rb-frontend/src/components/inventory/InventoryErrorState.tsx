import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';

type Props = {
  message?: string;
  onRetry?: () => void;
  loading?: boolean;
};

/** Inline inventory error/retry chrome — keeps page headers visible. */
export default function InventoryErrorState({
  message = 'Something went wrong loading inventory.',
  onRetry,
  loading = false,
}: Props) {
  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-7 w-7 animate-spin text-[#FF5722]" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-red-100 bg-red-50/50 px-4 py-6 text-center">
      <p className="text-sm text-slate-700">{message}</p>
      {onRetry ? (
        <Button className="mt-3 bg-[#FF5722] hover:bg-[#E64A19]" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
