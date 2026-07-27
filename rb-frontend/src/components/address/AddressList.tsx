import { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import AddressForm from '@/components/address/AddressForm';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { addressService } from '@/services/addressService';
import type { CustomerAddress } from '@/types/profile';

const labelMeta: Record<string, { icon: string; title: string }> = {
  home: { icon: '🏠', title: 'Home' },
  work: { icon: '💼', title: 'Work' },
  other: { icon: '📍', title: 'Other' },
};

function formatAddressLines(address: CustomerAddress) {
  const line1 = [address.house_no, address.building].filter(Boolean).join(', ');
  const line2 = [address.area, address.city].filter(Boolean).join(', ');
  const line3 = [address.state, address.pincode ? `- ${address.pincode}` : ''].filter(Boolean).join(' ');
  return { line1, line2, line3 };
}

const AddressList = () => {
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await addressService.getAll();
      setAddresses(data);
    } catch {
      toast.error('Failed to load addresses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const openAdd = () => {
    setEditingAddress(null);
    setFormOpen(true);
  };

  const openEdit = (address: CustomerAddress) => {
    setEditingAddress(address);
    setFormOpen(true);
  };

  const handleSuccess = (address: CustomerAddress) => {
    setAddresses((prev) => {
      const exists = prev.some((a) => a.id === address.id);
      let next = exists ? prev.map((a) => (a.id === address.id ? address : a)) : [...prev, address];
      if (address.is_default) {
        next = next.map((a) => ({ ...a, is_default: a.id === address.id }));
      }
      return next.sort((a, b) => Number(b.is_default) - Number(a.is_default));
    });
    setFormOpen(false);
    setEditingAddress(null);
    toast.success(editingAddress ? 'Address updated' : 'Address saved');
    void loadAddresses();
  };

  const handleSetDefault = async (id: number) => {
    setBusyId(id);
    try {
      const updated = await addressService.setDefault(id);
      setAddresses((prev) =>
        prev
          .map((a) => ({ ...a, is_default: a.id === updated.id }))
          .sort((a, b) => Number(b.is_default) - Number(a.is_default)),
      );
      toast.success('Default address updated');
    } catch {
      toast.error('Failed to set default address');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (address: CustomerAddress) => {
    const ok = await confirmAction({
      title: 'Delete this address?',
      description: 'This address will be removed from your account.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    setBusyId(address.id);
    try {
      await addressService.remove(address.id);
      setAddresses((prev) => prev.filter((a) => a.id !== address.id));
      toast.success('Address deleted');
    } catch {
      toast.error('Failed to delete address');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-[#f05a28]" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-orange-200 bg-orange-50/40 px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#f05a28] shadow-sm">
            <MapPin className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800">No saved addresses yet</p>
          <p className="mt-1 text-xs text-slate-500">Add one for faster delivery checkout</p>
          <Button
            type="button"
            onClick={openAdd}
            className="mt-4 rounded-xl bg-[#f05a28] hover:bg-[#d94f21]"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add address
          </Button>
        </div>
      ) : (
        addresses.map((address) => {
          const meta = labelMeta[address.label] ?? labelMeta.other;
          const lines = formatAddressLines(address);
          const busy = busyId === address.id;
          return (
            <div
              key={address.id}
              className={cn(
                'rounded-2xl border p-4 transition-all',
                address.is_default
                  ? 'border-orange-200 bg-gradient-to-br from-orange-50/80 to-white shadow-sm'
                  : 'border-slate-100 bg-slate-50/40 hover:border-orange-100 hover:bg-white hover:shadow-sm',
              )}
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-base shadow-sm ring-1 ring-slate-100">
                    {meta.icon}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {address.label === 'other' && address.nickname?.trim()
                          ? address.nickname.trim()
                          : meta.title}
                      </span>
                      {address.label === 'other' && address.nickname?.trim() ? (
                        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Other
                        </span>
                      ) : null}
                      {address.is_default ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Default
                        </span>
                      ) : null}
                    </div>
                    {address.landmark ? (
                      <p className="text-[11px] text-slate-400">Near {address.landmark}</p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="space-y-0.5 text-sm leading-relaxed text-slate-600">
                {lines.line1 ? <p className="font-medium text-slate-800">{lines.line1}</p> : null}
                {lines.line2 ? <p>{lines.line2}</p> : null}
                {lines.line3 ? <p className="text-xs text-slate-400">{lines.line3}</p> : null}
                {!lines.line1 && !lines.line2 ? (
                  <p className="text-muted-foreground">{address.full_address}</p>
                ) : null}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {!address.is_default ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSetDefault(address.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#f05a28] hover:text-[#f05a28] disabled:opacity-50"
                  >
                    <Star className="h-3 w-3" />
                    Set default
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openEdit(address)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#f05a28] hover:text-[#f05a28] disabled:opacity-50"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete(address)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-100 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          );
        })
      )}

      {addresses.length > 0 ? (
        <button
          type="button"
          onClick={openAdd}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-orange-200 bg-orange-50/30 py-3.5 text-sm font-semibold text-[#f05a28] transition hover:bg-orange-50"
        >
          <Plus className="h-4 w-4" />
          Add new address
        </button>
      ) : null}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-0 bg-transparent p-0 shadow-none">
          <DialogHeader className="sr-only">
            <DialogTitle>{editingAddress ? 'Edit Address' : 'Add Address'}</DialogTitle>
          </DialogHeader>
          <AddressForm
            existingAddress={editingAddress}
            existingAddresses={addresses}
            defaultChecked={addresses.length === 0}
            onSuccess={handleSuccess}
            onCancel={() => setFormOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AddressList;
