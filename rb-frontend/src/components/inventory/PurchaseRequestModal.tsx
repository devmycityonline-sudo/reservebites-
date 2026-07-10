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
import { createPurchaseRequest, staffCreatePurchaseRequest } from '@/services/inventoryApi';
import type { InventoryItem, PurchaseUrgency } from '@/types/inventory';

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

export default function PurchaseRequestModal({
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
  const [qty, setQty] = useState('');
  const [urgency, setUrgency] = useState<PurchaseUrgency>('medium');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItemId(preselectedItemId ? String(preselectedItemId) : '');
    setSearch('');
    setQty('');
    setUrgency('medium');
    setNotes('');
  }, [open, preselectedItemId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items.filter((i) => i.is_active);
    return items.filter((i) => i.is_active && i.name.toLowerCase().includes(q));
  }, [items, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId || !qty) {
      toast.error('Item and quantity are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        inventory_item: Number(itemId),
        requested_qty: qty,
        urgency,
        notes: notes.trim(),
      };
      if (staffMode) {
        await staffCreatePurchaseRequest(restaurantId, branchId, payload);
      } else {
        await createPurchaseRequest(restaurantId, branchId, payload);
      }
      toast.success('Purchase request raised');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to raise request');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New purchase request</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="pr-search">Search item</Label>
            <Input
              id="pr-search"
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
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="pr-qty">Quantity needed</Label>
            <Input
              id="pr-qty"
              type="number"
              min="0.001"
              step="0.001"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Urgency</Label>
            <Select value={urgency} onValueChange={(v) => setUrgency(v as PurchaseUrgency)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="pr-notes">Notes</Label>
            <Textarea id="pr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Submitting…' : 'Raise request'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
