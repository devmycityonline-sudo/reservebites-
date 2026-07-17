import { Navigate } from 'react-router-dom';

/** Legacy route — subscription overview lives under Account settings. */
const OwnerBillingOverview = () => (
  <Navigate to="/restaurant-panel/account?tab=subscription" replace />
);

export default OwnerBillingOverview;
