import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

const linkClass = 'font-medium text-primary hover:underline';

type SitemapGroup = {
  heading: string;
  links: { to: string; label: string }[];
};

const GROUPS: SitemapGroup[] = [
  {
    heading: 'Order modes',
    links: [
      { to: '/delivery', label: 'Delivery' },
      { to: '/takeaway', label: 'Takeaway' },
      { to: '/dine-in', label: 'Dine In' },
      { to: '/drive-through', label: 'Drive Through' },
      { to: '/restaurants', label: 'Browse restaurants' },
      { to: '/search', label: 'Search' },
    ],
  },
  {
    heading: 'Account',
    links: [
      { to: '/orders', label: 'My Orders' },
      { to: '/profile', label: 'Profile' },
      { to: '/reservations', label: 'Reservations' },
      { to: '/saved', label: 'Saved restaurants' },
      { to: '/reviews', label: 'My reviews' },
      { to: '/support-tickets', label: 'Support tickets' },
      { to: '/cart', label: 'Cart' },
    ],
  },
  {
    heading: 'Company & support',
    links: [
      { to: '/about', label: 'About Us' },
      { to: '/careers', label: 'Careers' },
      { to: '/blog', label: 'Blog' },
      { to: '/help', label: 'Help Center' },
      { to: '/privacy', label: 'Privacy Policy' },
      { to: '/terms', label: 'Terms of Service' },
      { to: '/restaurant', label: 'Partner with Us' },
      { to: '/delivery-agent', label: 'Delivery Partner' },
    ],
  },
];

const SitemapPage = () => (
  <StaticPageShell
    title="Sitemap"
    subtitle="Quick links to the main public and customer areas of ReserveBites."
  >
    {GROUPS.map((group) => (
      <section key={group.heading} className="space-y-3">
        <h2>{group.heading}</h2>
        <ul>
          {group.links.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className={linkClass}>
                {item.label}
              </Link>
              <span className="ml-2 text-xs text-muted-foreground">{item.to}</span>
            </li>
          ))}
        </ul>
      </section>
    ))}
    <section className="space-y-3">
      <h2>Home</h2>
      <p>
        <Link to="/" className={linkClass}>
          ReserveBites home
        </Link>
      </p>
    </section>
  </StaticPageShell>
);

export default SitemapPage;
