import { Armchair, Loader2 } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isPosTableTransferTarget, resolvePosTableOrder } from '@/lib/posTableStatus';
import { POS_ORANGE } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { TakeawayOrder } from '@/types/order';
import type { Table } from '@/types/table';

type PosTransferTableModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tables: Table[];
  ordersByTable: Map<string, TakeawayOrder>;
  currentTableId: number | null;
  isSubmitting?: boolean;
  onSelectTable: (table: Table) => void;
};

const PosTransferTableModal = ({
  open,
  onOpenChange,
  tables,
  ordersByTable,
  currentTableId,
  isSubmitting,
  onSelectTable,
}: PosTransferTableModalProps) => {
  const availableTables = tables.filter((table) =>
    isPosTableTransferTarget(table, resolvePosTableOrder(table, ordersByTable), currentTableId),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Transfer table</DialogTitle>
          <DialogDescription>
            Select an available table. The order, bill, and any discount will move with the guests.
          </DialogDescription>
        </DialogHeader>

        {isSubmitting ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-[#FF5722]" />
            Moving order…
          </div>
        ) : availableTables.length === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
            No available tables right now. Free up a table before transferring.
          </p>
        ) : (
          <div className="max-h-[50vh] overflow-auto pr-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {availableTables.map((table) => (
                <button
                  key={table.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onSelectTable(table)}
                  className={cn(
                    'group flex min-h-[88px] flex-col rounded-xl border-2 border-emerald-200 bg-white p-3 text-left transition-all hover:border-emerald-400 hover:shadow-md',
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <p className="text-lg font-bold text-slate-900">{table.table_number}</p>
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white opacity-0 transition-opacity group-hover:opacity-100"
                      style={{ backgroundColor: POS_ORANGE }}
                    >
                      <Armchair className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  {table.zone ? (
                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                      {table.zone}
                    </p>
                  ) : null}
                  <p className="mt-auto pt-2 text-[11px] font-semibold text-emerald-700">
                    {table.capacity} seats
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PosTransferTableModal;
