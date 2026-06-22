import { Info } from 'lucide-react';

import FileUploadZone from '@/components/restaurant-auth/FileUploadZone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { step5Schema } from '@/types/restaurantRegisterForm';
import type { BusinessType, RegisterFiles, RegisterFormState } from '@/types/restaurantRegisterForm';

const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'private_limited', label: 'Private Limited' },
  { value: 'llp', label: 'LLP' },
];

type Step5DocumentsProps = {
  form: RegisterFormState;
  files: RegisterFiles;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onFilesChange: (patch: Partial<RegisterFiles>) => void;
  onBack: () => void;
  onNext: () => void;
};

const Step5Documents = ({ form, files, onChange, onFilesChange, onBack, onNext }: Step5DocumentsProps) => {
  const schemaOk = step5Schema.safeParse({
    fssaiNumber: form.fssaiNumber,
    fssaiExpiry: form.fssaiExpiry,
    panNumber: form.panNumber.toUpperCase(),
    ownerNameOnPan: form.ownerNameOnPan,
    businessType: form.businessType,
  }).success;

  const filesOk = Boolean(files.fssaiDocument && files.panDocument);
  const gstOk = !form.gstNumber || Boolean(files.gstDocument);
  const canNext = schemaOk && filesOk && gstOk;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Business &amp; compliance details</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Required for verification. All documents are securely stored.
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center gap-2">
          <Label>FSSAI License Number</Label>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" className="text-muted-foreground">
                <Info className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Food Safety and Standards Authority of India</TooltipContent>
          </Tooltip>
        </div>
        <Input
          inputMode="numeric"
          maxLength={14}
          value={form.fssaiNumber}
          onChange={(e) => onChange({ fssaiNumber: e.target.value.replace(/\D/g, '').slice(0, 14) })}
          placeholder="14-digit FSSAI number"
        />
        <div>
          <Label htmlFor="fssaiExpiry">FSSAI Expiry Date</Label>
          <Input
            id="fssaiExpiry"
            type="date"
            value={form.fssaiExpiry}
            onChange={(e) => onChange({ fssaiExpiry: e.target.value })}
            className="mt-1"
          />
        </div>
        <div>
          <Label>FSSAI License Document</Label>
          <div className="mt-1">
            <FileUploadZone value={files.fssaiDocument} onChange={(f) => onFilesChange({ fssaiDocument: f })} />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border p-4">
        <Label>PAN Number</Label>
        <Input
          value={form.panNumber}
          onChange={(e) => onChange({ panNumber: e.target.value.toUpperCase().slice(0, 10) })}
          placeholder="ABCDE1234F"
          className="uppercase"
        />
        <div>
          <Label htmlFor="ownerPanName">Owner / Proprietor Name as on PAN</Label>
          <Input
            id="ownerPanName"
            value={form.ownerNameOnPan}
            onChange={(e) => onChange({ ownerNameOnPan: e.target.value })}
            className="mt-1"
          />
        </div>
        <div>
          <Label>PAN Card</Label>
          <div className="mt-1">
            <FileUploadZone value={files.panDocument} onChange={(f) => onFilesChange({ panDocument: f })} />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between">
          <Label>Add GST details</Label>
          <Switch checked={form.showGst} onCheckedChange={(showGst) => onChange({ showGst })} />
        </div>
        {form.showGst ? (
          <div className="mt-3 space-y-3">
            <Input
              value={form.gstNumber}
              onChange={(e) => onChange({ gstNumber: e.target.value.toUpperCase().slice(0, 15) })}
              placeholder="15-character GST number"
            />
            {form.gstNumber ? (
              <FileUploadZone value={files.gstDocument} onChange={(f) => onFilesChange({ gstDocument: f })} />
            ) : null}
          </div>
        ) : null}
      </div>

      <div>
        <Label>Business Type</Label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {BUSINESS_TYPES.map((bt) => (
            <button
              key={bt.value}
              type="button"
              onClick={() => onChange({ businessType: bt.value })}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-sm font-medium',
                form.businessType === bt.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-white',
              )}
            >
              {bt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" className="ml-auto bg-primary hover:bg-primary/90" disabled={!canNext} onClick={onNext}>
          Next
        </Button>
      </div>
    </div>
  );
};

export default Step5Documents;
