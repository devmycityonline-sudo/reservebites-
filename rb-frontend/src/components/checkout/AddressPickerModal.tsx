import { useState } from 'react';
import { Loader2, MapPin, Plus } from 'lucide-react';

import AddressForm from '@/components/address/AddressForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { CustomerAddress } from '@/types/profile';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addresses: CustomerAddress[];
  selectedId: number | null;
  onSelect: (addressId: number) => void;
  onAddressAdded: (address: CustomerAddress) => void;
  loading?: boolean;
  onConfirm?: (addressId: number) => void;
};

const AddressPickerModal = ({
  open,
  onOpenChange,
  addresses,
  selectedId,
  onSelect,
  onAddressAdded,
  loading,
  onConfirm,
}: Props) => {
  const [showAddForm, setShowAddForm] = useState(false);

  const handleConfirm = () => {
    if (!selectedId) return;
    onSelect(selectedId);
    onOpenChange(false);
    onConfirm?.(selectedId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Select delivery address</DialogTitle>
          <DialogDescription>Choose where you want your order delivered</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : showAddForm ? (
          <AddressForm
            onSuccess={(address) => {
              onAddressAdded(address);
              onSelect(address.id);
              setShowAddForm(false);
            }}
            onCancel={() => setShowAddForm(false)}
          />
        ) : (
          <div className="space-y-3">
            {addresses.map((address) => (
              <button
                key={address.id}
                type="button"
                onClick={() => onSelect(address.id)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition',
                  selectedId === address.id
                    ? 'border-[#f05a28] bg-orange-50 ring-2 ring-[#f05a28]/30'
                    : 'border-border hover:border-[#f05a28]/40',
                )}
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f05a28]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold capitalize">
                    {address.label}
                    {address.is_default ? (
                      <span className="ml-2 rounded-full bg-[#f05a28]/10 px-2 py-0.5 text-[10px] font-medium text-[#f05a28]">
                        Default
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{address.full_address}</p>
                </div>
              </button>
            ))}

            <Button
              type="button"
              variant="outline"
              className="w-full border-dashed"
              onClick={() => setShowAddForm(true)}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add new address
            </Button>

            <Button
              type="button"
              className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
              disabled={!selectedId}
              onClick={handleConfirm}
            >
              Deliver here
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddressPickerModal;
