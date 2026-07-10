import { useEffect, useMemo, useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createTransaction, staffCreateTransaction } from '@/services/inventoryApi';
import type { InventoryItem } from '@/types/inventory';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: number;
  branchId: number | null;
  items: InventoryItem[];
  preselectedItemId?: number | null;
  onSaved: () => void;
  staffMode?: boolean;
};

export default function StockInModal({
  open,
  onOpenChange,
  restaurantId,
  branchId,
  items,
  preselectedItemId,
  onSaved,
  staffMode = false,
}: Props) {
  const [itemId, setItemId] = useState('');
  const [search, setSearch] = useState('');
  const [quantity, setQuantity] = useState('');
  const [supplier, setSupplier] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItemId(preselectedItemId ? String(preselectedItemId) : '');
    setSearch('');
    setQuantity('');
    setSupplier('');
    setNotes('');
  }, [open, preselectedItemId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items.filter((i) => i.is_active);
    return items.filter((i) => i.is_active && i.name.toLowerCase().includes(q));
  }, [items, search]);

  const submit = staffMode ? staffCreateTransaction : createTransaction;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId || !quantity) {
      toast.error('Item and quantity are required');
      return;
    }
    setSaving(true);
    try {
      await submit(restaurantId, branchId, {
        inventory_item: Number(itemId),
        transaction_type: 'IN',
        quantity,
        supplier_name: supplier.trim(),
        notes: notes.trim(),
      });
      toast.success('Stock-in recorded');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record stock-in');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Stock in (no PO)</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="stock-search">Search item</Label>
            <Input
              id="stock-search"
              placeholder="Type to filter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div>
            <Label>Item</Label>
            <Select value={itemId} onValueChange={setItemId}>
              <SelectTrigger>
                <SelectValue placeholder="Select item" />
              </SelectTrigger>
              <SelectContent>
                {filteredItems.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.name} ({item.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="stock-qty">Quantity received</Label>
            <Input
              id="stock-qty"
              type="number"
              min="0.001"
              step="0.001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="supplier">Supplier name (optional)</Label>
            <Input id="supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="stock-notes">Notes (optional)</Label>
            <Textarea id="stock-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Record stock-in'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
