import { useMemo } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  Armchair,
  Clock,
  Sparkles,
  Users,
  UtensilsCrossed,
} from 'lucide-react';

import { POS_ORANGE } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { TakeawayOrder } from '@/types/order';
import type { Table } from '@/types/table';

type PosTableFloorProps = {
  tables: Table[];
  ordersByTable: Map<string, TakeawayOrder>;
  onSelectTable: (table: Table) => void;
  isLoading?: boolean;
};

type DisplayStatus = 'available' | 'occupied' | 'billing' | 'reserved' | 'cleaning' | 'inactive';

function tableDisplayStatus(table: Table, order?: TakeawayOrder): DisplayStatus {
  if (table.status === 'inactive') return 'inactive';
  if (table.status === 'cleaning') return 'cleaning';
  if (order && order.payment_status !== 'paid') {
    if (order.status === 'ready' || order.status === 'ready_for_pickup') return 'billing';
    if (['pending', 'accepted', 'confirmed', 'preparing'].includes(order.status)) return 'occupied';
  }
  if (table.status === 'occupied') return 'occupied';
  if (table.status === 'reserved') return 'reserved';
  return 'available';
}

const STATUS_CONFIG: Record<
  DisplayStatus,
  { label: string; dot: string; card: string; badge: string; hint: string }
> = {
  available: {
    label: 'Available',
    dot: 'bg-emerald-500',
    card: 'border-emerald-200/80 bg-white hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-100/50',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    hint: 'Tap to start order',
  },
  occupied: {
    label: 'Occupied',
    dot: 'bg-[#FF5722]',
    card: 'border-orange-200 bg-gradient-to-br from-white to-orange-50/80 hover:border-[#FF5722] hover:shadow-lg hover:shadow-orange-100',
    badge: 'bg-orange-50 text-[#FF5722] ring-orange-200',
    hint: 'Tap to resume',
  },
  billing: {
    label: 'Billing',
    dot: 'bg-amber-500',
    card: 'border-amber-300 bg-gradient-to-br from-amber-50 to-white ring-2 ring-amber-200/80 hover:shadow-lg',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
    hint: 'Ready to bill',
  },
  reserved: {
    label: 'Reserved',
    dot: 'bg-blue-500',
    card: 'border-blue-200 bg-white hover:border-blue-400 hover:shadow-md',
    badge: 'bg-blue-50 text-blue-700 ring-blue-200',
    hint: 'Reserved',
  },
  cleaning: {
    label: 'Cleaning',
    dot: 'bg-slate-400',
    card: 'border-slate-200 bg-slate-50 opacity-60',
    badge: 'bg-slate-100 text-slate-500 ring-slate-200',
    hint: 'Unavailable',
  },
  inactive: {
    label: 'Inactive',
    dot: 'bg-slate-300',
    card: 'border-slate-100 bg-slate-50 opacity-40 pointer-events-none',
    badge: 'bg-slate-100 text-slate-400 ring-slate-100',
    hint: 'Inactive',
  },
};

