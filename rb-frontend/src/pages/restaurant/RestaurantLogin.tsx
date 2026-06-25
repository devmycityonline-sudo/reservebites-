import { useNavigate } from 'react-router-dom';

import LoginOtp from '@/components/restaurant-auth/LoginOtp';
import { syncOwnerSessionFromAuthUser } from '@/services/restaurantService';

const RestaurantLogin = () => {
  const navigate = useNavigate();

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50/80 via-[#f8f6f4] to-white px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-16 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -left-20 bottom-12 h-64 w-64 rounded-full bg-orange-200/30 blur-3xl" />
      </div>
      <div className="relative w-full max-w-[460px] rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-6 flex justify-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">
            RB
          </span>
        </div>

        <LoginOtp
          onSwitchRegister={() => navigate('/restaurant/register')}
          onResubmit={(email) => navigate('/restaurant/register', { state: { email } })}
          onAuthenticated={(user) => syncOwnerSessionFromAuthUser(user)}
        />
      </div>
    </div>
  );
};

export default RestaurantLogin;
