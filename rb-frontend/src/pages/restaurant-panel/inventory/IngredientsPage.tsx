import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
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
import { getMenuItems } from '@/services/menuService';
import {
  createIngredient,
  deleteIngredient,
  getIngredients,
  getItems,
} from '@/services/inventoryApi';
import type { InventoryItem, MenuItemIngredient } from '@/types/inventory';
import type { MenuItem } from '@/types/menu';

type DraftRow = {
  key: string;
  inventory_item: string;
  quantity_used: string;
};

const IngredientsPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<number | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [links, setLinks] = useState<MenuItemIngredient[]>([]);
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadBase = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const [menu, inv] = await Promise.all([
        getMenuItems(branchId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setMenuItems(menu);
      setInventoryItems(inv);
    } catch {
      toast.error('Failed to load menu or inventory');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  const loadLinks = useCallback(async () => {
    if (!restaurantId || !selectedMenuItemId) {
      setLinks([]);
      return;
    }
    try {
      setLinks(await getIngredients(restaurantId, selectedMenuItemId));
    } catch {
      toast.error('Failed to load ingredients');
    }
  }, [restaurantId, selectedMenuItemId]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    void loadLinks();
    setDraftRows([]);
  }, [loadLinks]);

  const addDraftRow = () => {
    setDraftRows((rows) => [
      ...rows,
      { key: `row-${Date.now()}-${rows.length}`, inventory_item: '', quantity_used: '' },
    ]);
  };

  const saveDraftRows = async () => {
    if (!restaurantId || !selectedMenuItemId) return;
    const valid = draftRows.filter((r) => r.inventory_item && r.quantity_used);
    if (!valid.length) {
      toast.error('Add at least one ingredient with quantity');
      return;
    }
    setSaving(true);
    try {
      await Promise.all(
        valid.map((row) =>
          createIngredient(restaurantId, {
            menu_item: selectedMenuItemId,
            inventory_item: Number(row.inventory_item),
            quantity_used: row.quantity_used,
          }),
        ),
      );
      toast.success('Ingredients saved');
      setDraftRows([]);
      await loadLinks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save ingredients');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!restaurantId) return;
    const ok = await confirmAction({
      title: 'Remove this ingredient link?',
      description: 'This ingredient will be unlinked from the menu item.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await deleteIngredient(restaurantId, id);
      toast.success('Ingredient removed');
      await loadLinks();
    } catch {
      toast.error('Failed to remove ingredient');
    }
  };

  const filteredMenuItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [menuItems, menuSearch]);

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a branch to link menu ingredients.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Menu ingredients</h1>
          <p className="text-sm text-slate-500">
            Link dishes to inventory for automatic deduction when kitchen accepts the order
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
            <aside className="rounded-xl border border-slate-100 bg-white p-3">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Menu items
              </h2>
              <Input
                className="mb-2"
                placeholder="Search menu…"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
              />
              <div className="max-h-[60vh] space-y-1 overflow-y-auto">
                {filteredMenuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedMenuItemId(item.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                      selectedMenuItemId === item.id
                        ? 'bg-[#FFF3EE] font-medium text-[#E64A19]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </aside>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              {!selectedMenuItemId ? (
                <p className="text-sm text-slate-500">Select a menu item to manage its ingredients.</p>
              ) : (
                <>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {menuItems.find((m) => m.id === selectedMenuItemId)?.name}
                  </h2>

                  <div className="mt-4 space-y-2">
                    {links.map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                      >
                        <span>
                          {link.inventory_item_name} — {link.quantity_used} {link.inventory_item_unit}
                        </span>
                        <Button size="icon" variant="ghost" onClick={() => void handleDelete(link.id)}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    ))}
                    {!links.length ? (
                      <p className="text-sm text-slate-500">No ingredients linked yet.</p>
                    ) : null}
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="font-medium text-slate-900">Add ingredients</h3>
                      <Button size="sm" variant="outline" onClick={addDraftRow}>
                        <Plus className="mr-1 h-4 w-4" /> Add row
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {draftRows.map((row, index) => (
                        <div key={row.key} className="grid gap-2 md:grid-cols-2">
                          <div>
                            <Label>Inventory item</Label>
                            <Select
                              value={row.inventory_item}
                              onValueChange={(v) =>
                                setDraftRows((rows) =>
                                  rows.map((r, i) =>
                                    i === index ? { ...r, inventory_item: v } : r,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {inventoryItems.map((item) => (
                                  <SelectItem key={item.id} value={String(item.id)}>
                                    {item.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Qty per dish</Label>
                            <Input
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={row.quantity_used}
                              onChange={(e) =>
                                setDraftRows((rows) =>
                                  rows.map((r, i) =>
                                    i === index ? { ...r, quantity_used: e.target.value } : r,
                                  ),
                                )
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    {draftRows.length > 0 ? (
                      <Button className="mt-4" onClick={() => void saveDraftRows()} disabled={saving}>
                        {saving ? 'Saving…' : 'Save ingredients'}
                      </Button>
                    ) : null}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default IngredientsPage;
