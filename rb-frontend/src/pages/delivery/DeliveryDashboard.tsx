import RequireAuth from '@/components/auth/RequireAuth';
import DeliveryAgentHome from '@/pages/delivery-agent/DeliveryAgentHome';

const DeliveryDashboard = () => (
  <RequireAuth redirectTo="/delivery/login">
    <DeliveryAgentHome />
  </RequireAuth>
);

export default DeliveryDashboard;
