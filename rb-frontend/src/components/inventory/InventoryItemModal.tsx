import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { createCategory, createItem, getCategories, updateItem } from '@/services/inventoryApi';
import type { InventoryCategory, InventoryItem, InventoryUnit } from '@/types/inventory';
import { INVENTORY_UNITS } from '@/types/inventory';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: number;
  branchId: number | null;
  item?: InventoryItem | null;
  onSaved: () => void;
};

export default function InventoryItemModal({
  open,
  onOpenChange,
  restaurantId,
  branchId,
  item,
  onSaved,
}: Props) {
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('none');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [unit, setUnit] = useState<InventoryUnit>('kg');
  const [reorderQty, setReorderQty] = useState('0');
  const [costPerUnit, setCostPerUnit] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    void getCategories(restaurantId).then(setCategories).catch(() => {});
    setName(item?.name ?? '');
    setCategoryId(item?.category ? String(item.category) : 'none');
    setUnit(item?.unit ?? 'kg');
    setReorderQty(item?.reorder_qty ?? '0');
    setCostPerUnit(item?.cost_per_unit ?? '0');
    setIsActive(item?.is_active ?? true);
    setShowNewCategory(false);
    setNewCategoryName('');
  }, [open, item, restaurantId]);

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    try {
      const created = await createCategory(restaurantId, { name: trimmed });
      setCategories((prev) => [...prev, created]);
      setCategoryId(String(created.id));
      setShowNewCategory(false);
      setNewCategoryName('');
      toast.success('Category added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Item name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category: categoryId === 'none' ? null : Number(categoryId),
        unit,
        reorder_qty: reorderQty,
        cost_per_unit: costPerUnit,
        is_active: isActive,
      };
      if (item) {
        await updateItem(restaurantId, branchId, item.id, payload);
        toast.success('Item updated');
      } else {
        await createItem(restaurantId, branchId, payload);
        toast.success('Item created');
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{item ? 'Edit item' : 'Add inventory item'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="item-name">Item name</Label>
            <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No category</SelectItem>
                {categories.filter((c) => c.is_active).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!showNewCategory ? (
              <Button
                type="button"
                variant="link"
                className="mt-1 h-auto p-0 text-sm"
                onClick={() => setShowNewCategory(true)}
              >
                + Add new category
              </Button>
            ) : (
              <div className="mt-2 flex gap-2">
                <Input
                  placeholder="Category name"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                />
                <Button type="button" size="sm" onClick={() => void handleAddCategory()}>
                  Add
                </Button>
              </div>
            )}
          </div>
          <div>
            <Label>Unit</Label>
            <Select value={unit} onValueChange={(v) => setUnit(v as InventoryUnit)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INVENTORY_UNITS.map((u) => (
                  <SelectItem key={u.value} value={u.value}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="reorder-qty">Reorder quantity</Label>
              <Input
                id="reorder-qty"
                type="number"
                min="0"
                step="0.001"
                value={reorderQty}
                onChange={(e) => setReorderQty(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="cost-unit">Cost per unit (₹)</Label>
              <Input
                id="cost-unit"
                type="number"
                min="0"
                step="0.01"
                value={costPerUnit}
                onChange={(e) => setCostPerUnit(e.target.value)}
              />
            </div>
          </div>
          {item ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
              <Label htmlFor="item-active">Active</Label>
              <Switch id="item-active" checked={isActive} onCheckedChange={setIsActive} />
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : item ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
