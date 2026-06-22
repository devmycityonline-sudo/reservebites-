import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

import FileUploadZone from '@/components/restaurant-auth/FileUploadZone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { step6Schema } from '@/types/restaurantRegisterForm';
import type { AccountType, RegisterFiles, RegisterFormState } from '@/types/restaurantRegisterForm';

type Step6BankProps = {
  form: RegisterFormState;
  files: RegisterFiles;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onFilesChange: (patch: Partial<RegisterFiles>) => void;
  onBack: () => void;
  onNext: () => void;
};

const Step6Bank = ({ form, files, onChange, onFilesChange, onBack, onNext }: Step6BankProps) => {
  const [ifscLoading, setIfscLoading] = useState(false);
  const [maskAccount, setMaskAccount] = useState(false);

  useEffect(() => {
    if (form.ifscCode.length !== 11) return;
    let cancelled = false;
    const fetchIfsc = async () => {
      setIfscLoading(true);
      try {
        const res = await fetch(`https://ifsc.razorpay.com/${form.ifscCode.toUpperCase()}`);
        if (!res.ok) throw new Error('not found');
        const data = await res.json();
        if (!cancelled) {
          onChange({
            bankName: `${data.BANK}, ${data.BRANCH}`,
            ifscCode: form.ifscCode.toUpperCase(),
          });
        }
      } catch {
        if (!cancelled) onChange({ bankName: '' });
      } finally {
        if (!cancelled) setIfscLoading(false);
      }
    };
    fetchIfsc();
  }, [form.ifscCode]);

  const schemaOk = step6Schema.safeParse({
    accountHolderName: form.accountHolderName,
    accountNumber: form.accountNumber,
    confirmAccountNumber: form.confirmAccountNumber,
    ifscCode: form.ifscCode,
    accountType: form.accountType,
  }).success;

  const canNext = schemaOk && Boolean(files.cancelledCheque);

  const maskedDisplay =
    maskAccount && form.accountNumber.length > 4
      ? '•'.repeat(form.accountNumber.length - 4) + form.accountNumber.slice(-4)
      : form.accountNumber;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Bank account for payouts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Earnings will be transferred to this account every week
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        ℹ️ Your bank details are encrypted and only used for processing payouts.
      </div>

      <div>
        <Label htmlFor="accountHolder">Account Holder Name</Label>
        <Input
          id="accountHolder"
          value={form.accountHolderName}
          onChange={(e) => onChange({ accountHolderName: e.target.value })}
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor="accountNumber">Bank Account Number</Label>
        <Input
          id="accountNumber"
          inputMode="numeric"
          value={maskedDisplay}
          onFocus={() => setMaskAccount(false)}
          onBlur={() => setMaskAccount(true)}
          onChange={(e) => onChange({ accountNumber: e.target.value.replace(/\D/g, '') })}
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor="confirmAccount">Confirm Account Number</Label>
        <Input
          id="confirmAccount"
          inputMode="numeric"
          value={form.confirmAccountNumber}
          onChange={(e) => onChange({ confirmAccountNumber: e.target.value.replace(/\D/g, '') })}
          className={cn(
            'mt-1',
            form.confirmAccountNumber &&
              form.accountNumber !== form.confirmAccountNumber &&
              'border-red-400',
          )}
        />
        {form.confirmAccountNumber && form.accountNumber !== form.confirmAccountNumber ? (
          <p className="mt-1 text-xs text-red-500">Account numbers must match</p>
        ) : null}
      </div>

      <div>
        <Label htmlFor="ifsc">IFSC Code</Label>
        <div className="relative mt-1">
          <Input
            id="ifsc"
            value={form.ifscCode}
            onChange={(e) => onChange({ ifscCode: e.target.value.toUpperCase().slice(0, 11) })}
            placeholder="e.g. SBIN0001234"
            className="uppercase"
          />
          {ifscLoading ? (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : null}
        </div>
        {form.bankName ? (
          <p className="mt-1 text-xs font-medium text-green-600">✓ {form.bankName}</p>
        ) : null}
      </div>

      <div>
        <Label>Account Type</Label>
        <div className="mt-2 flex gap-2">
          {([
            { value: 'current' as AccountType, label: 'Current Account' },
            { value: 'savings' as AccountType, label: 'Savings Account' },
          ]).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange({ accountType: opt.value })}
              className={cn(
                'flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium',
                form.accountType === opt.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-white',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Cancelled Cheque</Label>
        <p className="mb-1 text-xs text-muted-foreground">
          Upload a scanned copy of a cancelled cheque for verification
        </p>
        <FileUploadZone
          value={files.cancelledCheque}
          onChange={(f) => onFilesChange({ cancelledCheque: f })}
        />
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

export default Step6Bank;
