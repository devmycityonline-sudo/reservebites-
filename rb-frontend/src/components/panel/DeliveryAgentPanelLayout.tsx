import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import { deliveryAgentApi } from '@/services/customerApi';
import { deliveryAgentPortalApi } from '@/services/deliveryAgentPortalApi';
import PanelLayout from '@/components/panel/PanelLayout';

type DeliveryAgentPanelLayoutProps = {
  children: React.ReactNode;
};

const DeliveryAgentPanelLayout = ({ children }: DeliveryAgentPanelLayoutProps) => {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const [profileName, setProfileName] = useState(user?.full_name || 'Partner');

  useEffect(() => {
    deliveryAgentPortalApi
      .me()
      .then(({ data }) => {
        if (data.status !== 'approved') {
          navigate('/delivery-agent/dashboard', { replace: true });
        }
      })
      .catch(() => navigate('/delivery-agent/login', { replace: true }));
  }, [navigate]);

  useEffect(() => {
    deliveryAgentApi
      .getProfile()
      .then((res) => setProfileName(res.data.full_name || user?.full_name || 'Partner'))
      .catch(() => setProfileName(user?.full_name || 'Partner'));
  }, [user?.full_name]);

  const handleLogout = () => {
    void logout('/delivery-agent');
  };

  return (
    <PanelLayout
      role="delivery_agent"
      brand="ReserveBites"
      profileName={profileName}
      onLogout={handleLogout}
    >
      {children}
    </PanelLayout>
  );
};

export default DeliveryAgentPanelLayout;
