import { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';

import AddressForm from '@/components/address/AddressForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { addressService } from '@/services/addressService';
import type { CustomerAddress } from '@/types/profile';

const labelMeta: Record<string, { icon: string; title: string }> = {
  home: { icon: '🏠', title: 'Home' },
  work: { icon: '💼', title: 'Work' },
  other: { icon: '📍', title: 'Other' },
};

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
    if (!window.confirm('Delete this address?')) return;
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
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {addresses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center">
          <MapPin className="mx-auto h-10 w-10 text-muted-foreground/50 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No saved addresses yet</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 text-sm font-semibold text-primary hover:underline"
          >
            + Add New Address
          </button>
        </div>
      ) : (
        addresses.map((address) => {
          const meta = labelMeta[address.label] ?? labelMeta.other;
          return (
            <div
              key={address.id}
              className="border border-gray-200 rounded-xl p-4 hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{meta.icon}</span>
                  <span className="text-sm font-semibold">{meta.title}</span>
                  {address.is_default && (
                    <span className="bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                      DEFAULT
                    </span>
                  )}
                </div>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                {address.full_address}
              </p>
              <div className="flex flex-wrap gap-2">
                {!address.is_default && (
                  <button
                    type="button"
                    disabled={busyId === address.id}
                    onClick={() => void handleSetDefault(address.id)}
                    className="text-xs font-medium px-3 py-1.5 rounded-lg border border-gray-300 hover:border-primary hover:text-primary transition disabled:opacity-50"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === address.id}
                  onClick={() => openEdit(address)}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-gray-300 hover:border-primary hover:text-primary transition disabled:opacity-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busyId === address.id}
                  onClick={() => void handleDelete(address)}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })
      )}

      {addresses.length > 0 && (
        <button
          type="button"
          onClick={openAdd}
          className="w-full rounded-xl border border-gray-300 py-3 text-sm font-semibold text-primary hover:bg-primary/5 transition"
        >
          + Add New Address
        </button>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto p-0 border-0 bg-transparent shadow-none">
          <DialogHeader className="sr-only">
            <DialogTitle>{editingAddress ? 'Edit Address' : 'Add Address'}</DialogTitle>
          </DialogHeader>
          <AddressForm
            existingAddress={editingAddress}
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
