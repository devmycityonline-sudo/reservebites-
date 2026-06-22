import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { submitOwnerRegistration } from '@/services/ownerRegisterService';
import type { BranchFormData, Step1Data, Step2Data } from '@/types/restaurantRegister';
import { defaultOperatingHours } from '@/types/restaurantRegister';
import BranchCard from './BranchCard';

const emptyBranch = (restaurantHours: Step2Data['operating_hours']): BranchFormData => ({
  name: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  google_maps_link: '',
  same_as_restaurant_hours: true,
  operating_hours: restaurantHours,
});

type Step3BranchesProps = {
  step1: Step1Data;
  step2: Step2Data;
  onBack: () => void;
};

const Step3Branches = ({ step1, step2, onBack }: Step3BranchesProps) => {
  const navigate = useNavigate();
  const [branches, setBranches] = useState<BranchFormData[]>([
    { ...emptyBranch(step2.operating_hours), name: 'Main Branch' },
  ]);
  const [errors, setErrors] = useState<Record<number, Partial<Record<keyof BranchFormData, string>>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const validate = () => {
    const nextErrors: typeof errors = {};
    branches.forEach((branch, index) => {
      const branchErrors: Partial<Record<keyof BranchFormData, string>> = {};
      (['name', 'address_line1', 'city', 'state', 'pincode'] as const).forEach((field) => {
        if (!String(branch[field] || '').trim()) {
          branchErrors[field] = 'This field is required.';
        }
      });
      if (Object.keys(branchErrors).length) nextErrors[index] = branchErrors;
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitOwnerRegistration(step1, step2, branches);
      navigate('/restaurant/register/success', { state: { email: step1.email } });
    } catch (err) {
      setSubmitError(axios.isAxiosError(err) ? err.response?.data?.detail || 'Submission failed.' : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {branches.map((branch, index) => (
        <BranchCard
          key={index}
          index={index}
          branch={branch}
          restaurantHours={step2.operating_hours}
          isPrimary={index === 0}
          errors={errors[index]}
          onChange={(next) => {
            const copy = [...branches];
            copy[index] = next;
            setBranches(copy);
          }}
          onRemove={
            index > 0
              ? () => setBranches((prev) => prev.filter((_, i) => i !== index))
              : undefined
          }
        />
      ))}

      {branches.length < 10 ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setBranches((prev) => [...prev, emptyBranch(step2.operating_hours)])}
        >
          + Add Another Branch
        </Button>
      ) : null}

      {submitError ? <p className="text-sm text-red-500">{submitError}</p> : null}

      <div className="flex gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" className="flex-1 bg-[#FF4500] text-white hover:bg-[#e63e00]" disabled={submitting} onClick={handleSubmit}>
          {submitting ? 'Submitting...' : 'Submit for Review'}
        </Button>
      </div>
    </div>
  );
};

export default Step3Branches;
