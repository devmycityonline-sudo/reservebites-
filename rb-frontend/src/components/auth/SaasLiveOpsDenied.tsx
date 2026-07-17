import { Link } from 'react-router-dom';
import { CreditCard, LockKeyhole } from 'lucide-react';

import { Button } from '@/components/ui/button';

type SaasLiveOpsDeniedProps = {
  backPath?: string;
  backLabel?: string;
  audience?: 'owner' | 'staff';
};

const SaasLiveOpsDenied = ({
  backPath = '/restaurant-panel',
  backLabel = 'Back to dashboard',
  audience = 'owner',
}: SaasLiveOpsDeniedProps) => {
  const isStaff = audience === 'staff';

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-white to-orange-50/40 p-6">
      <div className="w-full max-w-md rounded-3xl border border-orange-100 bg-white p-8 text-center shadow-lg shadow-orange-100/50">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-orange-50 text-orange-500">
          <LockKeyhole className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-slate-900">Pick a plan to start taking orders</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {isStaff
            ? 'Your restaurant needs an active subscription plan before Live Orders, POS, and KDS can be used. Ask the owner to choose a plan under Plans & Billing.'
            : 'Choose a subscription plan to unlock Live Orders, POS, and KDS. You can still set up branches, menu, and staff in the meantime.'}
        </p>
        {!isStaff ? (
          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <CreditCard className="h-4 w-4" />
            <span>Setup tasks remain available until you activate a plan.</span>
          </div>
        ) : null}
        <div className="mt-6 flex flex-col gap-2">
          {!isStaff ? (
            <>
              <Button asChild className="w-full rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/restaurant-panel/billing/plans">Purchase a plan</Link>
              </Button>
              <Button asChild variant="outline" className="w-full rounded-xl">
                <Link to="/restaurant-panel/billing/addons">Use add-ons only</Link>
              </Button>
            </>
          ) : null}
          <Button asChild variant={isStaff ? 'default' : 'ghost'} className="w-full rounded-xl">
            <Link to={backPath}>{backLabel}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SaasLiveOpsDenied;
