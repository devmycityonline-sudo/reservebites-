import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';

import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  invEmpty,
  invTable,
  invTableWrap,
  invTd,
  invTdNum,
  invTh,
  invThNum,
  invThead,
  invToolbar,
  inventoryTxTone,
} from '@/lib/inventoryUi';
import { getItems, getTransactions } from '@/services/inventoryApi';
import type { InventoryItem, StockTransaction, TransactionType } from '@/types/inventory';

const TX_TYPES: TransactionType[] = [
  'IN',
  'OUT',
  'WASTE',
  'ADJUST',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'REVERSAL',
];

/** History tab — sticky dense ledger with always-visible filters. */
export const StockHistoryPanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [itemFilter, setItemFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [txs, itemList] = await Promise.all([
        getTransactions(restaurantId, branchId, {
          inventory_item: itemFilter !== 'all' ? Number(itemFilter) : undefined,
          transaction_type: typeFilter !== 'all' ? typeFilter : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setTransactions(txs);
      setItems(itemList);
    } catch {
      setLoadError(true);
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, itemFilter, typeFilter, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  const clearFilters = () => {
    setItemFilter('all');
    setTypeFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div className="space-y-2">
      <div className={invToolbar}>
        <Select value={itemFilter} onValueChange={setItemFilter}>
          <SelectTrigger className="h-8 w-[160px] sm:w-[200px]">
            <SelectValue placeholder="Item" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All items</SelectItem>
            {items.map((item) => (
              <SelectItem key={item.id} value={String(item.id)}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-8 w-[130px]">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {TX_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          className="h-8 w-[140px]"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="From date"
        />
        <Input
          type="date"
          className="h-8 w-[140px]"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="To date"
        />
        <Button type="button" size="sm" variant="ghost" className="h-8" onClick={clearFilters}>
          Clear
        </Button>
      </div>

      {loading || loadError ? (
        <InventoryErrorState
          loading={loading}
          message="Failed to load transactions."
          onRetry={() => void load()}
        />
      ) : (
        <div className={invTableWrap}>
          <table className={invTable}>
            <thead className={invThead}>
              <tr>
                <th className={invTh}>Item</th>
                <th className={invTh}>Type</th>
                <th className={invThNum}>Qty</th>
                <th className={`${invTh} hidden md:table-cell`}>Notes</th>
                <th className={`${invTh} hidden lg:table-cell`}>By</th>
                <th className={invTh}>When</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className={invEmpty}>
                    No transactions match your filters.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80">
                    <td className={`${invTd} max-w-[200px] truncate font-medium`}>
                      {tx.inventory_item_name}
                    </td>
                    <td className={invTd}>
                      <StatusPill
                        label={tx.transaction_type}
                        tone={inventoryTxTone(tx.transaction_type)}
                      />
                    </td>
                    <td className={invTdNum}>{tx.quantity}</td>
                    <td
                      className={`${invTd} hidden max-w-[180px] truncate text-slate-600 md:table-cell`}
                      title={tx.supplier_name || tx.notes || undefined}
                    >
                      {tx.supplier_name || tx.notes || '—'}
                    </td>
                    <td className={`${invTd} hidden text-slate-600 lg:table-cell`}>
                      {tx.created_by_name || '—'}
                    </td>
                    <td className={`${invTd} whitespace-nowrap text-slate-500`}>
                      {format(new Date(tx.created_at), 'dd MMM yy, HH:mm')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default StockHistoryPanel;
