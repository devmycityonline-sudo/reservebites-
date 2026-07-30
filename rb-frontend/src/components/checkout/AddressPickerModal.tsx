import { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Loader2, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';

import AddressForm from '@/components/address/AddressForm';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { addressInDeliveryZone, type DeliveryZoneContext } from '@/lib/deliveryZone';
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
  deliveryZone: DeliveryZoneContext;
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
  deliveryZone,
}: Props) => {
  const [showAddForm, setShowAddForm] = useState(false);

  const sortedAddresses = useMemo(() => {
    return [...addresses].sort((a, b) => {
      const aOk = addressInDeliveryZone(a, deliveryZone) ? 0 : 1;
      const bOk = addressInDeliveryZone(b, deliveryZone) ? 0 : 1;
      if (aOk !== bOk) return aOk - bOk;
      if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
      return 0;
    });
  }, [addresses, deliveryZone]);

  const trySelect = async (address: CustomerAddress) => {
    if (!addressInDeliveryZone(address, deliveryZone)) {
      const ok = await confirmAction({
        title: 'Outside delivery area?',
        description:
          'This address looks outside the delivery area for this restaurant. Select it anyway?',
        confirmLabel: 'Select anyway',
        destructive: false,
      });
      if (!ok) return;
      toast.warning('Outside delivery area — order may be rejected at checkout');
    }
    onSelect(address.id);
  };

  const handleConfirm = async () => {
    if (!selectedId) return;
    const selected = addresses.find((a) => a.id === selectedId);
    if (selected && !addressInDeliveryZone(selected, deliveryZone)) {
      const ok = await confirmAction({
        title: 'Continue with this address?',
        description:
          "Selected address may be outside this restaurant's delivery area.",
        confirmLabel: 'Continue',
        destructive: false,
      });
      if (!ok) return;
    }
    onSelect(selectedId);
    onOpenChange(false);
    onConfirm?.(selectedId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Select delivery address</DialogTitle>
          <DialogDescription>
            Please confirm your delivery address before we place your order
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : showAddForm ? (
          <AddressForm
            existingAddresses={addresses}
            onSuccess={(address) => {
              onAddressAdded(address);
              if (addressInDeliveryZone(address, deliveryZone)) {
                onSelect(address.id);
              } else {
                toast.error('Saved, but this address is outside the delivery area for this restaurant.');
              }
              setShowAddForm(false);
            }}
            onCancel={() => setShowAddForm(false)}
          />
        ) : (
          <div className="space-y-3" role="radiogroup" aria-label="Delivery addresses">
            {sortedAddresses.map((address) => {
              const inZone = addressInDeliveryZone(address, deliveryZone);
              const selected = selectedId === address.id;
              return (
                <button
                  key={address.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => trySelect(address)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition',
                    selected
                      ? 'border-[#f05a28] bg-orange-50 ring-2 ring-[#f05a28]/30'
                      : inZone
                        ? 'border-border hover:border-[#f05a28]/40'
                        : 'border-border/60 bg-slate-50 opacity-70 hover:opacity-90',
                  )}
                >
                  {selected ? (
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#f05a28]"
                      aria-hidden
                    />
                  ) : (
                    <Circle
                      className="mt-0.5 h-5 w-5 shrink-0 text-slate-300"
                      aria-hidden
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        'flex flex-wrap items-center gap-2 text-sm font-semibold capitalize',
                        !inZone && 'text-slate-500',
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            inZone ? 'text-[#f05a28]' : 'text-slate-400',
                          )}
                        />
                        {address.label === 'other' && address.nickname?.trim()
                          ? address.nickname.trim()
                          : address.label}
                      </span>
                      {address.is_default ? (
                        <span className="rounded-full bg-[#f05a28]/10 px-2 py-0.5 text-[10px] font-medium normal-case text-[#f05a28]">
                          Default
                        </span>
                      ) : null}
                      {address.label === 'other' && address.nickname?.trim() ? (
                        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Other
                        </span>
                      ) : null}
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-xs',
                        inZone ? 'text-muted-foreground' : 'text-slate-400',
                      )}
                    >
                      {address.full_address}
                    </p>
                    {!inZone ? (
                      <p className="mt-1 text-[11px] font-medium text-amber-700">
                        Outside delivery area for this restaurant
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}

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
