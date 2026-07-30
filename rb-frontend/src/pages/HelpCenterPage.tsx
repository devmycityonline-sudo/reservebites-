import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

const HelpCenterPage = () => (
  <StaticPageShell
    title="Help Center"
    subtitle="Answers for guests placing orders, tracking food, and managing their ReserveBites account."
  >
    <section className="space-y-3">
      <h2>Orders &amp; tracking</h2>
      <ul>
        <li>
          View active and past orders under{' '}
          <Link to="/orders" className="font-medium text-primary hover:underline">
            My Orders
          </Link>
          .
        </li>
        <li>Use the tracking link from your confirmation for live status and pickup or delivery updates.</li>
        <li>
          Cancellation rules depend on order status — pending orders can often be cancelled from the
          order detail screen; once accepted by the kitchen, contact support.
        </li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>Payments &amp; refunds</h2>
      <ul>
        <li>Supported methods include cash on delivery / pay at restaurant where enabled, and online payment via Razorpay where configured.</li>
        <li>Failed online payments do not create a fulfilled order. Retry from checkout or start a new cart.</li>
        <li>Refunds for paid-then-cancelled orders are processed by restaurant / platform ops according to payment method (online refunds may take several banking days).</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>Account &amp; profile</h2>
      <ul>
        <li>
          Update addresses, phone, and preferences in{' '}
          <Link to="/profile" className="font-medium text-primary hover:underline">
            Profile
          </Link>
          .
        </li>
        <li>Sign in with phone OTP or Google where available on your device.</li>
        <li>
          Open or follow support tickets from{' '}
          <Link to="/support-tickets" className="font-medium text-primary hover:underline">
            Support Tickets
          </Link>
          .
        </li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>Restaurants &amp; delivery partners</h2>
      <ul>
        <li>
          Restaurant owners:{' '}
          <Link to="/restaurant" className="font-medium text-primary hover:underline">
            Partner with Us
          </Link>
          .
        </li>
        <li>
          Delivery partners:{' '}
          <Link to="/delivery-agent" className="font-medium text-primary hover:underline">
            Delivery Partner
          </Link>
          .
        </li>
        <li>Staff members use the branch-specific login URL provided by their restaurant manager.</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>Still need help?</h2>
      <p>
        Email <span className="font-medium">support@reservebites.com</span> with your order number
        (if any), registered phone, and a short description. See also our{' '}
        <Link to="/privacy" className="font-medium text-primary hover:underline">
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link to="/terms" className="font-medium text-primary hover:underline">
          Terms of Service
        </Link>
        .
      </p>
    </section>
  </StaticPageShell>
);

export default HelpCenterPage;
