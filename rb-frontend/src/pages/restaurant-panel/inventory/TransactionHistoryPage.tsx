import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBranchContext } from '@/hooks/useBranchContext';
import { getItems, getTransactions } from '@/services/inventoryApi';
import type { InventoryItem, StockTransaction, TransactionType } from '@/types/inventory';

const TX_TYPES: TransactionType[] = ['IN', 'OUT', 'WASTE', 'ADJUST', 'TRANSFER_IN', 'TRANSFER_OUT', 'REVERSAL'];

const txTone = (type: TransactionType) => {
  if (type === 'IN') return 'green';
  if (type === 'WASTE') return 'red';
  if (type === 'ADJUST') return 'amber';
  return 'gray';
};

const TransactionHistoryPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [itemFilter, setItemFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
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
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, itemFilter, typeFilter, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <InventoryBranchGate moduleLabel="transaction history">
      <OwnerPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Stock transactions</h1>
          <p className="text-sm text-slate-500">Full audit log of stock movements</p>
        </div>

        <div className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:grid-cols-4">
          <div>
            <Label>Item</Label>
            <Select value={itemFilter} onValueChange={setItemFilter}>
              <SelectTrigger>
                <SelectValue />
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
          </div>
          <div>
            <Label>Type</Label>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                {TX_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="date-from">From</Label>
            <Input id="date-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="date-to">To</Label>
            <Input id="date-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-slate-600">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Supplier / Notes</th>
                  <th className="px-4 py-3">Created by</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No transactions match your filters.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx.id} className="border-b border-slate-50">
                      <td className="px-4 py-3 font-medium">{tx.inventory_item_name}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={tx.transaction_type} tone={txTone(tx.transaction_type)} />
                      </td>
                      <td className="px-4 py-3">{tx.quantity}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {tx.supplier_name || tx.notes || '—'}
                      </td>
                      <td className="px-4 py-3">{tx.created_by_name || '—'}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {format(new Date(tx.created_at), 'dd MMM yyyy, HH:mm')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default TransactionHistoryPage;
