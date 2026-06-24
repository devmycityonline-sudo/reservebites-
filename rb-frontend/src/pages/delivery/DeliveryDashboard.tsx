import DeliveryRequireAuth from '@/components/auth/DeliveryRequireAuth';
import DeliveryAgentHome from '@/pages/delivery-agent/DeliveryAgentHome';

const DeliveryDashboard = () => (
  <DeliveryRequireAuth>
    <DeliveryAgentHome />
  </DeliveryRequireAuth>
);

export default DeliveryDashboard;
