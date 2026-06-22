import { Link } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';

const PartnerHeader = () => (
  <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0f0f0f]/90 backdrop-blur-xl">
    <div className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
      <div className="flex items-center gap-4">
        <Link
          to="/"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <Link to="/restaurant/register" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary">
            <Sparkles className="h-4 w-4 text-white" />
          </span>
          <div>
            <p className="font-heading text-base font-bold leading-none text-white sm:text-lg">ReserveBites</p>
            <p className="text-[10px] font-medium uppercase tracking-widest text-white/50">For Business</p>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <Link
          to="/restaurant/login"
          className="hidden rounded-full border border-white/20 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 sm:inline-flex"
        >
          Partner Login
        </Link>
        <Link
          to="/restaurant/register/apply"
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-primary/30 transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          Get Started
        </Link>
      </div>
    </div>
  </header>
);

export default PartnerHeader;
