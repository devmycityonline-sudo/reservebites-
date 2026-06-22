import { ChevronDown, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import type { BranchFormData, OperatingHours } from '@/types/restaurantRegister';
import OperatingHoursGrid from './OperatingHoursGrid';

type BranchCardProps = {
  index: number;
  branch: BranchFormData;
  restaurantHours: OperatingHours;
  isPrimary: boolean;
  onChange: (branch: BranchFormData) => void;
  onRemove?: () => void;
  errors?: Partial<Record<keyof BranchFormData, string>>;
};

const BranchCard = ({ index, branch, restaurantHours, isPrimary, onChange, onRemove, errors }: BranchCardProps) => {
  const [open, setOpen] = useState(isPrimary || index === 0);

  const update = (field: keyof BranchFormData, value: unknown) => {
    onChange({ ...branch, [field]: value });
  };

  return (
    <div className="rounded-xl border bg-white">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <button type="button" className="flex items-center gap-2 text-left font-semibold" onClick={() => setOpen((prev) => !prev)}>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          {isPrimary ? 'Main Branch' : `Branch ${index + 1}`}
        </button>
        {!isPrimary && onRemove ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="space-y-4 p-4">
          <div>
            <Label>Branch name</Label>
            <Input className="mt-1" value={branch.name} onChange={(event) => update('name', event.target.value)} />
            {errors?.name ? <p className="mt-1 text-sm text-red-500">{errors.name}</p> : null}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label>Address line 1</Label>
              <Input className="mt-1" value={branch.address_line1} onChange={(event) => update('address_line1', event.target.value)} />
              {errors?.address_line1 ? <p className="mt-1 text-sm text-red-500">{errors.address_line1}</p> : null}
            </div>
            <div>
              <Label>Address line 2 (optional)</Label>
              <Input className="mt-1" value={branch.address_line2 || ''} onChange={(event) => update('address_line2', event.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label>City</Label>
              <Input className="mt-1" value={branch.city} onChange={(event) => update('city', event.target.value)} />
              {errors?.city ? <p className="mt-1 text-sm text-red-500">{errors.city}</p> : null}
            </div>
            <div>
              <Label>State</Label>
              <Input className="mt-1" value={branch.state} onChange={(event) => update('state', event.target.value)} />
              {errors?.state ? <p className="mt-1 text-sm text-red-500">{errors.state}</p> : null}
            </div>
            <div>
              <Label>Pincode</Label>
              <Input className="mt-1" value={branch.pincode} onChange={(event) => update('pincode', event.target.value)} />
              {errors?.pincode ? <p className="mt-1 text-sm text-red-500">{errors.pincode}</p> : null}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label>Phone</Label>
              <Input className="mt-1" value={branch.phone} onChange={(event) => update('phone', event.target.value)} />
            </div>
            <div>
              <Label>Email</Label>
              <Input className="mt-1" value={branch.email} onChange={(event) => update('email', event.target.value)} />
            </div>
            <div>
              <Label>Google Maps link (optional)</Label>
              <Input className="mt-1" value={branch.google_maps_link || ''} onChange={(event) => update('google_maps_link', event.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={branch.same_as_restaurant_hours}
              onCheckedChange={(checked) => update('same_as_restaurant_hours', Boolean(checked))}
            />
            Same as restaurant hours
          </label>
          {!branch.same_as_restaurant_hours ? (
            <OperatingHoursGrid value={branch.operating_hours} onChange={(value) => update('operating_hours', value)} showApplyAll={false} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default BranchCard;
