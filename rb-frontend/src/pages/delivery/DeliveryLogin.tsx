import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import PortalLoginCard from '@/components/auth/PortalLoginCard';
import { useAuth } from '@/context/AuthContext';

const DeliveryLogin = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, user } = useAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated && user?.role === 'delivery_agent') {
      navigate('/delivery/dashboard', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, user?.role]);

  return (
    <PortalLoginCard
      title="Delivery Partner Login"
      subtitle="Delivery Partner Portal"
      endpoint="/api/auth/login/delivery/"
      forbiddenMessage="Access denied. This account is not a delivery partner."
      usernameLabel="Email"
      usernamePlaceholder="you@example.com"
      registerPath="/delivery/register"
      registerLabel="Register as delivery partner"
      footerNote="Use the email you registered with. You can log in only after admin approval."
    />
  );
};

export default DeliveryLogin;
