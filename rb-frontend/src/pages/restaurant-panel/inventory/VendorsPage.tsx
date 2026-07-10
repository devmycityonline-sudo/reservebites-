import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Truck } from 'lucide-react';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBranchContext } from '@/hooks/useBranchContext';
import { createVendor, getItems, listVendors, saveVendorItem, updateVendor } from '@/services/inventoryApi';
import type { InventoryItem, Vendor } from '@/types/inventory';

const VendorsPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [activeVendor, setActiveVendor] = useState<Vendor | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
  });
  const [itemForm, setItemForm] = useState({ inventory_item: '', rate: '', is_preferred: false });

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const [vendorRows, itemRows] = await Promise.all([
        listVendors(restaurantId, false),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setVendors(vendorRows);
      setItems(itemRows);
    } catch {
      toast.error('Failed to load vendors');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setActiveVendor(null);
    setForm({ name: '', contact_person: '', phone: '', email: '', address: '' });
    setModalOpen(true);
  };

  const openEdit = (vendor: Vendor) => {
    setActiveVendor(vendor);
    setForm({
      name: vendor.name,
      contact_person: vendor.contact_person,
      phone: vendor.phone,
      email: vendor.email,
      address: vendor.address,
    });
    setModalOpen(true);
  };

  const handleSaveVendor = async () => {
    if (!restaurantId || !form.name.trim()) {
      toast.error('Vendor name is required');
      return;
    }
    setSaving(true);
    try {
      if (activeVendor) {
        await updateVendor(restaurantId, activeVendor.id, form);
        toast.success('Vendor updated');
      } else {
        await createVendor(restaurantId, { ...form, is_active: true });
        toast.success('Vendor created');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save vendor');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveItem = async () => {
    if (!restaurantId || !activeVendor || !itemForm.inventory_item || !itemForm.rate) {
      toast.error('Item and rate are required');
      return;
    }
    setSaving(true);
    try {
      await saveVendorItem(restaurantId, activeVendor.id, {
        inventory_item: Number(itemForm.inventory_item),
        rate: itemForm.rate,
        is_preferred: itemForm.is_preferred,
      });
      toast.success('Vendor item saved');
      setItemModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save vendor item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <InventoryBranchGate moduleLabel="vendor management">
      <OwnerPanelLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Vendors</h1>
              <p className="text-sm text-slate-500">Suppliers and item rate mappings</p>
            </div>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add vendor
            </Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : vendors.length === 0 ? (
            <p className="text-sm text-slate-500">No vendors yet.</p>
          ) : (
            <div className="grid gap-4">
              {vendors.map((vendor) => (
                <div key={vendor.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Truck className="mt-1 h-5 w-5 text-slate-500" />
                      <div>
                        <p className="font-medium text-slate-900">{vendor.name}</p>
                        <p className="text-sm text-slate-500">
                          {[vendor.contact_person, vendor.phone, vendor.email].filter(Boolean).join(' · ') ||
                            'No contact details'}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveVendor(vendor);
                          setItemForm({ inventory_item: '', rate: '', is_preferred: false });
                          setItemModalOpen(true);
                        }}
                      >
                        Map item
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEdit(vendor)}>
                        Edit
                      </Button>
                    </div>
                  </div>
                  {vendor.items.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Items</p>
                      <div className="flex flex-wrap gap-2">
                        {vendor.items.map((row) => (
                          <span
                            key={row.id}
                            className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700"
                          >
                            {row.inventory_item_name} @ ₹{row.rate}
                            {row.is_preferred ? ' (preferred)' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{activeVendor ? 'Edit vendor' : 'New vendor'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <Label>Contact person</Label>
                <Input
                  value={form.contact_person}
                  onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label>Address</Label>
                <Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => void handleSaveVendor()} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Map item to {activeVendor?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Inventory item</Label>
                <Select value={itemForm.inventory_item} onValueChange={(v) => setItemForm((f) => ({ ...f, inventory_item: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select item" />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((item) => (
                      <SelectItem key={item.id} value={String(item.id)}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Rate per unit</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={itemForm.rate}
                  onChange={(e) => setItemForm((f) => ({ ...f, rate: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setItemModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => void handleSaveItem()} disabled={saving}>
                {saving ? 'Saving…' : 'Save mapping'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default VendorsPage;
