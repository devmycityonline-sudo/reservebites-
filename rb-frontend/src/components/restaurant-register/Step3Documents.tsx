import { useEffect, useState } from 'react';

import DocumentsChecklist from '@/components/restaurant-register/DocumentsChecklist';
import DocumentUploadCard from '@/components/restaurant-register/DocumentUploadCard';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';

type Props = {
  form: PartnerRegisterForm;
  files: PartnerRegisterFiles;
  docCompletion: Record<string, boolean>;
  onChange: (patch: Partial<PartnerRegisterForm>) => void;
  onFiles: (patch: Partial<PartnerRegisterFiles>) => void;
  previewUrls?: {
    fssaiDocument: string | null;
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

const Step3Documents = ({
  form,
  files,
  docCompletion,
  onChange,
  onFiles,
  previewUrls = null,
  onClearPreviewUrl,
}: Props) => {
  const [ifscInfo, setIfscInfo] = useState('');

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
  }, [form.ifscCode]);

  return (
    <div>
      <div className="mb-5 lg:hidden">
        <DocumentsChecklist completed={docCompletion} />
      </div>
      <FormSectionCard icon="📄" title="FSSAI License" desc="Food Safety and Standards Authority of India">
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            value={form.fssaiNumber}
            onChange={(e) => onChange({ fssaiNumber: e.target.value.replace(/\D/g, '').slice(0, 14) })}
            placeholder="FSSAI License Number*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            type="date"
            value={form.fssaiExpiry}
            onChange={(e) => onChange({ fssaiExpiry: e.target.value })}
            className="border-0 border-b border-gray-200 py-2"
          />
        </div>
        <div className="mt-4">
          <DocumentUploadCard
            title="Upload FSSAI License Document*"
            file={files.fssaiDocument}
            previewUrl={previewUrls?.fssaiDocument}
            onClearPreview={() => onClearPreviewUrl?.('fssaiDocument')}
            onFile={(f) => onFiles({ fssaiDocument: f })}
          />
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
          <input
            value={form.panNumber}
            onChange={(e) => onChange({ panNumber: e.target.value.toUpperCase().slice(0, 10) })}
            placeholder="PAN Number*"
            className="border-0 border-b border-gray-200 py-2 uppercase outline-none focus:border-primary"
          />
          <input
            value={form.ownerNameOnPan}
            onChange={(e) => onChange({ ownerNameOnPan: e.target.value })}
            placeholder="Owner name as on PAN*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
        </div>
        <div className="mt-4">
          <DocumentUploadCard
            title="Upload PAN Card*"
            file={files.panDocument}
            previewUrl={previewUrls?.panDocument}
            onClearPreview={() => onClearPreviewUrl?.('panDocument')}
            onFile={(f) => onFiles({ panDocument: f })}
          />
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🏦" title="Bank account for payouts">
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          🔒 Used only for weekly payouts. Encrypted and secure.
        </div>
        <input
          value={form.accountHolderName}
          onChange={(e) => onChange({ accountHolderName: e.target.value })}
          placeholder="Account Holder Name*"
          className="mb-4 w-full border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            value={form.accountNumber}
            onChange={(e) => onChange({ accountNumber: e.target.value.replace(/\D/g, '') })}
            placeholder="Account Number*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
          <input
            value={form.confirmAccountNumber}
            onChange={(e) => onChange({ confirmAccountNumber: e.target.value.replace(/\D/g, '') })}
            placeholder="Confirm Account Number*"
            className="border-0 border-b border-gray-200 py-2 outline-none focus:border-primary"
          />
        </div>
        <input
          value={form.ifscCode}
          onChange={(e) => onChange({ ifscCode: e.target.value.toUpperCase().slice(0, 11) })}
          placeholder="IFSC Code*"
          className="mt-4 w-full border-0 border-b border-gray-200 py-2 uppercase outline-none focus:border-primary"
        />
        {ifscInfo ? <p className="mt-1 text-sm text-green-600">{ifscInfo}</p> : null}
        <div className="mt-4 flex gap-4 text-sm">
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
        <div className="mt-4">
          <DocumentUploadCard
            title="Upload Cancelled Cheque*"
            file={files.cancelledCheque}
            previewUrl={previewUrls?.cancelledCheque}
            onClearPreview={() => onClearPreviewUrl?.('cancelledCheque')}
            onFile={(f) => onFiles({ cancelledCheque: f })}
          />
          <p className="mt-1 text-xs text-muted-foreground">Upload scanned copy of a cancelled cheque</p>
        </div>
      </FormSectionCard>

      <FormSectionCard icon="🧾" title="GST Details (Optional)">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.showGst}
            onChange={(e) => onChange({ showGst: e.target.checked })}
          />
          I have a GST number
        </label>
        {form.showGst ? (
          <div className="mt-4 space-y-4">
            <input
              value={form.gstNumber}
              onChange={(e) => onChange({ gstNumber: e.target.value.toUpperCase().slice(0, 15) })}
              placeholder="GST Number"
              className="w-full border-0 border-b border-gray-200 py-2 uppercase outline-none focus:border-primary"
            />
            <DocumentUploadCard
              title="Upload GST Certificate"
              file={files.gstDocument}
              previewUrl={previewUrls?.gstDocument}
              onClearPreview={() => onClearPreviewUrl?.('gstDocument')}
              onFile={(f) => onFiles({ gstDocument: f })}
            />
          </div>
        ) : null}
      </FormSectionCard>

      <FormSectionCard icon="🏢" title="Business Type">
        <div className="flex flex-wrap gap-2">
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
      </FormSectionCard>
    </div>
  );
};

export default Step3Documents;
