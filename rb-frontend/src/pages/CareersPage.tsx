import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

const CareersPage = () => (
  <StaticPageShell
    title="Careers"
    subtitle="Join the team building ordering, reservations, and restaurant operations for ReserveBites."
  >
    <section className="space-y-3">
      <h2>Why ReserveBites</h2>
      <p>
        We ship product that kitchens, captains, delivery partners, and diners use every day. Roles
        here span product engineering, restaurant success, city operations, and support — always
        close to real storefront feedback.
      </p>
    </section>

    <section className="space-y-3">
      <h2>Open directions</h2>
      <p>We periodically hire across:</p>
      <ul>
        <li>Full-stack / mobile engineers (ordering, payments, realtime ops)</li>
        <li>Restaurant partnership and onboarding specialists</li>
        <li>City operations and delivery partner support</li>
        <li>Customer support and trust &amp; safety</li>
      </ul>
      <p>
        There may not be a public listing for every role at all times. Share a short note about the
        team you want to join and a résumé or portfolio.
      </p>
    </section>

    <section className="space-y-3">
      <h2>How to apply</h2>
      <p>
        Email <span className="font-medium">careers@reservebites.com</span> with the subject line
        “Careers — [Role]”. Include your city, relevant experience, and links to work samples where
        useful.
      </p>
      <p className="text-sm text-muted-foreground">
        This page is informational. Applying does not create an employment contract. We respond to
        shortlisted candidates as openings move forward.
      </p>
    </section>

    <section className="space-y-3">
      <h2>Equal opportunity</h2>
      <p>
        ReserveBites considers applicants without regard to caste, religion, gender, disability, or
        other protected characteristics under applicable Indian law.
      </p>
      <p>
        Curious about the product first? Explore{' '}
        <Link to="/about" className="font-medium text-primary hover:underline">
          About Us
        </Link>{' '}
        or browse restaurants on the{' '}
        <Link to="/" className="font-medium text-primary hover:underline">
          home page
        </Link>
        .
      </p>
    </section>
  </StaticPageShell>
);

export default CareersPage;
