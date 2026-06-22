import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';

import SuccessScreen from '@/components/restaurant-auth/SuccessScreen';

const RestaurantPartnerSuccess = () => {
  const location = useLocation();
  const email =
    (location.state as { email?: string } | null)?.email ||
    new URLSearchParams(location.search).get('email') ||
    'your email';

  return (
    <div className="min-h-screen w-full bg-[#f8f6f4]">
      <header className="border-b border-border bg-white px-5 py-4 sm:px-8 lg:px-12">
        <div className="flex items-center gap-3">
          <Link
            to="/restaurant/register"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Sparkles className="h-3.5 w-3.5 text-white" />
            </span>
            <p className="font-heading text-base font-bold">ReserveBites</p>
          </div>
        </div>
      </header>

      <div className="w-full px-5 py-12 sm:px-8 lg:px-12">
        <div className="w-full rounded-3xl border border-border bg-white p-8 shadow-lg sm:p-12">
          <SuccessScreen email={email} />
        </div>
      </div>
    </div>
  );
};

export default RestaurantPartnerSuccess;
