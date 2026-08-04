import { useNavigate, useSearchParams } from 'react-router-dom';

import AuthSplitLayout from '@/components/auth/AuthSplitLayout';
import { restaurantLoginSlides } from '@/components/auth/authShowcaseSlides';
import LoginOtp from '@/components/restaurant-auth/LoginOtp';
import { syncOwnerSessionFromAuthUser } from '@/services/restaurantService';

const RestaurantLogin = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('session') === 'expired';

  return (
    <AuthSplitLayout
      slides={restaurantLoginSlides}
      brandHref="/restaurant"
      brandLabel="ReserveBites Partner"
      accent="orange"
    >
      <div className="rounded-2xl border border-white/80 bg-white/95 p-7 shadow-xl backdrop-blur sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-sm font-bold text-white shadow-md shadow-orange-500/25">
            RB
          </span>
          <div>
            <p className="text-sm font-semibold text-orange-600">Restaurant partner</p>
            <h1 className="text-xl font-bold text-slate-900">Sign in to your panel</h1>
          </div>
        </div>

        {sessionExpired ? (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            Your session expired. Sign in again to continue.
          </div>
        ) : null}

        <LoginOtp
          onSwitchRegister={() => navigate('/restaurant/register')}
          onResubmit={(email) => navigate('/restaurant/register', { state: { email } })}
          onAuthenticated={(user) => syncOwnerSessionFromAuthUser(user)}
        />
      </div>
    </AuthSplitLayout>
  );
};

export default RestaurantLogin;
