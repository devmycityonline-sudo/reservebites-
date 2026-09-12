import { useEffect, useState } from 'react';

import DocumentsChecklist, {
  type DocCompletionStatus,
} from '@/components/restaurant-register/DocumentsChecklist';
import DocumentUploadCard from '@/components/restaurant-register/DocumentUploadCard';
import FormField from '@/components/restaurant-register/FormField';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import PremiumListingOption from '@/components/restaurant-register/PremiumListingOption';
import type { RegisterFieldErrors } from '@/lib/registerValidation';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

type Props = {
  form: PartnerRegisterForm;
  files: PartnerRegisterFiles;
  docCompletion: Record<string, DocCompletionStatus>;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
  onFiles: (patch: Partial<PartnerRegisterFiles>) => void;
  onUploadReject?: (field: string, message: string) => void;
  fieldErrors: RegisterFieldErrors;
  previewUrls?: {
    fssaiDocument: string | null;
    aadharDocument: string | null;
    panDocument: string | null;
    gstDocument: string | null;
    cancelledCheque: string | null;
  } | null;
  onClearPreviewUrl?: (key: string) => void;
};

const BUSINESS_TYPES = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'private_limited', label: 'Private Limited' },
  { value: 'llp', label: 'LLP' },
] as const;

const inputClass =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15';

