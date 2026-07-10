import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import InventoryItemModal from '@/components/inventory/InventoryItemModal';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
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
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  deleteItem,
  getCategories,
  getItems,
  updateItem,
} from '@/services/inventoryApi';
import type { InventoryCategory, InventoryItem } from '@/types/inventory';

const InventoryItemsPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeOnly, setActiveOnly] = useState(true);
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('low_stock') === 'true');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [wastageOpen, setWastageOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [actionItemId, setActionItemId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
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

  const handleDeactivate = async (item: InventoryItem) => {
    if (!restaurantId || !branchId || !window.confirm(`Deactivate "${item.name}"?`)) return;
    try {
      await deleteItem(restaurantId, branchId, item.id);
      toast.success('Item deactivated');
      await load();
    } catch {
      toast.error('Failed to deactivate item');
    }
  };

  return (
    <InventoryBranchGate moduleLabel="inventory items">
      <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Inventory items</h1>
            <p className="text-sm text-slate-500">Manage ingredients and supplies</p>
          </div>
          <Button
            onClick={() => {
              setEditing(null);
              setItemModalOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Add item
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search by name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-[180px]">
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
          <div className="flex items-center gap-2">
            <Switch id="active-only" checked={activeOnly} onCheckedChange={setActiveOnly} />
            <Label htmlFor="active-only" className="text-sm">
              Active only
            </Label>
          </div>
          <Button
            variant={lowStockOnly ? 'default' : 'outline'}
            onClick={() => setLowStockOnly((v) => !v)}
          >
            Low stock
          </Button>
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
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Current qty</th>
                  <th className="px-4 py-3">Reorder qty</th>
                  <th className="px-4 py-3">Cost/unit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No items found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.id} className="border-b border-slate-50">
                      <td className="px-4 py-3 font-medium">{item.name}</td>
                      <td className="px-4 py-3">{item.category_name ?? '—'}</td>
                      <td className="px-4 py-3">{item.unit}</td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={item.is_low_stock ? 'Low' : 'OK'}
                          tone={item.is_low_stock ? 'red' : 'green'}
                        />
                        <span className="ml-2 text-slate-600">
                          {item.current_qty} {item.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {item.reorder_qty} {item.unit}
                      </td>
                      <td className="px-4 py-3">₹{item.cost_per_unit}</td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={item.is_active ? 'Active' : 'Inactive'}
                          tone={item.is_active ? 'green' : 'gray'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Edit"
                            onClick={() => {
                              setEditing(item);
                              setItemModalOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void toggleActive(item)}>
                            {item.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActionItemId(item.id);
                              setStockInOpen(true);
                            }}
                          >
                            Stock in
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActionItemId(item.id);
                              setWastageOpen(true);
                            }}
                          >
                            Wastage
                          </Button>
                          {item.is_active ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600"
                              onClick={() => void handleDeactivate(item)}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <InventoryItemModal
        open={itemModalOpen}
        onOpenChange={setItemModalOpen}
        restaurantId={restaurantId}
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
    </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default InventoryItemsPage;
