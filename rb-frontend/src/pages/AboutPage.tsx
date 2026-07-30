import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

const AboutPage = () => (
  <StaticPageShell
    title="About Us"
    subtitle="ReserveBites connects diners with restaurants across delivery, takeaway, dine-in, drive-through, and reservations."
  >
    <section className="space-y-3">
      <h2>Who we are</h2>
      <p>
        ReserveBites is a food-ordering and hospitality platform built for Indian cities. We help
        guests discover restaurants, place orders, book tables, and track fulfillment — while giving
        restaurant teams POS, kitchen display, staff tools, and live operations in one place.
      </p>
    </section>

    <section className="space-y-3">
      <h2>What we offer guests</h2>
      <ul>
        <li>Delivery, takeaway, dine-in reservations, walk-in queue, and drive-through ordering</li>
        <li>Order tracking, support tickets, reviews, and saved restaurants</li>
        <li>Offers and deals from participating restaurants and the ReserveBites marketplace</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>What we offer restaurants</h2>
      <ul>
        <li>Multi-branch menus, live orders / KDS, POS, kiosk, and table management</li>
        <li>Staff access with module permissions and branch-scoped logins</li>
        <li>Settlements, analytics, and subscription plans for live operations</li>
      </ul>
    </section>

    <section className="space-y-3">
      <h2>Our approach</h2>
      <p>
        We focus on reliable ordering flows, clear status updates for kitchens and customers, and
        practical tools for floor staff. Product decisions favour real restaurant operations over
        novelty features.
      </p>
    </section>

    <section className="space-y-3">
      <h2>Get in touch</h2>
      <p>
        For partnership enquiries visit{' '}
        <Link to="/restaurant" className="font-medium text-primary hover:underline">
          Partner with Us
        </Link>
        . For account help, open the{' '}
        <Link to="/help" className="font-medium text-primary hover:underline">
          Help Center
        </Link>
        .
      </p>
    </section>
  </StaticPageShell>
);

export default AboutPage;
