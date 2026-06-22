import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Store, UtensilsCrossed } from 'lucide-react';

import { savePartnerApplication } from '@/utils/partnerApplicationStorage';

type SuccessScreenProps = {
  fullName: string;
  restaurantName: string;
  email: string;
};

const SuccessScreen = ({ fullName, restaurantName, email }: SuccessScreenProps) => {
  useEffect(() => {
    savePartnerApplication({ email, restaurantName });
  }, [email, restaurantName]);

  return (
  <div className="mx-auto max-w-2xl px-4 py-12 text-center">
    <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center">
      <svg viewBox="0 0 52 52" className="h-20 w-20">
        <circle
          cx="26"
          cy="26"
          r="24"
          fill="none"
          stroke="#22c55e"
          strokeWidth="3"
          strokeDasharray="150"
          strokeDashoffset="150"
          className="animate-[draw_0.6s_ease_forwards]"
        />
        <path
          fill="none"
          stroke="#22c55e"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M14 27l8 8 16-16"
          strokeDasharray="48"
          strokeDashoffset="48"
          className="animate-[draw_0.4s_ease_0.5s_forwards]"
        />
      </svg>
    </div>

    <h2 className="text-2xl font-bold">Application Submitted! 🎉</h2>
    <p className="mt-2 text-lg">Thank you, {fullName}!</p>
    <p className="mt-2 text-muted-foreground">
      We&apos;ve received your application for <strong>{restaurantName}</strong>.
    </p>
    <p className="mt-1 text-sm text-muted-foreground">
      Our team will review your details and notify you at <strong>{email}</strong> within 24–48 hours.
    </p>

    <hr className="my-8 border-orange-100" />

    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">What happens next?</h3>
    <div className="mt-6 grid gap-4 sm:grid-cols-3">
      {[
        { n: '①', t: 'Documents Review', d: '24–48 hrs' },
        { n: '②', t: 'Approval Email Sent', d: '' },
        { n: '③', t: 'Set Up Menu & Go Live', d: '' },
      ].map((s) => (
        <div key={s.t} className="rounded-lg border border-orange-100 bg-white p-4 shadow-sm">
          <p className="text-2xl">{s.n}</p>
          <p className="mt-1 font-semibold">{s.t}</p>
          {s.d ? <p className="text-xs text-muted-foreground">{s.d}</p> : null}
        </div>
      ))}
    </div>

    <div className="relative mt-8 overflow-hidden rounded-xl border border-orange-100 bg-gradient-to-br from-[#2d1810] via-primary/90 to-orange-500 px-6 py-12">
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-8 opacity-20">
        <Store className="h-12 w-12 text-white" />
        <ChefHat className="h-12 w-12 text-white" />
        <UtensilsCrossed className="h-12 w-12 text-white" />
      </div>
      <p className="relative text-lg font-bold text-white">Your restaurant, on ReserveBites</p>
    </div>

    <Link
      to="/restaurant"
      className="mt-8 inline-flex rounded-full bg-primary px-8 py-3 text-sm font-semibold text-white hover:bg-primary/90"
    >
      Back to Home
    </Link>
  </div>
  );
};

export default SuccessScreen;