const PosTableFloor = ({ tables, ordersByTable, onSelectTable, isLoading }: PosTableFloorProps) => {
  const stats = useMemo(() => {
    const counts = {
      available: 0,
      occupied: 0,
      billing: 0,
      reserved: 0,
      total: tables.length,
    };
    tables.forEach((table) => {
      const order = ordersByTable.get(table.table_number);
      const status = tableDisplayStatus(table, order);
      if (status === 'available') counts.available += 1;
      else if (status === 'occupied') counts.occupied += 1;
      else if (status === 'billing') counts.billing += 1;
      else if (status === 'reserved') counts.reserved += 1;
    });
    return counts;
  }, [tables, ordersByTable]);

  if (isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-gradient-to-b from-white to-orange-50/30">
        <div
          className="h-12 w-12 animate-spin rounded-full border-4 border-orange-100 border-t-[#FF5722]"
        />
        <p className="text-sm font-medium text-slate-600">Loading floor plan…</p>
      </div>
    );
  }

  if (tables.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-white to-orange-50/40 p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5722]">
          <UtensilsCrossed className="h-8 w-8" />
        </div>
        <p className="text-lg font-semibold text-slate-800">No tables yet</p>
        <p className="max-w-sm text-sm text-slate-500">
          Add tables from branch settings to start taking dine-in orders.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-white via-white to-orange-50/25">
      {/* Hero header */}
      <div className="shrink-0 border-b border-orange-100/80 bg-white/90 px-4 py-4 backdrop-blur-sm sm:px-8 sm:py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#FF5722]">
              <Sparkles className="h-3.5 w-3.5" />
              Dine In
            </p>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Select a table
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose an available table to start, or tap occupied to resume an order.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['available', stats.available, 'Available'],
                ['occupied', stats.occupied, 'Occupied'],
                ['billing', stats.billing, 'Billing'],
                ['reserved', stats.reserved, 'Reserved'],
              ] as const
            ).map(([key, count, label]) => (
              <div
                key={key}
                className="flex min-w-[88px] flex-col items-center rounded-xl border border-orange-100 bg-white px-4 py-2.5 shadow-sm"
              >
                <span className="text-2xl font-bold text-slate-900">{count}</span>
                <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_CONFIG[key].dot)} />
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="shrink-0 border-b border-orange-50 bg-orange-50/40 px-5 py-2 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-4 text-xs text-slate-600">
          {(['available', 'occupied', 'billing', 'reserved', 'cleaning'] as DisplayStatus[]).map(
            (key) => (
              <span key={key} className="flex items-center gap-1.5">
                <span className={cn('h-2 w-2 rounded-full', STATUS_CONFIG[key].dot)} />
                {STATUS_CONFIG[key].label}
              </span>
            ),
          )}
        </div>
      </div>

      {/* Table grid */}
      <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-8 sm:py-6">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {tables.map((table) => {
            const order = ordersByTable.get(table.table_number);
            const status = tableDisplayStatus(table, order);
            const config = STATUS_CONFIG[status];
            const disabled = status === 'inactive' || status === 'cleaning';
            const isAvailable = status === 'available';

            return (
              <button
                key={table.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectTable(table)}
                className={cn(
                  'group relative flex min-h-[112px] flex-col rounded-2xl border-2 p-3 text-left transition-all duration-200 sm:min-h-[130px] sm:p-4',
                  config.card,
                  isAvailable && 'hover:-translate-y-0.5',
                )}
              >
                {isAvailable ? (
                  <span
                    className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100"
                    style={{ backgroundColor: POS_ORANGE }}
                  >
                    <Armchair className="h-3.5 w-3.5" />
                  </span>
                ) : null}

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold text-slate-900">{table.table_number}</p>
                    {table.zone ? (
                      <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                        {table.zone}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ring-1',
                      config.badge,
                    )}
                  >
                    {config.label}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
                  <span className="flex items-center gap-1 rounded-lg bg-white/80 px-2 py-1 shadow-sm">
                    <Users className="h-3.5 w-3.5 text-[#FF5722]" />
                    <span className="font-semibold">{table.guest_count || table.capacity}</span>
                    <span className="text-slate-400">seats</span>
                  </span>
                </div>

                {order ? (
                  <div className="mt-auto space-y-0.5 pt-2">
                    <p className="text-sm font-bold" style={{ color: POS_ORANGE }}>
                      ₹{Number(order.total_amount).toLocaleString('en-IN')}
                    </p>
                    <p className="flex items-center gap-1 text-[10px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                    </p>
                  </div>
                ) : (
                  <p className="mt-auto pt-2 text-[10px] font-medium text-slate-400 group-hover:text-[#FF5722]">
                    {config.hint}
                  </p>
                )}

                {table.waiter_name && !order ? (
                  <p className="mt-1 truncate text-[10px] text-slate-400">{table.waiter_name}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default PosTableFloor;
