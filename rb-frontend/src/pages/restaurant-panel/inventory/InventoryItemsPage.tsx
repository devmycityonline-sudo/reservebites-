import { useCallback, useEffect, useMemo, useState } from 'react';
import { MoreHorizontal, Pencil, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import InventoryItemModal from '@/components/inventory/InventoryItemModal';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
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
  posOrangeBtn,
} from '@/lib/inventoryUi';
import { getCategories, getItems, updateItem } from '@/services/inventoryApi';
import type { InventoryCategory, InventoryItem } from '@/types/inventory';

/** Items tab — sticky dense table, single toolbar, overflow menu for secondary actions. */
export const StockItemsPanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeOnly, setActiveOnly] = useState(true);
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('low_stock') === 'true');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [wastageOpen, setWastageOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [actionItemId, setActionItemId] = useState<number | null>(null);

  useEffect(() => {
    setLowStockOnly(searchParams.get('low_stock') === 'true');
  }, [searchParams]);

  const setLowStockFilter = (value: boolean) => {
    setLowStockOnly(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('low_stock', 'true');
    else next.delete('low_stock');
    setSearchParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [itemList, cats] = await Promise.all([
        getItems(restaurantId, branchId, {
          is_active: activeOnly ? true : undefined,
          low_stock: lowStockOnly || undefined,
        }),
        getCategories(restaurantId),
      ]);
      setItems(itemList);
      setCategories(cats);
    } catch {
      setLoadError(true);
      toast.error('Failed to load items');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, activeOnly, lowStockOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    let list = items;
    if (categoryFilter !== 'all') {
      list = list.filter((i) => i.category === Number(categoryFilter));
    }
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((i) => i.name.toLowerCase().includes(q));
    return list;
  }, [items, search, categoryFilter]);

  const toggleActive = async (item: InventoryItem) => {
    if (!restaurantId || !branchId) return;
    try {
      await updateItem(restaurantId, branchId, item.id, { is_active: !item.is_active });
      toast.success(item.is_active ? 'Item deactivated' : 'Item activated');
      await load();
    } catch {
      toast.error('Failed to update item status');
    }
  };

  return (
    <div className="space-y-2">
      <div className={invToolbar}>
        <div className="relative min-w-[140px] flex-1">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            className="h-8 pl-7"
            placeholder="Search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="h-8 w-[140px]">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="hidden items-center gap-1.5 sm:flex">
          <Switch id="active-only" checked={activeOnly} onCheckedChange={setActiveOnly} />
          <Label htmlFor="active-only" className="text-xs text-slate-600">
            Active
          </Label>
        </div>
        <Button
          size="sm"
          variant={lowStockOnly ? 'default' : 'outline'}
          className={`h-8 ${lowStockOnly ? posOrangeBtn : ''}`}
          onClick={() => setLowStockFilter(!lowStockOnly)}
        >
          Low
        </Button>
        <Button
          size="sm"
          className={`h-8 ${posOrangeBtn}`}
          onClick={() => {
            setEditing(null);
            setItemModalOpen(true);
          }}
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> Add
        </Button>
      </div>

      {loading || loadError ? (
        <InventoryErrorState
          loading={loading}
          message="Failed to load items."
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className={`hidden md:block ${invTableWrap}`}>
            <table className={invTable}>
              <thead className={invThead}>
                <tr>
                  <th className={invTh}>Name</th>
                  <th className={`${invTh} hidden lg:table-cell`}>Category</th>
                  <th className={invThNum}>Qty</th>
                  <th className={invThNum}>Reorder</th>
                  <th className={invTh}>Flag</th>
                  <th className={`${invTh} w-36`} />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className={invEmpty}>
                      No items found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr
                      key={item.id}
                      className={
                        item.is_low_stock || Number(item.current_qty) <= 0
                          ? 'bg-red-50/40'
                          : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className={`${invTd} font-medium`}>
                        {item.name}
                        <span className="ml-1 text-[11px] text-slate-400">{item.unit}</span>
                        {!item.is_active ? (
                          <span className="ml-1 text-[11px] text-slate-400">(inactive)</span>
                        ) : null}
                      </td>
                      <td className={`${invTd} hidden text-slate-600 lg:table-cell`}>
                        {item.category_name ?? '—'}
                      </td>
                      <td className={invTdNum}>{item.current_qty}</td>
                      <td className={invTdNum}>{item.reorder_qty}</td>
                      <td className={invTd}>
                        <StatusPill
                          label={
                            Number(item.current_qty) <= 0
                              ? 'Out'
                              : item.is_low_stock
                                ? 'Low'
                                : 'OK'
                          }
                          tone={
                            Number(item.current_qty) <= 0 || item.is_low_stock ? 'red' : 'green'
                          }
                        />
                      </td>
                      <td className={`${invTd} text-right`}>
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setActionItemId(item.id);
                              setStockInOpen(true);
                            }}
                          >
                            In
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setActionItemId(item.id);
                              setWastageOpen(true);
                            }}
                          >
                            Waste
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="h-7 w-7">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(item);
                                  setItemModalOpen(true);
                                }}
                              >
                                <Pencil className="mr-2 h-3.5 w-3.5" /> Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void toggleActive(item)}>
                                {item.is_active ? 'Deactivate' : 'Activate'}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Tablet / phone: dense list rows */}
          <div className="space-y-1 md:hidden">
            {filtered.length === 0 ? (
              <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
                No items found.
              </p>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${
                    item.is_low_stock || Number(item.current_qty) <= 0
                      ? 'border-red-100 bg-red-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs tabular-nums text-slate-600">
                      {item.current_qty} {item.unit}
                    </p>
                  </div>
                  <StatusPill
                    label={Number(item.current_qty) <= 0 ? 'Out' : item.is_low_stock ? 'Low' : 'OK'}
                    tone={Number(item.current_qty) <= 0 || item.is_low_stock ? 'red' : 'green'}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 shrink-0"
                    onClick={() => {
                      setActionItemId(item.id);
                      setStockInOpen(true);
                    }}
                  >
                    In
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 shrink-0"
                    onClick={() => {
                      setActionItemId(item.id);
                      setWastageOpen(true);
                    }}
                  >
                    Waste
                  </Button>
                </div>
              ))
            )}
          </div>
        </>
      )}

      <InventoryItemModal
        open={itemModalOpen}
        onOpenChange={setItemModalOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        item={editing}
        onSaved={() => void load()}
      />
      <StockInModal
        open={stockInOpen}
        onOpenChange={setStockInOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        items={items}
        preselectedItemId={actionItemId}
        onSaved={() => void load()}
      />
      <WastageModal
        open={wastageOpen}
        onOpenChange={setWastageOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        items={items}
        preselectedItemId={actionItemId}
        onSaved={() => void load()}
      />
    </div>
  );
};

export default StockItemsPanel;
