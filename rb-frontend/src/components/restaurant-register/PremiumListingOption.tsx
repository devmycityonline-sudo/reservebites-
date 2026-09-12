import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import { premiumListingApi } from '@/services/premiumListingApi';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
};

const PremiumListingOption = ({ checked, onChange }: Props) => {
  const [durationDays, setDurationDays] = useState(30);

  useEffect(() => {
    let cancelled = false;
    premiumListingApi
      .getPublicConfig()
      .then((config) => {
        if (!cancelled && config.duration_days > 0) {
          setDurationDays(config.duration_days);
        }
      })
      .catch(() => {
        /* keep default copy */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <FormSectionCard icon="⭐" title="Premium Listing (optional)">
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-orange-100 bg-gradient-to-br from-orange-50/80 to-white p-4 transition-colors hover:border-orange-200">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-orange-500" aria-hidden />
            Add Premium Listing when I go live
          </span>
          <span className="mt-1 block text-sm text-slate-600">
            Get a Featured badge, higher rank in search, and more visibility on the ReserveBites app.
          </span>
          <span className="mt-2 block text-xs text-slate-500">
            Starts automatically after your application is approved. Includes {durationDays} days of premium
            visibility. You can manage or renew later from Plans &amp; Billing.
          </span>
        </span>
      </label>
    </FormSectionCard>
  );
};

export default PremiumListingOption;