const Step3Documents = ({
  form,
  files,
  docCompletion,
  onChange,
  onFiles,
  onUploadReject,
  fieldErrors,
  previewUrls = null,
  onClearPreviewUrl,
}: Props) => {
  const [ifscInfo, setIfscInfo] = useState('');
  const [gstBlurError, setGstBlurError] = useState('');

  useEffect(() => {
    if (form.ifscCode.length !== 11) {
      setIfscInfo('');
      return;
    }
    let cancelled = false;
    fetch(`https://ifsc.razorpay.com/${form.ifscCode.toUpperCase()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.BANK) {
          setIfscInfo(`✓ ${d.BANK}, ${d.BRANCH || d.CITY || ''}`);
          onChange({ bankName: d.BANK });
        }
      })
      .catch(() => {
        if (!cancelled) setIfscInfo('');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.ifscCode]);

  return (
    <div>
      <div className="mb-5 lg:hidden">
        <DocumentsChecklist completed={docCompletion} />
      </div>

      <FormSectionCard icon="🪪" title="Aadhaar Card" desc="Owner identity verification">
        <FormField label="Aadhaar number" htmlFor="aadharNumber" error={fieldErrors.aadharNumber} required>
          <input
            id="aadharNumber"
            value={form.aadharNumber}
            onChange={(e) => onChange({ aadharNumber: e.target.value.replace(/\D/g, '').slice(0, 12) })}
            placeholder="Enter 12-digit Aadhaar number"
            className={inputClass}
          />
        </FormField>
        <div className="mt-4" data-field="aadharDocument">
          <FormField label="Aadhaar card document" error={fieldErrors.aadharDocument} required>
            <DocumentUploadCard
              title="Upload Aadhaar Card"
              file={files.aadharDocument}
              previewUrl={previewUrls?.aadharDocument}
              onClearPreview={() => onClearPreviewUrl?.('aadharDocument')}
              onFile={(f) => onFiles({ aadharDocument: f })}
              onReject={(message) => onUploadReject?.('aadharDocument', message)}
            />
            <p className="mt-1 text-xs text-muted-foreground">Upload front side of owner&apos;s Aadhaar card (JPG, PNG, or PDF)</p>
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="📄" title="FSSAI License" desc="Optional — Food Safety and Standards Authority of India">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="FSSAI license number" htmlFor="fssaiNumber" error={fieldErrors.fssaiNumber}>
            <input
              id="fssaiNumber"
              value={form.fssaiNumber}
              onChange={(e) => onChange({ fssaiNumber: e.target.value.replace(/\D/g, '').slice(0, 14) })}
              placeholder="Enter 14-digit FSSAI number (optional)"
              className={inputClass}
            />
          </FormField>
          <FormField label="FSSAI expiry date" htmlFor="fssaiExpiry" error={fieldErrors.fssaiExpiry}>
            <input
              id="fssaiExpiry"
              type="date"
              min={new Date().toISOString().split('T')[0]}
              value={form.fssaiExpiry}
              onChange={(e) => onChange({ fssaiExpiry: e.target.value })}
              placeholder="Select expiry date"
              className={inputClass}
            />
          </FormField>
        </div>
        <div className="mt-4" data-field="fssaiDocument">
          <FormField label="FSSAI document" error={fieldErrors.fssaiDocument}>
            <DocumentUploadCard
              title="Upload FSSAI License Document"
              file={files.fssaiDocument}
              previewUrl={previewUrls?.fssaiDocument}
              onClearPreview={() => onClearPreviewUrl?.('fssaiDocument')}
              onFile={(f) => onFiles({ fssaiDocument: f })}
              onReject={(message) => onUploadReject?.('fssaiDocument', message)}
            />
          </FormField>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Don&apos;t have FSSAI?{' '}
          <a href="https://fssai.gov.in" target="_blank" rel="noreferrer" className="text-primary hover:underline">
            Apply at fssai.gov.in →
          </a>
        </p>
      </FormSectionCard>

      <FormSectionCard icon="🪪" title="PAN Card">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="PAN number" htmlFor="panNumber" error={fieldErrors.panNumber} required>
            <input
              id="panNumber"
              value={form.panNumber}
              onChange={(e) => onChange({ panNumber: e.target.value.toUpperCase().slice(0, 10) })}
              placeholder="e.g. ABCDE1234F"
              className={`${inputClass} uppercase`}
            />
          </FormField>
          <FormField label="Owner name as on PAN" htmlFor="ownerNameOnPan" error={fieldErrors.ownerNameOnPan} required>
            <input
              id="ownerNameOnPan"
              value={form.ownerNameOnPan}
              onChange={(e) => onChange({ ownerNameOnPan: e.target.value })}
              placeholder="Enter name exactly as on PAN card"
              className={inputClass}
            />
          </FormField>
        </div>
        <div className="mt-4" data-field="panDocument">
          <FormField label="PAN card document" error={fieldErrors.panDocument} required>
            <DocumentUploadCard
              title="Upload PAN Card"
              file={files.panDocument}
              previewUrl={previewUrls?.panDocument}
              onClearPreview={() => onClearPreviewUrl?.('panDocument')}
              onFile={(f) => onFiles({ panDocument: f })}
              onReject={(message) => onUploadReject?.('panDocument', message)}
            />
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🏦" title="Bank account for payouts">
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          🔒 Used only for weekly payouts. Encrypted and secure.
        </div>
        <FormField
          label="Account holder name"
          htmlFor="accountHolderName"
          error={fieldErrors.accountHolderName}
          required
          className="mb-4"
        >
          <input
            id="accountHolderName"
            value={form.accountHolderName}
            onChange={(e) => onChange({ accountHolderName: e.target.value })}
            placeholder="Enter name as per bank records"
            className={inputClass}
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Account number" htmlFor="accountNumber" error={fieldErrors.accountNumber} required>
            <input
              id="accountNumber"
              value={form.accountNumber}
              onChange={(e) => onChange({ accountNumber: e.target.value.replace(/\D/g, '').slice(0, 18) })}
              placeholder="Enter bank account number"
              minLength={9}
              maxLength={18}
              inputMode="numeric"
              className={inputClass}
            />
          </FormField>
          <FormField
            label="Confirm account number"
            htmlFor="confirmAccountNumber"
            error={fieldErrors.confirmAccountNumber}
            required
          >
            <input
              id="confirmAccountNumber"
              value={form.confirmAccountNumber}
              onChange={(e) => onChange({ confirmAccountNumber: e.target.value.replace(/\D/g, '').slice(0, 18) })}
              placeholder="Re-enter account number"
              minLength={9}
              maxLength={18}
              inputMode="numeric"
              className={inputClass}
            />
          </FormField>
        </div>
        <FormField label="IFSC code" htmlFor="ifscCode" error={fieldErrors.ifscCode} required className="mt-4">
          <input
            id="ifscCode"
            value={form.ifscCode}
            onChange={(e) => onChange({ ifscCode: e.target.value.toUpperCase().slice(0, 11) })}
            placeholder="e.g. HDFC0001234"
            maxLength={11}
            className={`${inputClass} uppercase`}
          />
          {ifscInfo ? <p className="mt-1 text-sm text-green-600">{ifscInfo}</p> : null}
        </FormField>
        <FormField label="Account type" error={fieldErrors.accountType} required className="mt-4">
          <div data-field="accountType" className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={form.accountType === 'current'}
                onChange={() => onChange({ accountType: 'current' })}
              />
              Current
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={form.accountType === 'savings'}
                onChange={() => onChange({ accountType: 'savings' })}
              />
              Savings
            </label>
          </div>
        </FormField>
        <div className="mt-4" data-field="cancelledCheque">
          <FormField label="Cancelled cheque" error={fieldErrors.cancelledCheque} required>
            <DocumentUploadCard
              title="Upload Cancelled Cheque"
              file={files.cancelledCheque}
              previewUrl={previewUrls?.cancelledCheque}
              onClearPreview={() => onClearPreviewUrl?.('cancelledCheque')}
              onFile={(f) => onFiles({ cancelledCheque: f })}
              onReject={(message) => onUploadReject?.('cancelledCheque', message)}
            />
            <p className="mt-1 text-xs text-muted-foreground">Upload scanned copy of a cancelled cheque</p>
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🧾" title="GST Details" desc="Optional — add if your business is GST registered">
        <FormField label="GST registration">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.showGst}
              onChange={(e) => onChange({ showGst: e.target.checked })}
            />
            I have a GST number
          </label>
        </FormField>
        {form.showGst ? (
          <div className="mt-4 space-y-4">
            <FormField
              label="GST number"
              htmlFor="gstNumber"
              error={fieldErrors.gstNumber || gstBlurError}
            >
              <input
                id="gstNumber"
                value={form.gstNumber}
                onChange={(e) => {
                  setGstBlurError('');
                  onChange({ gstNumber: e.target.value.toUpperCase().slice(0, 15) });
                }}
                onBlur={() => {
                  const value = form.gstNumber.trim().toUpperCase();
                  if (!value) {
                    setGstBlurError(form.showGst ? 'Enter your GST number' : '');
                    return;
                  }
                  setGstBlurError(
                    GSTIN_RE.test(value) ? '' : 'Enter a valid 15-character GST number',
                  );
                }}
                placeholder="Enter 15-character GSTIN"
                className={`${inputClass} uppercase`}
              />
            </FormField>
            <FormField label="GST certificate">
              <DocumentUploadCard
                title="Upload GST Certificate"
                file={files.gstDocument}
                previewUrl={previewUrls?.gstDocument}
                onClearPreview={() => onClearPreviewUrl?.('gstDocument')}
                onFile={(f) => onFiles({ gstDocument: f })}
                onReject={(message) => onUploadReject?.('gstDocument', message)}
              />
            </FormField>
          </div>
        ) : null}
      </FormSectionCard>

      <FormSectionCard icon="🏢" title="Business type">
        <FormField label="Business type" error={fieldErrors.businessType} required>
          <div data-field="businessType" className="flex flex-wrap gap-2">
            {BUSINESS_TYPES.map((bt) => (
              <button
                key={bt.value}
                type="button"
                onClick={() => onChange({ businessType: bt.value })}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-200 ${
                  form.businessType === bt.value
                    ? 'scale-105 bg-primary text-white shadow-md shadow-primary/20'
                    : 'border border-gray-200 bg-white text-foreground hover:border-primary hover:bg-orange-50'
                }`}
              >
                {bt.label}
              </button>
            ))}
          </div>
        </FormField>
      </FormSectionCard>

      <PremiumListingOption
        checked={Boolean(form.wantsPremiumListing)}
        onChange={(wantsPremiumListing) => onChange({ wantsPremiumListing })}
      />
    </div>
  );
};

export default Step3Documents;
