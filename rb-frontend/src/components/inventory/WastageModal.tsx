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

export default function WastageModal({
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
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItemId(preselectedItemId ? String(preselectedItemId) : '');
    setSearch('');
    setQuantity('');
    setReason('');
  }, [open, preselectedItemId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items.filter((i) => i.is_active);
    return items.filter((i) => i.is_active && i.name.toLowerCase().includes(q));
  }, [items, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId || !quantity) {
      toast.error('Item and quantity are required');
      return;
    }
    if (!reason.trim()) {
      toast.error('A reason is required for wastage');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        inventory_item: Number(itemId),
        transaction_type: 'WASTE' as const,
        quantity,
        notes: reason.trim(),
      };
      if (staffMode) {
        await staffCreateTransaction(restaurantId, branchId, payload);
      } else {
        await createTransaction(restaurantId, branchId, payload);
      }
      toast.success('Wastage logged');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log wastage');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Log wastage</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="waste-search">Search item</Label>
            <Input
              id="waste-search"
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
                    {item.name} — {item.current_qty} {item.unit}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="waste-qty">Quantity wasted</Label>
            <Input
              id="waste-qty"
              type="number"
              min="0.001"
              step="0.001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="waste-reason">Reason</Label>
            <Textarea
              id="waste-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Spoilage, prep error, etc."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Log wastage'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
