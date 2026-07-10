import { Link } from 'react-router-dom';
import { LockKeyhole, Monitor } from 'lucide-react';

import { Button } from '@/components/ui/button';

type PosAccessDeniedProps = {
  backPath?: string;
  backLabel?: string;
};

const PosAccessDenied = ({
  backPath = '/restaurant-staff',
  backLabel = 'Back to staff dashboard',
}: PosAccessDeniedProps) => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-white to-orange-50/40 p-6">
      <div className="w-full max-w-md rounded-3xl border border-orange-100 bg-white p-8 text-center shadow-lg shadow-orange-100/50">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-orange-50 text-orange-500">
          <LockKeyhole className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-slate-900">POS is not enabled for you</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Point of Sale is only available to staff with the <strong>POS</strong> permission — usually
          managers and front-of-house roles. You can still use the modules shown in your staff menu.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Monitor className="h-4 w-4" />
          <span>Ask your restaurant owner to turn on POS under Staff Management if you need it.</span>
        </div>
        <Button asChild className="mt-6 w-full rounded-xl">
          <Link to={backPath}>{backLabel}</Link>
        </Button>
      </div>
    </div>
  );
};

export default PosAccessDenied;
