import { Link } from 'react-router-dom';

import StaticPageShell from '@/components/layout/StaticPageShell';

const POSTS = [
  {
    title: 'How live kitchen displays keep takeaway tokens moving',
    blurb:
      'A look at bump workflows, status sync, and why shared ticket numbers across channels matter on a busy Friday night.',
    tag: 'Operations',
  },
  {
    title: 'Choosing delivery vs takeaway vs dine-in on ReserveBites',
    blurb:
      'Guest-facing guidance on modes, tracking, and when a reservation or walk-in queue is the better path.',
    tag: 'Guests',
  },
  {
    title: 'Partner checklist: going live with POS and KDS',
    blurb:
      'Branch setup, staff permissions, SaaS live-ops, and the first week of orders — a practical onboarding outline.',
    tag: 'Partners',
  },
] as const;

const BlogPage = () => (
  <StaticPageShell
    title="Blog"
    subtitle="Product notes, restaurant operations tips, and updates from the ReserveBites team."
  >
    <section className="space-y-3">
      <h2>Latest notes</h2>
      <p>
        Full articles will publish here as we expand the editorial calendar. Until then, these
        previews describe themes we are actively writing about.
      </p>
    </section>

    <section className="space-y-6">
      {POSTS.map((post) => (
        <article key={post.title} className="border-b border-border pb-6 last:border-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{post.tag}</p>
          <h2 className="mt-2 !text-lg">{post.title}</h2>
          <p className="mt-2 text-muted-foreground">{post.blurb}</p>
        </article>
      ))}
    </section>

    <section className="space-y-3">
      <h2>Stay in the loop</h2>
      <p>
        For account or order help, use the{' '}
        <Link to="/help" className="font-medium text-primary hover:underline">
          Help Center
        </Link>
        . Restaurant partners can start at{' '}
        <Link to="/restaurant" className="font-medium text-primary hover:underline">
          Partner with Us
        </Link>
        .
      </p>
    </section>
  </StaticPageShell>
);

export default BlogPage;
