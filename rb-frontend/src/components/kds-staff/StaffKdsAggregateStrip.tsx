import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { KdsAggregateTile } from '@/lib/branchKdsWebSocket';

const CHANNEL_LABELS: Record<string, string> = {
  dine_in: 'dine-in',
  takeaway: 'takeaway',
  delivery: 'delivery',
  drive_through: 'drive-through',
};

function formatChannelBreakdown(breakdown: Record<string, number>): string {
  return Object.entries(breakdown)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${count} ${CHANNEL_LABELS[key] ?? key}`)
    .join(' · ');
}

type StaffKdsAggregateStripProps = {
  tiles: KdsAggregateTile[];
  readOnly?: boolean;
  busyBatchId?: number | null;
  onStartPrep?: (batchId: number) => void;
  onMarkReady?: (batchId: number) => void;
};

const batchStatusLabel = (status: KdsAggregateTile["status"]) => {
  switch (status) {
    case "open":
      return "Queued";
    case "preparing":
      return "Preparing";
    case "ready":
      return "Ready";
    default:
      return status;
  }
};

const StaffKdsAggregateStrip = ({
  tiles,
  readOnly = false,
  busyBatchId = null,
  onStartPrep,
  onMarkReady,
}: StaffKdsAggregateStripProps) => {
  if (tiles.length === 0) return null;

  return (
    <section className="shrink-0 overflow-hidden rounded-xl border border-orange-200/80 bg-gradient-to-r from-orange-50/90 via-white to-slate-50 shadow-sm">
      <header className="border-b border-orange-100/70 px-3 py-1.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[#f05a28]">
          {readOnly ? "Batch prep — live monitor" : "Batch prep — cook together"}
        </p>
      </header>
      <div className="flex gap-2 overflow-x-auto p-2">
        {tiles.map((tile) => {
          const isBusy = busyBatchId === tile.batch_id;
          const channels = formatChannelBreakdown(tile.channel_breakdown);
          const isOpen = tile.status === 'open';
          const isPreparing = tile.status === 'preparing';

          return (
            <article
              key={tile.batch_id}
              className={cn(
                'flex min-w-[200px] max-w-[280px] shrink-0 flex-col rounded-lg border bg-white p-2.5 shadow-sm',
                isPreparing && 'border-amber-300 bg-amber-50/30',
                isOpen && tile.quantity > 0 && 'border-[#f05a28]/40',
              )}
            >
              <p className="min-w-0 truncate text-sm font-bold text-slate-900">
                <span className="text-[#f05a28]">{tile.quantity}×</span> {tile.display_name}
                {channels ? (
                  <span className="ml-1.5 text-[10px] font-medium text-slate-500">— {channels}</span>
                ) : null}
                {tile.special_instructions ? (
                  <span
                    className="ml-1 text-[10px] italic text-slate-400"
                    title={tile.special_instructions}
                  >
                    · {tile.special_instructions}
                  </span>
                ) : null}
              </p>
              <div className="mt-1.5 shrink-0">
                {readOnly ? (
                  <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {batchStatusLabel(tile.status)}
                  </p>
                ) : isOpen ? (
                  <Button
                    size="sm"
                    className="h-7 w-full rounded-md bg-[#f05a28] text-xs font-semibold text-white hover:bg-[#d94f21]"
                    disabled={isBusy}
                    onClick={() => onStartPrep?.(tile.batch_id)}
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Start Prep'}
                  </Button>
                ) : isPreparing ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 w-full rounded-md border-green-300 bg-green-50 text-xs font-semibold text-green-700 hover:bg-green-100"
                    disabled={isBusy}
                    onClick={() => onMarkReady?.(tile.batch_id)}
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Mark Ready'}
                  </Button>
                ) : (
                  <p className="text-center text-[10px] font-medium uppercase text-slate-400">{tile.status}</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default StaffKdsAggregateStrip;
