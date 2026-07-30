import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

/**
 * Template Privacy Policy for product UI. Replace with counsel-approved text before relying
 * on this as a binding privacy notice in production markets.
 */
const PrivacyPolicyPage = () => (
  <StaticPageShell
    title="Privacy Policy"
    subtitle="How ReserveBites collects, uses, and protects personal information when you use our apps and websites."
  >
    <section className="space-y-3">
      <h2>1. Scope</h2>
      <p>
        This Privacy Policy describes practices for the ReserveBites customer experience, restaurant
        partner portals, staff tools, delivery-partner tools, and related sites operated by
        ReserveBites. By using the service you acknowledge this notice. It is a product placeholder
        pending formal legal review for your jurisdiction.
      </p>
    </section>

    <section className="space-y-3">
      <h2>2. Information we collect</h2>
      <ul>
        <li>
          <strong>Account data</strong> — name, phone number, email, profile photo, and login
          identifiers (including Google sign-in where enabled).
        </li>
        <li>
          <strong>Order &amp; booking data</strong> — cart contents, delivery addresses, reservation
          details, payment status, and order history.
        </li>
        <li>
          <strong>Device &amp; usage data</strong> — app or browser type, approximate location when
          you allow it (for nearby restaurants and delivery zones), and diagnostics needed to run
          the service.
        </li>
        <li>
          <strong>Partner &amp; staff data</strong> — restaurant registration details, GST-related
          fields where provided, staff usernames, and role permissions.
        </li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>3. How we use information</h2>
      <ul>
        <li>Fulfil orders, reservations, walk-in queues, and payments</li>
        <li>Show relevant restaurants, offers, and delivery estimates</li>
        <li>Provide support, fraud prevention, and service communications</li>
        <li>Operate restaurant live-ops tools (orders, KDS, POS, settlements)</li>
        <li>Meet legal, tax, and accounting obligations</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>4. Sharing</h2>
      <p>We share data only as needed to run the platform, for example:</p>
      <ul>
        <li>With the restaurant fulfilling your order or reservation</li>
        <li>With delivery partners assigned to a delivery order</li>
        <li>With payment processors (e.g. Razorpay) to complete or refund payments</li>
        <li>With infrastructure providers hosting the service, under confidentiality terms</li>
        <li>When required by law or to protect users, restaurants, or ReserveBites</li>
      </ul>
      <p>We do not sell personal information as a standalone product.</p>
    </section>

    <section className="space-y-3">
      <h2>5. Retention &amp; security</h2>
      <p>
        We retain account and order records for as long as needed for service, dispute resolution,
        and legal retention (including tax records). We use access controls, encrypted transport
        (HTTPS), and operational monitoring. No method of transmission is perfectly secure.
      </p>
    </section>

    <section className="space-y-3">
      <h2>6. Your choices</h2>
      <ul>
        <li>Update profile and address details in your account settings</li>
        <li>Control location permissions in your browser or device settings</li>
        <li>Request access or deletion where applicable law provides that right</li>
      </ul>
      <p>
        Contact <span className="font-medium">privacy@reservebites.com</span> for privacy requests,
        or see the{' '}
        <Link to="/help" className="font-medium text-primary hover:underline">
          Help Center
        </Link>
        .
      </p>
    </section>

    <section className="space-y-3">
      <h2>7. Children</h2>
      <p>
        ReserveBites is not directed at children under 18. If you believe a minor has created an
        account, contact us so we can take appropriate action.
      </p>
    </section>

    <section className="space-y-3">
      <h2>8. Changes</h2>
      <p>
        We may update this policy from time to time. The “Last updated” date at the top of this page
        will change when we do. Continued use after an update constitutes acceptance of the revised
        notice where permitted by law.
      </p>
    </section>
  </StaticPageShell>
);

export default PrivacyPolicyPage;
