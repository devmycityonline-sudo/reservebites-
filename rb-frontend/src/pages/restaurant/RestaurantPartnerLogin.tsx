import { Link, useNavigate } from 'react-router-dom';

import AuthToggle from '@/components/restaurant-auth/AuthToggle';
import LoginOtp from '@/components/restaurant-auth/LoginOtp';
import PartnerFormShell from '@/components/restaurant-auth/PartnerFormShell';

const RestaurantPartnerLogin = () => {
  const navigate = useNavigate();

  return (
    <PartnerFormShell
      variant="login"
      title="Partner login"
      subtitle="Sign in with your registered email and OTP to access your dashboard."
      sideTitle="Access your restaurant dashboard"
      sideDescription="Manage orders, menu, staff, and analytics from your partner portal."
    >
      <AuthToggle
        mode="login"
        onChange={(mode) => {
          if (mode === 'register') navigate('/restaurant/register/apply');
        }}
      />
      <h3 className="font-heading text-xl font-bold text-foreground">Welcome back</h3>
      <p className="mt-1 text-sm text-muted-foreground">Login to your restaurant dashboard</p>
      <div className="mt-6">
        <LoginOtp />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New restaurant?{' '}
        <Link to="/restaurant/register/apply" className="font-semibold text-primary hover:underline">
          Start registration
        </Link>
      </p>
    </PartnerFormShell>
  );
};

export default RestaurantPartnerLogin;
