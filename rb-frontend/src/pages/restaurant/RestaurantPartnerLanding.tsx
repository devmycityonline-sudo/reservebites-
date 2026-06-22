import { Link } from 'react-router-dom';

import PartnerHeader from '@/components/restaurant-auth/PartnerHeader';
import PartnerLandingSections from '@/components/restaurant-auth/PartnerLandingSections';

const RestaurantPartnerLanding = () => (
  <div className="min-h-screen w-full overflow-x-hidden bg-[#f8f6f4]">
    <PartnerHeader />
    <PartnerLandingSections />

    <section className="w-full bg-primary px-5 py-16 text-center sm:px-8 lg:px-12">
      <h2 className="font-heading text-3xl font-bold text-white sm:text-4xl">Ready to grow your restaurant?</h2>
      <p className="mx-auto mt-3 text-white/80 sm:text-lg">
        Start your application today — it takes less than 10 minutes.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <Link
          to="/restaurant/register/apply"
          className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-primary shadow-xl transition-transform hover:scale-[1.02]"
        >
          Register your restaurant
        </Link>
        <Link
          to="/restaurant/login"
          className="inline-flex items-center gap-2 rounded-full border border-white/40 px-8 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        >
          Partner Login
        </Link>
      </div>
    </section>

    <footer className="w-full border-t border-border bg-[#0f0f0f] px-5 py-8 text-center sm:px-8 lg:px-12">
      <p className="font-heading text-lg font-bold text-white">ReserveBites</p>
      <p className="mt-1 text-sm text-white/50">Partner with us · Grow your business · support@reservebites.com</p>
    </footer>
  </div>
);

export default RestaurantPartnerLanding;
