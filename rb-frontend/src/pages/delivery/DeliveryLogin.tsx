import PortalLoginCard from '@/components/auth/PortalLoginCard';

const DeliveryLogin = () => (
  <PortalLoginCard
    title="Delivery Partner Portal"
    subtitle="Delivery Partner Portal"
    endpoint="/api/auth/login/delivery/"
    forbiddenMessage="Access denied. This account is not a delivery partner."
  />
);

export default DeliveryLogin;
