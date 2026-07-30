import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

/**
 * Template Terms of Service for product UI. Replace with counsel-approved terms before
 * treating this as a binding contract in production markets.
 */
const TermsOfServicePage = () => (
  <StaticPageShell
    title="Terms of Service"
    subtitle="The rules that govern use of ReserveBites by guests, restaurants, staff, and delivery partners."
  >
    <section className="space-y-3">
      <h2>1. Agreement</h2>
      <p>
        By accessing or using ReserveBites websites, apps, kiosk, POS, or partner portals, you agree
        to these Terms of Service and our{' '}
        <Link to="/privacy" className="font-medium text-primary hover:underline">
          Privacy Policy
        </Link>
        . If you do not agree, do not use the service. This page is a structured product placeholder
        pending formal legal review.
      </p>
    </section>

    <section className="space-y-3">
      <h2>2. The service</h2>
      <p>
        ReserveBites provides a technology platform that connects diners with restaurants for
        delivery, takeaway, dine-in, reservations, walk-in queues, drive-through, and related
        payments and communications. ReserveBites is not the restaurant preparing your food unless
        expressly stated.
      </p>
    </section>

    <section className="space-y-3">
      <h2>3. Accounts</h2>
      <ul>
        <li>You must provide accurate registration details and keep them updated.</li>
        <li>You are responsible for activity under your account and for safeguarding login credentials and OTPs.</li>
        <li>Restaurant and staff accounts may only be used by authorised personnel of that business.</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>4. Orders, reservations &amp; payments</h2>
      <ul>
        <li>Prices, fees, taxes, and availability are set or configured by restaurants and platform settings and may change.</li>
        <li>An order or reservation is subject to restaurant acceptance and operational capacity.</li>
        <li>Online payments are processed by third-party providers; chargebacks and refunds follow their rules plus restaurant / platform policy.</li>
        <li>Promotions and loyalty benefits apply only as described in each offer’s terms.</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>5. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Abuse, scrape, or disrupt the platform or other users’ experience</li>
        <li>Place fraudulent orders or misuse payment methods</li>
        <li>Harass restaurant staff, delivery partners, or support agents</li>
        <li>Circumvent SaaS, device, or access controls on partner tools</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>6. Restaurant &amp; partner obligations</h2>
      <p>
        Partners must keep menus, hours, allergen information, and fulfilment accurate; honour
        accepted orders where reasonably possible; and comply with food safety, labour, and tax laws.
        Subscription and device entitlements for live operations are governed by the applicable plan
        agreement.
      </p>
    </section>

    <section className="space-y-3">
      <h2>7. Disclaimers &amp; liability</h2>
      <p>
        The platform is provided on an “as available” basis. To the fullest extent permitted by law,
        ReserveBites is not liable for food quality, preparation delays caused by restaurants,
        delivery conditions outside our control, or indirect or consequential damages. Nothing in
        these terms excludes liability that cannot be limited under applicable law.
      </p>
    </section>

    <section className="space-y-3">
      <h2>8. Termination</h2>
      <p>
        We may suspend or terminate access for breach of these terms, fraud risk, or prolonged
        inactivity. You may stop using the service at any time. Provisions that by nature should
        survive (including payment, liability, and dispute terms) will survive termination.
      </p>
    </section>

    <section className="space-y-3">
      <h2>9. Governing law</h2>
      <p>
        These terms are intended to be governed by the laws of India, without regard to conflict of
        law principles, unless mandatory local consumer law requires otherwise. Courts in India
        shall have exclusive jurisdiction subject to those mandatory rights.
      </p>
    </section>

    <section className="space-y-3">
      <h2>10. Contact</h2>
      <p>
        Questions about these terms: <span className="font-medium">legal@reservebites.com</span>.
        Product help:{' '}
        <Link to="/help" className="font-medium text-primary hover:underline">
          Help Center
        </Link>
        .
      </p>
    </section>
  </StaticPageShell>
);

export default TermsOfServicePage;
